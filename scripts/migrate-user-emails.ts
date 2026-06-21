import { getFirebaseAuth, getFirestoreDb } from "@/lib/firebase";

/**
 * Migration script to update Firebase Auth users with missing email fields
 * and sync Firestore user documents to ensure email consistency
 *
 * Run locally: node -r ts-node/register scripts/migrate-user-emails.ts
 */

async function migrateUserEmails() {
  console.log("=== User Email Migration ===\n");

  try {
    const auth = getFirebaseAuth();
    const db = getFirestoreDb();

    // Step 1: Get all users from Firebase Auth
    console.log("Step 1: Fetching all Firebase Auth users...");
    const listResult = await auth.listUsers(1000); // Get up to 1000 users
    console.log(`Found ${listResult.users.length} users in Firebase Auth\n`);

    let updated = 0;
    let skipped = 0;
    let errors = 0;

    // Step 2: For each user, check and sync email
    for (const firebaseUser of listResult.users) {
      if (!firebaseUser.email) {
        console.warn(`⚠️  User ${firebaseUser.uid} has no email in Firebase Auth`);
        console.log(`   Display Name: ${firebaseUser.displayName || "NOT SET"}`);
        console.log(`   Custom Claims: ${JSON.stringify(firebaseUser.customClaims || {})}`);

        // Try to find email from Firestore
        try {
          const snapshot = await db
            .collection("users")
            .where("id", "==", firebaseUser.uid)
            .limit(1)
            .get();

          if (!snapshot.empty) {
            const firestoreUser = snapshot.docs[0].data();
            if (firestoreUser.email) {
              console.log(`   ✓ Found email in Firestore: ${firestoreUser.email}`);
              console.log(`   → Would update Firebase Auth with this email\n`);
              // Uncomment to actually update:
              // await auth.updateUser(firebaseUser.uid, { email: firestoreUser.email });
              // updated++;
            } else {
              console.log(`   ✗ No email in Firestore either\n`);
              skipped++;
            }
          } else {
            console.log(`   ✗ User not found in Firestore\n`);
            skipped++;
          }
        } catch (err) {
          console.error(`   ✗ Error checking Firestore:`, err);
          errors++;
        }
      } else {
        // Email exists - verify it matches Firestore if it exists there
        try {
          const snapshot = await db
            .collection("users")
            .where("id", "==", firebaseUser.uid)
            .limit(1)
            .get();

          if (!snapshot.empty) {
            const firestoreUser = snapshot.docs[0].data();
            if (firestoreUser.email && firestoreUser.email.toLowerCase() !== firebaseUser.email.toLowerCase()) {
              console.warn(`⚠️  Email mismatch for user ${firebaseUser.uid}`);
              console.log(`   Firebase Auth: ${firebaseUser.email}`);
              console.log(`   Firestore: ${firestoreUser.email}`);
              console.log(`   → Firestore has incorrect email\n`);
            }
          }
        } catch (err) {
          console.error(`Error comparing emails for ${firebaseUser.uid}:`, err);
        }
      }
    }

    console.log("\n=== Summary ===");
    console.log(`Updated: ${updated}`);
    console.log(`Skipped: ${skipped}`);
    console.log(`Errors: ${errors}`);
    console.log("\nNote: Changes are not applied yet. Uncomment auth.updateUser() calls to apply.\n");
  } catch (error) {
    console.error("Migration failed:", error);
  }
}

migrateUserEmails().catch(console.error);
