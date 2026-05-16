import { compare, hash } from "bcryptjs";
import { type Collection } from "mongodb";
import { ZodError } from "zod";
import { getMongoDb } from "@/lib/mongodb";
import { registerSchema, type AppAgeGroup, type AppRole, type RegisterInput, type StoredUser, userStoreSchema } from "@/lib/auth-schema";

const authUsersCollectionName = "auth_users";

let authUsersCollectionPromise: Promise<Collection<StoredUser>> | null = null;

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

async function getAuthUsersCollection() {
  if (!authUsersCollectionPromise) {
    authUsersCollectionPromise = (async () => {
      const db = await getMongoDb();
      const collection = db.collection<StoredUser>(authUsersCollectionName);

      await collection.createIndex({ username: 1 }, { unique: true, name: "unique_auth_username" });
      await collection.createIndex({ email: 1 }, { unique: true, name: "unique_auth_email" });
      await collection.createIndex({ guardianEmail: 1 }, { name: "guardian_lookup" });

      return collection;
    })();
  }

  return authUsersCollectionPromise;
}

export async function listUsers() {
  const collection = await getAuthUsersCollection();
  const users = await collection.find({}, { projection: { _id: 0 } }).toArray();
  return userStoreSchema.parse({ users }).users;
}

export async function findUserByUsername(username: string) {
  const normalizedUsername = normalizeUsername(username);
  const collection = await getAuthUsersCollection();
  const user = await collection.findOne(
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
  const collection = await getAuthUsersCollection();
  const existingUser = await collection.findOne(
    { username: normalizedUsername },
    { projection: { _id: 0 } }
  );

  if (existingUser) {
    throw new Error("An account already exists for that username.");
  }

  const guardianEmail = parsed.guardianEmail || null;

  if (guardianEmail) {
    const guardianUser = await collection.findOne(
      { email: guardianEmail },
      { projection: { _id: 0 } }
    );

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

  await collection.insertOne(nextUser);

  return sanitizeUser(nextUser);
}

export async function getAuthUsersCount() {
  const collection = await getAuthUsersCollection();
  return collection.countDocuments();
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
