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

const inMemoryAuthUsersByEmail = new Map<string, StoredUser>();

type AuthUserStore =
  | { mode: "firebase" }
  | { mode: "memory"; usersByEmail: Map<string, StoredUser> };

let authUsersStorePromise: Promise<AuthUserStore> | null = null;

export interface SafeUser {
  id: string;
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
    name: user.name,
    email: user.email,
    city: user.city,
    ageGroup: user.ageGroup,
    role: user.role,
    guardianEmail: user.guardianEmail,
  };
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

async function getAuthUsersStore() {
  if (!authUsersStorePromise) {
    authUsersStorePromise = (async () => {
      try {
        getFirestoreDb();
        getFirebaseAuth();
        return { mode: "firebase" } as const;
      } catch (error) {
        // A serverless production instance has no shared in-memory users. Falling
        // back here turns a Firebase configuration problem into CredentialsSignin,
        // which is both misleading and impossible for the user to resolve.
        if (process.env.NODE_ENV === "production") {
          console.error("[auth-store] Firebase Admin initialization failed in production.", error);
          throw new Error("Firebase Admin is not configured correctly in production.");
        }

        console.warn("Firebase unavailable, using in-memory auth store for local development.", error);
        return { mode: "memory", usersByEmail: inMemoryAuthUsersByEmail } as const;
      }
    })();
  }
  return authUsersStorePromise;
}

export async function listUsers() {
  const store = await getAuthUsersStore();

  if (store.mode === "memory") {
    return userStoreSchema.parse({ users: Array.from(store.usersByEmail.values()) }).users;
  }

  const snapshot = await getFirestoreDb().collection(usersCollection).get();
  return userStoreSchema.parse({ users: snapshot.docs.map((d) => d.data()) }).users;
}

export async function findUserByEmail(email: string) {
  const normalizedEmail = normalizeEmail(email);
  const store = await getAuthUsersStore();

  if (store.mode === "memory") {
    const user = store.usersByEmail.get(normalizedEmail) ?? null;
    return user ? userStoreSchema.parse({ users: [user] }).users[0] : null;
  }

  const snap = await getFirestoreDb().collection(usersCollection).where("email", "==", normalizedEmail).limit(1).get();
  if (snap.empty) return null;
  return userStoreSchema.parse({ users: [snap.docs[0].data()] }).users[0];
}

export async function findUserById(id: string): Promise<StoredUser | null> {
  const store = await getAuthUsersStore();
  if (store.mode === "memory") {
    return Array.from(store.usersByEmail.values()).find((u) => u.id === id) ?? null;
  }
  const snap = await getFirestoreDb().collection(usersCollection).where("id", "==", id).limit(1).get();
  if (snap.empty) return null;
  try { return userStoreSchema.parse({ users: [snap.docs[0].data()] }).users[0]; } catch { return null; }
}

export async function verifyUserCredentials(email: string, password: string): Promise<SafeUser | null> {
  try {
    const store = await getAuthUsersStore();

    if (store.mode === "memory") {
      const user = await findUserByEmail(email);
      if (!user) return null;
      if (!user.passwordHash) return null;
      const valid = await compare(password, user.passwordHash);
      return valid ? sanitizeUser(user) : null;
    }

    // Firebase Auth is the login source of truth.
    const normalizedEmail = normalizeEmail(email);
    const identity = await verifyFirebasePassword(normalizedEmail, password);
    if (!identity) return null;

    // Try to find existing Firestore profile and merge with Firebase identity
    let firestoreUser: StoredUser | null = null;
    try {
      const snap = await getFirestoreDb()
        .collection(usersCollection)
        .where("id", "==", identity.uid)
        .limit(1)
        .get();
      if (!snap.empty) {
        firestoreUser = userStoreSchema.parse({ users: [snap.docs[0].data()] }).users[0];
      }
    } catch (err) {
      console.warn("[auth-store] Failed to lookup Firestore profile, will use Firebase identity only", err);
    }

    // If we have Firestore profile, use it (with Firebase data as fallback)
    if (firestoreUser) {
      return sanitizeUser(firestoreUser);
    }

    // Otherwise, return Firebase identity (create a basic profile from Firebase)
    return {
      id: identity.uid,
      name: identity.name,
      email: identity.email,
      city: "",
      ageGroup: "young-adult",
      role: "member",
      guardianEmail: null,
    };
  } catch (error) {
    console.error("[auth-store] verifyUserCredentials error:", error);
    return null;
  }
}

export async function createUser(payload: RegisterInput) {
  const parsed = registerSchema.parse(payload);
  const store = await getAuthUsersStore();
  const email = normalizeEmail(parsed.email);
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
    if (store.usersByEmail.has(email)) {
      throw new Error("An account already exists for that username.");
    }
    const nextPassword = parsed.password;
    const nextUser: StoredUser = {
      id: crypto.randomUUID(),
      name: parsed.name,
      email,
      city: parsed.city,
      ageGroup: parsed.ageGroup,
      role: roleFromAgeGroup(parsed.ageGroup),
      guardianEmail,
      passwordHash: await hash(nextPassword, 10),
      createdAt: new Date().toISOString(),
    };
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
    name: parsed.name,
    email,
    city: parsed.city,
    ageGroup: parsed.ageGroup,
    role: roleFromAgeGroup(parsed.ageGroup),
    guardianEmail,
    createdAt: new Date().toISOString(),
  };

  try {
    await getFirestoreDb().collection(usersCollection).doc(firebaseUid).set(nextUser);
  } catch (err) {
    // Rollback the Firebase Auth user if Firestore write fails
    await getFirebaseAuth().deleteUser(firebaseUid).catch(() => null);
    throw err;
  }

  return sanitizeUser(nextUser);
}

export async function getAuthUsersCount() {
  const store = await getAuthUsersStore();
  if (store.mode === "memory") return store.usersByEmail.size;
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
