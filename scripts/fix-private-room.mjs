// node --env-file=.env.local scripts/fix-private-room.mjs
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

const { FIREBASE_PROJECT_ID: projectId, FIREBASE_CLIENT_EMAIL: clientEmail } = process.env;
const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });

const db = getFirestore();
const ref = db.collection("rooms").doc("private");
const doc = await ref.get();
const data = doc.data();

console.log("Current ownerId:", JSON.stringify(data.ownerId));
console.log("Current memberIds:", JSON.stringify(data.memberIds));
console.log("Current pendingRequests:", JSON.stringify(data.pendingRequests, null, 2));

const memberIds = data.memberIds ?? [];
if (memberIds.length === 0) {
  console.error("No members found — cannot determine owner.");
  process.exit(1);
}

// Use the first memberId as owner (Ravi Ranjan based on pending request name)
const ownerId = memberIds[0];

// Find the member object for the owner to get their name
const members = data.members ?? [];
const ownerMember = members.find((m) => m.userId === ownerId);
const ownerName = ownerMember?.name ?? "Owner";

// Remove pending requests for users already in memberIds (stale requests)
const memberIdSet = new Set(memberIds);
const staleRequests = (data.pendingRequests ?? []).filter((r) => memberIdSet.has(r.userId));
const cleanPendingRequests = (data.pendingRequests ?? []).filter((r) => !memberIdSet.has(r.userId));

console.log(`\nSetting ownerId → ${ownerId} (${ownerName})`);
if (staleRequests.length > 0) {
  console.log(`Removing ${staleRequests.length} stale pending request(s):`);
  for (const r of staleRequests) console.log(`  • ${r.name} (already a member)`);
}

await ref.update({
  ownerId,
  ownerName,
  pendingRequests: cleanPendingRequests,
});

console.log("\nDone — private room fixed.");
process.exit(0);
