// Usage: node --env-file=.env.local scripts/copy-room-members.mjs
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

const projectId = process.env.FIREBASE_PROJECT_ID;
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");

if (!projectId || !clientEmail || !privateKey) {
  console.error("Missing Firebase credentials. Ensure FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY are set.");
  process.exit(1);
}

initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
const db = getFirestore();

async function copyMembers(fromId, toId) {
  const [fromSnap, toSnap] = await Promise.all([
    db.collection("rooms").doc(fromId).get(),
    db.collection("rooms").doc(toId).get(),
  ]);

  if (!fromSnap.exists) throw new Error(`Room "${fromId}" not found in Firestore.`);
  if (!toSnap.exists) throw new Error(`Room "${toId}" not found in Firestore.`);

  const fromData = fromSnap.data();
  const toData = toSnap.data();

  const existingMemberIds = new Set(toData.memberIds ?? []);
  const newMembers = (fromData.members ?? []).filter(
    (m) => !existingMemberIds.has(m.userId)
  );

  if (newMembers.length === 0) {
    console.log(`All members from "${fromId}" are already in "${toId}". Nothing to do.`);
    return;
  }

  console.log(`Copying ${newMembers.length} member(s) from "${fromId}" → "${toId}":`);
  for (const m of newMembers) {
    console.log(`  • ${m.name ?? m.email ?? m.userId}  (role: ${m.role})`);
  }

  const newMemberIds = newMembers.map((m) => m.userId);
  await db.collection("rooms").doc(toId).update({
    members: FieldValue.arrayUnion(...newMembers),
    memberIds: FieldValue.arrayUnion(...newMemberIds),
  });

  console.log("Done — Firestore updated successfully.");
}

copyMembers("daydream", "private").catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
