import { compare, hash } from "bcryptjs";
import { ZodError } from "zod";
import { getFirebaseAuth, getFirestoreDb, verifyFirebasePassword } from "@/lib/firebase";
import {
  registerSchema,
  type AppAgeGroup,
  type AppRole,
  type RegisterInput,
  type StoredUser,
  userStoreSchema,
} from "@/lib/auth-schema";

const usersCollection = "users";

const inMemoryAuthUsers = new Map<string, StoredUser>();
const inMemoryAuthUsersByEmail = new Map<string, StoredUser>();

type AuthUserStore =
  | { mode: "firebase" }
  | { mode: "memory"; users: Map<string, StoredUser>; usersByEmail: Map<string, StoredUser> };

let authUsersStorePromise: Promise<AuthUserStore> | null = null;

export interface SafeUser {
  id: string;
  username: string;
  name: string;
  email: string;
  city: string;
  ageGroup: AppAgeGroup;
  role: AppRole;
  guardianEmail: string | null;
}

function roleFromAgeGroup(ageGroup: AppAgeGroup): AppRole {
  if (ageGroup === "kids") return "student";
  if (ageGroup === "guardian") return "guardian";
  return "member";
}

function sanitizeUser(user: StoredUser): SafeUser {
  return {
    id: user.id,
    username: user.username,
    name: user.name,
    email: user.email,
    city: user.city,
    ageGroup: user.ageGroup,
    role: user.role,
    guardianEmail: user.guardianEmail,
  };
}

function normalizeUsername(username: string) {
  return username.trim().toLowerCase();
}

async function getAuthUsersStore() {
  if (!authUsersStorePromise) {
    authUsersStorePromise = (async () => {
      try {
        getFirestoreDb();
        getFirebaseAuth();
        return { mode: "firebase" } as const;
      } catch (error) {
        console.warn("Firebase unavailable, using in-memory auth store for local development.", error);
        return { mode: "memory", users: inMemoryAuthUsers, usersByEmail: inMemoryAuthUsersByEmail } as const;
      }
    })();
  }
  return authUsersStorePromise;
}

export async function listUsers() {
  const store = await getAuthUsersStore();

  if (store.mode === "memory") {
    return userStoreSchema.parse({ users: Array.from(store.users.values()) }).users;
  }

  const snapshot = await getFirestoreDb().collection(usersCollection).get();
  return userStoreSchema.parse({ users: snapshot.docs.map((d) => d.data()) }).users;
}

export async function findUserByUsername(username: string) {
  const normalizedUsername = normalizeUsername(username);
  const store = await getAuthUsersStore();

  if (store.mode === "memory") {
    const user = store.users.get(normalizedUsername) ?? null;
    return user ? userStoreSchema.parse({ users: [user] }).users[0] : null;
  }

  const doc = await getFirestoreDb().collection(usersCollection).doc(normalizedUsername).get();
  if (!doc.exists) return null;
  return userStoreSchema.parse({ users: [doc.data()] }).users[0];
}

export async function findUserById(id: string): Promise<StoredUser | null> {
  const store = await getAuthUsersStore();
  if (store.mode === "memory") {
    return Array.from(store.users.values()).find((u) => u.id === id) ?? null;
  }
  const snap = await getFirestoreDb().collection(usersCollection).where("id", "==", id).limit(1).get();
  if (snap.empty) return null;
  try { return userStoreSchema.parse({ users: [snap.docs[0].data()] }).users[0]; } catch { return null; }
}

export async function verifyUserCredentials(username: string, password: string) {
  try {
    const user = await findUserByUsername(username);
    if (!user) return null;

    const store = await getAuthUsersStore();

    if (store.mode === "memory") {
      if (!user.passwordHash) return null;
      const valid = await compare(password, user.passwordHash);
      return valid ? sanitizeUser(user) : null;
    }

    // Firebase Auth verifies the password via REST API
    const uid = await verifyFirebasePassword(user.email, password);
    return uid ? sanitizeUser(user) : null;
  } catch (error) {
    console.error("[auth-store] verifyUserCredentials error:", error);
    return null;
  }
}

export async function createUser(payload: RegisterInput) {
  const parsed = registerSchema.parse(payload);
  const normalizedUsername = normalizeUsername(parsed.username);
  const store = await getAuthUsersStore();
  const email = parsed.email;
  const guardianEmail = parsed.guardianEmail ?? null;

  if (guardianEmail) {
    let guardianExists: boolean;
    if (store.mode === "memory") {
      guardianExists = store.usersByEmail.has(guardianEmail);
    } else {
      const snap = await getFirestoreDb()
        .collection(usersCollection)
        .where("email", "==", guardianEmail)
        .limit(1)
        .get();
      guardianExists = !snap.empty;
    }
    if (!guardianExists) {
      throw new Error("Guardian email must belong to an existing party-time account.");
    }
  }

  if (store.mode === "memory") {
    if (store.users.has(normalizedUsername)) {
      throw new Error("An account already exists for that username.");
    }
    const nextPassword = parsed.password;
    const nextUser: StoredUser = {
      id: crypto.randomUUID(),
      username: normalizedUsername,
      name: parsed.name,
      email,
      city: parsed.city,
      ageGroup: parsed.ageGroup,
      role: roleFromAgeGroup(parsed.ageGroup),
      guardianEmail,
      passwordHash: await hash(nextPassword, 10),
      createdAt: new Date().toISOString(),
    };
    store.users.set(normalizedUsername, nextUser);
    store.usersByEmail.set(nextUser.email, nextUser);
    return sanitizeUser(nextUser);
  }

  // Create Firebase Auth user first (this is the authoritative uniqueness check)
  let firebaseUid: string;
  try {
    const userRecord = await getFirebaseAuth().createUser({
      email,
      password: parsed.password,
      displayName: parsed.name,
    });
    firebaseUid = userRecord.uid;
  } catch (err: unknown) {
    const code = (err as { code?: string }).code;
    if (code === "auth/email-already-exists") {
      throw new Error("An account already exists for that username.");
    }
    throw err;
  }

  // Store the user profile in Firestore (no passwordHash — Firebase Auth owns it)
  const nextUser: StoredUser = {
    id: firebaseUid,
    username: normalizedUsername,
    name: parsed.name,
    email,
    city: parsed.city,
    ageGroup: parsed.ageGroup,
    role: roleFromAgeGroup(parsed.ageGroup),
    guardianEmail,
    createdAt: new Date().toISOString(),
  };

  try {
    await getFirestoreDb().collection(usersCollection).doc(normalizedUsername).set(nextUser);
  } catch (err) {
    // Rollback the Firebase Auth user if Firestore write fails
    await getFirebaseAuth().deleteUser(firebaseUid).catch(() => null);
    throw err;
  }

  return sanitizeUser(nextUser);
}

export async function getAuthUsersCount() {
  const store = await getAuthUsersStore();
  if (store.mode === "memory") return store.users.size;
  const snap = await getFirestoreDb().collection(usersCollection).count().get();
  return snap.data().count;
}

export function getReadableAuthError(error: unknown) {
  if (error instanceof ZodError) {
    return error.issues[0]?.message ?? "Please review the form fields and try again.";
  }
  if (error instanceof Error) return error.message;
  return "Something went wrong while processing your request.";
}
