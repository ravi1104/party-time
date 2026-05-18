import { getFirestoreDb } from "@/lib/firebase";
import { userProfileSchema, upsertUserProfileSchema, type UserProfile, type UpsertUserProfileInput } from "@/lib/user-profile-schema";

const inMemoryProfiles = new Map<string, UserProfile>();
const profilesCollection = "userProfiles";

async function getStore(): Promise<"firebase" | "memory"> {
  try {
    getFirestoreDb();
    return "firebase";
  } catch {
    return "memory";
  }
}

export async function getUserProfile(email: string): Promise<UserProfile | null> {
  const mode = await getStore();
  if (mode === "memory") {
    return inMemoryProfiles.get(email) ?? null;
  }
  const doc = await getFirestoreDb().collection(profilesCollection).doc(email).get();
  if (!doc.exists) return null;
  try {
    return userProfileSchema.parse(doc.data());
  } catch {
    return null;
  }
}

export async function upsertUserProfile(email: string, input: UpsertUserProfileInput): Promise<UserProfile> {
  const payload = upsertUserProfileSchema.parse(input);
  const mode = await getStore();
  const now = new Date().toISOString();
  const existing = await getUserProfile(email);

  const next = userProfileSchema.parse({
    email,
    displayName: "displayName" in payload ? payload.displayName : existing?.displayName ?? null,
    decoratorEmoji: "decoratorEmoji" in payload ? payload.decoratorEmoji : existing?.decoratorEmoji ?? null,
    avatarUrl: "avatarUrl" in payload ? payload.avatarUrl : existing?.avatarUrl ?? null,
    updatedAt: now,
  });

  if (mode === "memory") {
    inMemoryProfiles.set(email, next);
    return next;
  }

  await getFirestoreDb().collection(profilesCollection).doc(email).set(next);
  return next;
}
