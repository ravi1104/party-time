import { compare, hash } from "bcryptjs";
import { type Collection } from "mongodb";
import { ZodError } from "zod";
import { getMongoDb } from "@/lib/mongodb";
import { registerSchema, type AppAgeGroup, type AppRole, type RegisterInput, type StoredUser, userStoreSchema } from "@/lib/auth-schema";

const authUsersCollectionName = "auth_users";

const inMemoryAuthUsers = new Map<string, StoredUser>();
const inMemoryAuthUsersByEmail = new Map<string, StoredUser>();

type AuthUserStore =
  | { mode: "mongo"; collection: Collection<StoredUser> }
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
  if (ageGroup === "kids") {
    return "student";
  }

  if (ageGroup === "guardian") {
    return "guardian";
  }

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
        const db = await getMongoDb();
        const collection = db.collection<StoredUser>(authUsersCollectionName);

        await collection.createIndex({ username: 1 }, { unique: true, name: "unique_auth_username" });
        await collection.createIndex({ email: 1 }, { unique: true, name: "unique_auth_email" });
        await collection.createIndex({ guardianEmail: 1 }, { name: "guardian_lookup" });

        return { mode: "mongo", collection } as const;
      } catch (error) {
        console.warn("MongoDB auth unavailable, using in-memory auth store for local development.", error);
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

  const users = await store.collection.find({}, { projection: { _id: 0 } }).toArray();
  return userStoreSchema.parse({ users }).users;
}

export async function findUserByUsername(username: string) {
  const normalizedUsername = normalizeUsername(username);
  const store = await getAuthUsersStore();

  if (store.mode === "memory") {
    const user = store.users.get(normalizedUsername) ?? null;
    return user ? userStoreSchema.parse({ users: [user] }).users[0] : null;
  }

  const user = await store.collection.findOne(
    { username: normalizedUsername },
    { projection: { _id: 0 } }
  );

  if (!user) {
    return null;
  }

  return userStoreSchema.parse({ users: [user] }).users[0];
}

export async function verifyUserCredentials(username: string, password: string) {
  const user = await findUserByUsername(username);

  if (!user) {
    return null;
  }

  const validPassword = await compare(password, user.passwordHash);
  return validPassword ? sanitizeUser(user) : null;
}

export async function createUser(payload: RegisterInput) {
  const parsed = registerSchema.parse(payload);
  const normalizedUsername = normalizeUsername(parsed.username);
  const store = await getAuthUsersStore();

  const existingUser =
    store.mode === "memory"
      ? store.users.get(normalizedUsername)
      : await store.collection.findOne({ username: normalizedUsername }, { projection: { _id: 0 } });

  if (existingUser) {
    throw new Error("An account already exists for that username.");
  }

  const guardianEmail = parsed.guardianEmail || null;

  if (guardianEmail) {
    const guardianUser =
      store.mode === "memory"
        ? store.usersByEmail.get(guardianEmail)
        : await store.collection.findOne({ email: guardianEmail }, { projection: { _id: 0 } });

    if (!guardianUser) {
      throw new Error("Guardian email must belong to an existing party-time account.");
    }
  }

  const syntheticEmail = `${normalizedUsername}@example.com`;

  const nextUser: StoredUser = {
    id: crypto.randomUUID(),
    username: normalizedUsername,
    name: parsed.name,
    email: syntheticEmail,
    city: parsed.city,
    ageGroup: parsed.ageGroup,
    role: roleFromAgeGroup(parsed.ageGroup),
    guardianEmail,
    passwordHash: await hash(parsed.password, 10),
    createdAt: new Date().toISOString(),
  };

  if (store.mode === "memory") {
    store.users.set(normalizedUsername, nextUser);
    store.usersByEmail.set(nextUser.email, nextUser);
    return sanitizeUser(nextUser);
  }

  await store.collection.insertOne(nextUser);
  return sanitizeUser(nextUser);
}

export async function getAuthUsersCount() {
  const store = await getAuthUsersStore();

  if (store.mode === "memory") {
    return store.users.size;
  }

  return store.collection.countDocuments();
}

export function getReadableAuthError(error: unknown) {
  if (error instanceof ZodError) {
    return error.issues[0]?.message ?? "Please review the form fields and try again.";
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "Something went wrong while processing your request.";
}
