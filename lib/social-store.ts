import { ZodError } from "zod";
import { inferFamilyName } from "@/lib/family-name";
import { getFirestoreDb } from "@/lib/firebase";
import {
  createSocialPostSchema,
  knownFamilySchema,
  socialPostSchema,
  type CreateSocialPostInput,
  type KnownFamily,
  type SocialKind,
  type SocialPost,
  type SocialSnapshot,
} from "@/lib/social-schema";

const knownFamiliesCollection = "known_families";
const socialPostsCollection = "social_posts";

const seedFamilies: KnownFamily[] = [
  {
    id: "family-sharma",
    familyName: "Sharma Family",
    city: "Delhi",
    memberCount: 6,
    vibe: "Mentoring, music evenings, and watch parties",
    sharedMoment: "Sunday nostalgia songs",
    connectedSince: "2023",
  },
  {
    id: "family-nova",
    familyName: "Nova Family",
    city: "Bengaluru",
    memberCount: 4,
    vibe: "Study jams, playlists, and fast check-ins",
    sharedMoment: "Exam sprint rooms",
    connectedSince: "2024",
  },
  {
    id: "family-spark",
    familyName: "Spark Family",
    city: "Kolkata",
    memberCount: 5,
    vibe: "Storytelling, kids creativity, and bright updates",
    sharedMoment: "Reading night badges",
    connectedSince: "2024",
  },
  {
    id: "family-khan",
    familyName: "Khan Family",
    city: "Lucknow",
    memberCount: 7,
    vibe: "Recipe clips, family reels, and voice drop-ins",
    sharedMoment: "Dinner memories wall",
    connectedSince: "2022",
  },
  {
    id: "family-iyer",
    familyName: "Iyer Family",
    city: "Chennai",
    memberCount: 4,
    vibe: "Movie rooms, calm music, and photo journals",
    sharedMoment: "Friday cinema room",
    connectedSince: "2023",
  },
];

const seedPosts: SocialPost[] = [
  {
    id: "post-memory-1",
    kind: "memory",
    authorName: "Riya Sharma",
    authorEmail: "guardian@partytime.app",
    familyName: "Sharma Family",
    title: "Shared a rooftop family photo",
    message: "Tonight felt too good to keep private, so the whole circle gets this memory first.",
    accent: "#f97316",
    reactions: 14,
    live: false,
    createdAt: new Date("2026-04-01T18:00:00.000Z").toISOString(),
  },
  {
    id: "post-song-1",
    kind: "song",
    authorName: "Aarav Nova",
    authorEmail: "young@partytime.app",
    familyName: "Nova Family",
    title: "Late-night study playlist is live",
    message: "Soft beats are up for everyone who wants a calm focus room right now.",
    accent: "#2563eb",
    reactions: 9,
    live: true,
    createdAt: new Date("2026-04-01T18:08:00.000Z").toISOString(),
  },
  {
    id: "post-video-1",
    kind: "video",
    authorName: "Mia Spark",
    authorEmail: "kids@partytime.app",
    familyName: "Spark Family",
    title: "Story Castle video room opened",
    message: "A safe video room is ready for cousins, grandparents, and guardians to join together.",
    accent: "#0f766e",
    reactions: 11,
    live: true,
    createdAt: new Date("2026-04-01T18:14:00.000Z").toISOString(),
  },
  {
    id: "post-memory-2",
    kind: "memory",
    authorName: "Zoya Khan",
    authorEmail: "zoya@partytime.app",
    familyName: "Khan Family",
    title: "Recipe reel from the family kitchen",
    message: "Grandma finally let us record the secret step, so we shared it with our trusted families.",
    accent: "#db2777",
    reactions: 17,
    live: false,
    createdAt: new Date("2026-04-01T18:18:00.000Z").toISOString(),
  },
];

let seedDone = false;

async function ensureSeedData() {
  if (seedDone) return;
  const db = getFirestoreDb();
  const [familiesSnap, postsSnap] = await Promise.all([
    db.collection(knownFamiliesCollection).limit(1).get(),
    db.collection(socialPostsCollection).limit(1).get(),
  ]);

  if (familiesSnap.empty || postsSnap.empty) {
    const batch = db.batch();
    if (familiesSnap.empty) {
      for (const family of seedFamilies) {
        batch.set(db.collection(knownFamiliesCollection).doc(family.id), family);
      }
    }
    if (postsSnap.empty) {
      for (const post of seedPosts) {
        batch.set(db.collection(socialPostsCollection).doc(post.id), post);
      }
    }
    await batch.commit();
  }

  seedDone = true;
}

export async function ensureKnownFamilyForUser(name: string, city: string) {
  const db = getFirestoreDb();
  const familyName = inferFamilyName(name);
  const familyId = `family-${familyName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  const ref = db.collection(knownFamiliesCollection).doc(familyId);

  await db.runTransaction(async (t) => {
    const doc = await t.get(ref);
    if (!doc.exists) {
      t.set(ref, {
        id: familyId,
        familyName,
        city,
        memberCount: 1,
        vibe: "Freshly joined party-time circle",
        sharedMoment: "New social connection",
        connectedSince: new Date().getFullYear().toString(),
      });
    }
  });

  return familyName;
}

export async function getSocialSnapshot(): Promise<SocialSnapshot> {
  await ensureSeedData();
  const db = getFirestoreDb();
  const [familiesSnap, postsSnap] = await Promise.all([
    db.collection(knownFamiliesCollection).orderBy("familyName", "asc").get(),
    db.collection(socialPostsCollection).orderBy("createdAt", "desc").limit(24).get(),
  ]);

  return {
    families: familiesSnap.docs.map((d) => knownFamilySchema.parse(d.data())),
    posts: postsSnap.docs.map((d) => socialPostSchema.parse(d.data())),
  };
}

export async function createSocialPost(input: CreateSocialPostInput) {
  const payload = createSocialPostSchema.parse(input);
  const db = getFirestoreDb();

  const accentMap: Record<SocialKind, string> = {
    memory: "#f97316",
    song: "#2563eb",
    video: "#0f766e",
  };

  const nextPost: SocialPost = {
    id: crypto.randomUUID(),
    kind: payload.kind,
    authorName: payload.authorName,
    authorEmail: payload.authorEmail,
    familyName: payload.familyName,
    title: payload.title,
    message: payload.message,
    accent: accentMap[payload.kind],
    reactions: 0,
    live: payload.kind !== "memory",
    createdAt: new Date().toISOString(),
  };

  await db.collection(socialPostsCollection).doc(nextPost.id).set(nextPost);
  await ensureKnownFamilyForUser(payload.authorName, payload.city);

  return socialPostSchema.parse(nextPost);
}

export async function addReactionToPost(postId: string) {
  const db = getFirestoreDb();
  const ref = db.collection(socialPostsCollection).doc(postId);

  const updatedPost = await db.runTransaction(async (t) => {
    const doc = await t.get(ref);
    if (!doc.exists) throw new Error("Post not found.");
    const data = doc.data()!;
    const updated = { ...data, reactions: (data.reactions as number) + 1 };
    t.set(ref, updated);
    return updated;
  });

  return socialPostSchema.parse(updatedPost);
}

export function getReadableSocialError(error: unknown) {
  if (error instanceof ZodError) {
    return error.issues[0]?.message ?? "Please review the social post fields and try again.";
  }
  if (error instanceof Error) return error.message;
  return "Something went wrong while updating the social feed.";
}
