import { type Collection } from "mongodb";
import { ZodError } from "zod";
import { inferFamilyName } from "@/lib/family-name";
import { getMongoDb } from "@/lib/mongodb";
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

const knownFamiliesCollectionName = "known_families";
const socialPostsCollectionName = "social_posts";

let knownFamiliesPromise: Promise<Collection<KnownFamily>> | null = null;
let socialPostsPromise: Promise<Collection<SocialPost>> | null = null;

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

async function getKnownFamiliesCollection() {
  if (!knownFamiliesPromise) {
    knownFamiliesPromise = (async () => {
      const db = await getMongoDb();
      const collection = db.collection<KnownFamily>(knownFamiliesCollectionName);
      await collection.createIndex({ familyName: 1 }, { unique: true, name: "unique_family_name" });

      if ((await collection.countDocuments()) === 0) {
        await collection.insertMany(seedFamilies);
      }

      return collection;
    })();
  }

  return knownFamiliesPromise;
}

async function getSocialPostsCollection() {
  if (!socialPostsPromise) {
    socialPostsPromise = (async () => {
      const db = await getMongoDb();
      const collection = db.collection<SocialPost>(socialPostsCollectionName);
      await collection.createIndex({ createdAt: -1 }, { name: "social_created_desc" });

      if ((await collection.countDocuments()) === 0) {
        await collection.insertMany(seedPosts);
      }

      return collection;
    })();
  }

  return socialPostsPromise;
}

export async function ensureKnownFamilyForUser(name: string, city: string) {
  const collection = await getKnownFamiliesCollection();
  const familyName = inferFamilyName(name);

  await collection.updateOne(
    { familyName },
    {
      $setOnInsert: {
        id: `family-${familyName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        familyName,
        city,
        memberCount: 1,
        vibe: "Freshly joined party-time circle",
        sharedMoment: "New social connection",
        connectedSince: new Date().getFullYear().toString(),
      },
    },
    { upsert: true }
  );

  return familyName;
}

export async function getSocialSnapshot(): Promise<SocialSnapshot> {
  const [familiesCollection, postsCollection] = await Promise.all([
    getKnownFamiliesCollection(),
    getSocialPostsCollection(),
  ]);

  const [familiesRaw, postsRaw] = await Promise.all([
    familiesCollection.find({}).sort({ familyName: 1 }).toArray(),
    postsCollection.find({}).sort({ createdAt: -1 }).limit(24).toArray(),
  ]);

  return {
    families: familiesRaw.map((family) => knownFamilySchema.parse(family)),
    posts: postsRaw.map((post) => socialPostSchema.parse(post)),
  };
}

export async function createSocialPost(input: CreateSocialPostInput) {
  const payload = createSocialPostSchema.parse(input);
  const collection = await getSocialPostsCollection();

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

  await collection.insertOne(nextPost);
  await ensureKnownFamilyForUser(payload.authorName, payload.city);

  return socialPostSchema.parse(nextPost);
}

export async function addReactionToPost(postId: string) {
  const collection = await getSocialPostsCollection();
  const result = await collection.findOneAndUpdate(
    { id: postId },
    { $inc: { reactions: 1 } },
    { returnDocument: "after" }
  );

  if (!result) {
    throw new Error("Post not found.");
  }

  return socialPostSchema.parse(result);
}

export function getReadableSocialError(error: unknown) {
  if (error instanceof ZodError) {
    return error.issues[0]?.message ?? "Please review the social post fields and try again.";
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "Something went wrong while updating the social feed.";
}
