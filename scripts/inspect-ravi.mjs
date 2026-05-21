// node --env-file=.env.local scripts/inspect-ravi.mjs
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const { FIREBASE_PROJECT_ID: projectId, FIREBASE_CLIENT_EMAIL: clientEmail } = process.env;
const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });

const db = getFirestore();

// 1. Find user by username "ravi"
console.log("=== users/ravi ===");
const userDoc = await db.collection("users").doc("ravi").get();
if (!userDoc.exists) {
  console.log("No user doc at users/ravi — listing all users to find a match:");
  const allUsers = await db.collection("users").get();
  for (const d of allUsers.docs) {
    const u = d.data();
    if ((u.name ?? "").toLowerCase().includes("ravi") || (u.username ?? "").toLowerCase().includes("ravi")) {
      console.log("  Found:", d.id, JSON.stringify(u, null, 2));
    }
  }
} else {
  console.log(JSON.stringify(userDoc.data(), null, 2));
}

const userData = userDoc.exists ? userDoc.data() : null;
const userId = userData?.id;
const userEmail = userData?.email;
const userName = userData?.name;

// 2. userProfiles document
if (userEmail) {
  console.log(`\n=== userProfiles/${userEmail} ===`);
  const profileDoc = await db.collection("userProfiles").doc(userEmail).get();
  if (profileDoc.exists) {
    console.log(JSON.stringify(profileDoc.data(), null, 2));
  } else {
    console.log("(no profile document found)");
  }
}

// 3. Rooms owned by this user
console.log(`\n=== rooms owned by userId: ${userId} ===`);
if (userId) {
  const roomsSnap = await db.collection("rooms").where("ownerId", "==", userId).get();
  if (roomsSnap.empty) {
    console.log("No rooms found for this userId. Listing ALL rooms to check:");
    const allRooms = await db.collection("rooms").get();
    for (const d of allRooms.docs) {
      const r = d.data();
      console.log(`  id=${d.id}  ownerName=${r.ownerName}  ownerId=${r.ownerId}  name=${r.name}`);
    }
  } else {
    for (const d of roomsSnap.docs) {
      const r = d.data();
      console.log(`  id=${d.id}  name=${r.name}  ownerName=${r.ownerName}  memberCount=${r.members?.length}`);
    }
  }
} else {
  console.log("Could not determine userId — cannot query rooms.");
}

process.exit(0);
