// node --env-file=.env.local scripts/inspect-db.mjs
// READ-ONLY — shows unknown/missing fields without changing anything.
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const { FIREBASE_PROJECT_ID: projectId, FIREBASE_CLIENT_EMAIL: clientEmail } = process.env;
const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });

const db = getFirestore();

const ROOM_FIELDS = new Set([
  "id", "name", "theme", "buttonColor",
  "youtubeUrl", "youtubeVideoId", "isPlaying", "positionSeconds", "volume",
  "playlists", "youtubeHistory", "activePlaylistId", "activeTrackIndex",
  "ownerId", "ownerName", "members", "pendingRequests", "memberIds",
  "revision", "createdAt", "updatedAt", "updatedByName", "updatedByEmail",
  "temporaryItemsRevision",
  "backgroundImages", "activeBackgroundUrl",
  "chatBackgroundImages", "activeChatBackgroundUrl",
]);

const USER_FIELDS = new Set([
  "id", "username", "name", "email",
  "city", "ageGroup", "role", "guardianEmail",
  "passwordHash", "createdAt",
]);

const PROFILE_FIELDS = new Set([
  "email", "displayName", "decoratorEmoji", "avatarUrl", "updatedAt",
]);

async function inspect(collectionName, expectedFields, opts = {}) {
  console.log(`\n${"=".repeat(60)}`);
  console.log(`Collection: ${collectionName}`);
  console.log("=".repeat(60));

  const snap = await db.collection(collectionName).get();
  if (snap.empty) { console.log("  (empty)"); return; }

  let issues = 0;
  for (const doc of snap.docs) {
    const data = doc.data();
    const unknown = Object.keys(data).filter((k) => !expectedFields.has(k));
    const missingVolume = opts.checkVolume && !("volume" in data);

    if (unknown.length > 0) {
      console.log(`  [${doc.id}] UNKNOWN fields: ${unknown.join(", ")}`);
      issues++;
    }
    if (missingVolume) {
      console.log(`  [${doc.id}] MISSING field: volume (would be set to 78)`);
      issues++;
    }
    if (unknown.length === 0 && !missingVolume) {
      console.log(`  [${doc.id}] ✓ clean`);
    }
  }
  if (issues === 0) console.log("  All docs are clean.");
}

await inspect("rooms", ROOM_FIELDS, { checkVolume: true });
await inspect("users", USER_FIELDS);
await inspect("userProfiles", PROFILE_FIELDS);

console.log("\nDone — no changes made.");
process.exit(0);
