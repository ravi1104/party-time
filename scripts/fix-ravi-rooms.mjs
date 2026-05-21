// node --env-file=.env.local scripts/fix-ravi-rooms.mjs
//
// What this does:
//  1. Transfers ownership of rooms "daydream" and "private" from the old account
//     (OweQ3N421LOYAU9JHeigkvGM5843 / "Ravi Ranjan") to the current ravi account
//     (cieyQwkr2qNWGaZa7w7W8MmLE1Z2 / "Ravi" / rry4298@gmail.com).
//  2. Replaces the old member entry in each room's members[] array with the new account.
//  3. Creates a userProfiles document for rry4298@gmail.com with displayName "Ravi".

import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

const { FIREBASE_PROJECT_ID: projectId, FIREBASE_CLIENT_EMAIL: clientEmail } = process.env;
const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });

const db = getFirestore();

const OLD_ID    = "OweQ3N421LOYAU9JHeigkvGM5843";
const NEW_ID    = "cieyQwkr2qNWGaZa7w7W8MmLE1Z2";
const NEW_NAME  = "Ravi";
const NEW_EMAIL = "rry4298@gmail.com";
const ROOM_IDS  = ["daydream", "private"];
const NOW       = new Date().toISOString();

// --- 1. Fix each room ---
for (const roomId of ROOM_IDS) {
  const ref = db.collection("rooms").doc(roomId);
  const snap = await ref.get();
  if (!snap.exists) { console.log(`Room ${roomId} not found, skipping.`); continue; }

  const room = snap.data();

  // Update members array: swap old userId for new
  const members = (room.members ?? []).map((m) => {
    if (m.userId === OLD_ID) {
      return { ...m, userId: NEW_ID, email: NEW_EMAIL, name: NEW_NAME };
    }
    return m;
  });

  // Update memberIds array
  const memberIds = (room.memberIds ?? []).map((id) => (id === OLD_ID ? NEW_ID : id));

  // If old id wasn't in memberIds at all, make sure new id is present
  if (!memberIds.includes(NEW_ID)) memberIds.push(NEW_ID);

  await ref.update({
    ownerId:       NEW_ID,
    ownerName:     NEW_NAME,
    members,
    memberIds,
    updatedAt:     NOW,
    updatedByName: NEW_NAME,
    updatedByEmail: NEW_EMAIL,
  });

  console.log(`✓ Room "${roomId}" transferred to ${NEW_NAME} (${NEW_ID})`);
}

// --- 2. Create / upsert userProfile ---
const profileRef = db.collection("userProfiles").doc(NEW_EMAIL);
await profileRef.set({
  email:         NEW_EMAIL,
  displayName:   NEW_NAME,
  decoratorEmoji: null,
  avatarUrl:     null,
  updatedAt:     NOW,
});
console.log(`✓ userProfiles/${NEW_EMAIL} created with displayName "${NEW_NAME}"`);

// --- 3. Verify ---
console.log("\n=== Verification ===");
for (const roomId of ROOM_IDS) {
  const snap = await db.collection("rooms").doc(roomId).get();
  const r = snap.data();
  console.log(`Room ${roomId}: ownerId=${r.ownerId}  ownerName=${r.ownerName}  memberIds=${JSON.stringify(r.memberIds)}`);
}
const profile = await profileRef.get();
console.log("userProfile:", JSON.stringify(profile.data(), null, 2));

process.exit(0);
