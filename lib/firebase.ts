import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getDatabase } from "firebase-admin/database";
import { getAuth } from "firebase-admin/auth";
import { getStorage } from "firebase-admin/storage";

function initFirebase() {
  if (getApps().length > 0) {
    return getApps()[0]!;
  }

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  const databaseURL = process.env.FIREBASE_DATABASE_URL;

  if (!projectId || !clientEmail || !privateKey) {
    throw new Error(
      "Missing Firebase credentials. Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY."
    );
  }

  return initializeApp({
    credential: cert({ projectId, clientEmail, privateKey }),
    databaseURL,
  });
}

export function getFirestoreDb() {
  initFirebase();
  return getFirestore();
}

export function getRealtimeDb() {
  if (!process.env.FIREBASE_DATABASE_URL) {
    throw new Error("Missing FIREBASE_DATABASE_URL for Realtime Database.");
  }
  initFirebase();
  return getDatabase();
}

export function getFirebaseAuth() {
  initFirebase();
  return getAuth();
}

export function getFirebaseStorage() {
  const bucket = process.env.FIREBASE_STORAGE_BUCKET;
  if (!bucket) throw new Error("Missing FIREBASE_STORAGE_BUCKET.");
  initFirebase();
  return getStorage().bucket(bucket);
}

// Verifies a user's password via the Firebase Auth REST API.
// Returns the essential Firebase identity on success, null if credentials are wrong.
export async function verifyFirebasePassword(
  email: string,
  password: string
): Promise<{ uid: string; email: string; name: string } | null> {
  const apiKey = process.env.FIREBASE_WEB_API_KEY;
  if (!apiKey) {
    throw new Error("Missing FIREBASE_WEB_API_KEY for password verification.");
  }

  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: false }),
    }
  );

  const data = (await res.json()) as {
    localId?: string;
    email?: string;
    displayName?: string;
    error?: { code?: number; message?: string };
  };

  if (!res.ok) {
    // Auth.js deliberately turns a null Credentials result into CredentialsSignin.
    // Log Firebase's reason on the server so production configuration failures are
    // distinguishable from an invalid email/password, without logging credentials.
    console.error("[firebase-auth] Password sign-in failed", {
      status: res.status,
      code: data.error?.code,
      message: data.error?.message,
    });
    return null;
  }

  if (!data.localId || !data.email) {
    console.error("[firebase-auth] Password sign-in returned an incomplete identity.");
    return null;
  }

  return {
    uid: data.localId,
    email: data.email,
    name: data.displayName?.trim() || data.email.split("@")[0] || "Party Time member",
  };
}
