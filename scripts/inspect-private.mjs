// node --env-file=.env.local scripts/inspect-private.mjs
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const { FIREBASE_PROJECT_ID: projectId, FIREBASE_CLIENT_EMAIL: clientEmail } = process.env;
const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });

const db = getFirestore();
const doc = await db.collection("rooms").doc("private").get();
const data = doc.data();
console.log("ownerId      :", JSON.stringify(data.ownerId));
console.log("memberIds    :", JSON.stringify(data.memberIds));
console.log("pendingReqs  :", JSON.stringify(data.pendingRequests, null, 2));
process.exit(0);
