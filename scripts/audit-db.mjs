// node --env-file=.env.local scripts/audit-db.mjs
//
// Audits Firestore collections against their schemas, then:
//  - Removes fields not in the schema (stale / renamed fields)
//  - Fills in `volume` default (78) if missing on room docs
//
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

const { FIREBASE_PROJECT_ID: projectId, FIREBASE_CLIENT_EMAIL: clientEmail } = process.env;
const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });

const db = getFirestore();

// ── Expected fields per collection ──────────────────────────────────────────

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

// ── Helpers ──────────────────────────────────────────────────────────────────

function unknownFields(data, expected) {
  return Object.keys(data).filter((k) => !expected.has(k));
}

async function auditCollection(collectionName, expectedFields, opts = {}) {
  console.log(`\n${"=".repeat(60)}`);
  console.log(`Collection: ${collectionName}`);
  console.log("=".repeat(60));

  const snap = await db.collection(collectionName).get();
  if (snap.empty) { console.log("  (empty)"); return; }

  let totalDocs = 0, totalUnknown = 0, totalMissing = 0, totalFixed = 0;

  for (const doc of snap.docs) {
    totalDocs++;
    const data = doc.data();
    const unknown = unknownFields(data, expectedFields);
    const updates = {};

    if (unknown.length > 0) {
      totalUnknown += unknown.length;
      console.log(`\n  [${doc.id}] — unknown fields: ${unknown.join(", ")}`);
      for (const field of unknown) {
        updates[field] = FieldValue.delete();
      }
    }

    // Fill in missing `volume` on room docs
    if (opts.fillVolume && !("volume" in data)) {
      totalMissing++;
      console.log(`  [${doc.id}] — missing field: volume (will set to 78)`);
      updates.volume = 78;
    }

    if (Object.keys(updates).length > 0) {
      await doc.ref.update(updates);
      totalFixed++;
      console.log(`  [${doc.id}] ✓ fixed`);
    }
  }

  console.log(`\n  Summary: ${totalDocs} docs | ${totalUnknown} unknown fields removed | ${totalMissing} missing fields filled | ${totalFixed} docs updated`);
}

// ── Run ──────────────────────────────────────────────────────────────────────

await auditCollection("rooms", ROOM_FIELDS, { fillVolume: true });
await auditCollection("users", USER_FIELDS);
await auditCollection("userProfiles", PROFILE_FIELDS);

console.log("\n✅ Done.");
process.exit(0);
