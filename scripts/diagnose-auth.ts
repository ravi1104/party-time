import { getFirebaseAuth, getFirestoreDb, verifyFirebasePassword } from "@/lib/firebase";

async function diagnoseAuth() {
  console.log("=== Authentication Diagnostic ===\n");

  // Check environment variables
  console.log("✓ Environment Variables:");
  console.log("  FIREBASE_PROJECT_ID:", process.env.FIREBASE_PROJECT_ID ? "SET" : "MISSING");
  console.log("  FIREBASE_CLIENT_EMAIL:", process.env.FIREBASE_CLIENT_EMAIL ? "SET" : "MISSING");
  console.log("  FIREBASE_PRIVATE_KEY:", process.env.FIREBASE_PRIVATE_KEY ? "SET" : "MISSING");
  console.log("  FIREBASE_DATABASE_URL:", process.env.FIREBASE_DATABASE_URL ? "SET" : "MISSING");
  console.log("  FIREBASE_WEB_API_KEY:", process.env.FIREBASE_WEB_API_KEY ? "SET" : "MISSING ⚠️");
  console.log("");

  // Check Firebase Admin initialization
  try {
    const auth = getFirebaseAuth();
    const db = getFirestoreDb();
    console.log("✓ Firebase Admin SDK initialized successfully\n");

    // List all users in Firebase Auth
    console.log("✓ Firebase Auth Users:");
    const listResult = await auth.listUsers(100);
    if (listResult.users.length === 0) {
      console.log("  No users found in Firebase Auth\n");
    } else {
      listResult.users.forEach((user, i) => {
        console.log(`  ${i + 1}. UID: ${user.uid}`);
        console.log(`     Email: ${user.email || "NOT SET"}`);
        console.log(`     Display Name: ${user.displayName || "NOT SET"}`);
      });
      console.log("");
    }

    // Check Firestore users collection
    console.log("✓ Firestore Users Collection:");
    const snapshot = await db.collection("users").limit(10).get();
    if (snapshot.empty) {
      console.log("  No users found in Firestore\n");
    } else {
      snapshot.docs.forEach((doc, i) => {
        const data = doc.data();
        console.log(`  ${i + 1}. ID: ${data.id}`);
        console.log(`     Name: ${data.name}`);
        console.log(`     Email: ${data.email || "NOT SET"}`);
      });
      console.log("");
    }

    // Test password verification
    if (process.env.FIREBASE_WEB_API_KEY) {
      console.log("✓ Testing Password Verification:");
      console.log("  (This will attempt to verify with a test email/password)\n");
      const result = await verifyFirebasePassword("test@example.com", "test123456");
      if (result) {
        console.log("  API is working! Test user found:", result.uid);
      } else {
        console.log("  API is working but test credentials failed (expected)");
      }
    } else {
      console.log("⚠️  Cannot test password verification: FIREBASE_WEB_API_KEY is missing\n");
    }
  } catch (error) {
    console.error("✗ Firebase initialization failed:", error);
  }
}

diagnoseAuth().catch(console.error);
