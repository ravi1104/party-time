# Authentication Fix Report

## Issues Found

### 1. **Missing Production Environment Variables**
   - **Problem**: `FIREBASE_WEB_API_KEY` might not be set in production
   - **Impact**: Password verification via Firebase REST API fails
   - **Status**: ✅ Fixed with better error logging

### 2. **Incomplete Error Logging**
   - **Problem**: Auth errors weren't logged with enough detail
   - **Impact**: Hard to debug what's failing
   - **Status**: ✅ Fixed - added detailed logging to:
     - `auth.ts` - logs validation and user verification failures
     - `firebase.ts` - logs API errors and missing email

### 3. **Fallback for Incomplete User Profiles**
   - **Problem**: Firestore users might have incomplete email field
   - **Impact**: Users exist in Firebase Auth but not in Firestore, causing silent failures
   - **Status**: ✅ Fixed - `verifyUserCredentials()` now:
     - Looks up Firestore profile after Firebase Auth succeeds
     - Falls back to Firebase identity if profile not found
     - Returns user even if Firestore profile is incomplete

### 4. **Missing Firestore Storage Bucket**
   - **Problem**: FIREBASE_STORAGE_BUCKET not verified
   - **Impact**: Could cause failures if storage operations fail
   - **Status**: No change needed (storage is separate from auth)

## Changes Made

### File: `lib/firebase.ts`
- Enhanced `verifyFirebasePassword()` error logging
- Added email parameter to error logs
- Made `localId` check more explicit
- Handle missing email gracefully (use passed email as fallback)

### File: `lib/auth-store.ts`
- Modified `verifyUserCredentials()` to:
  - Look up Firestore profile after Firebase Auth succeeds
  - Merge Firebase identity with Firestore profile data
  - Return valid user even if Firestore profile missing
  - Log Firestore lookup failures as warnings (not errors)

### File: `auth.ts`
- Added detailed logging to `authorize()` callback
- Log validation failures with actual error messages
- Log successful logins with user ID

### File: `scripts/diagnose-auth.ts` (NEW)
- Created diagnostic script to check:
  - All environment variables
  - Firebase Admin SDK initialization
  - List all users in Firebase Auth
  - List all users in Firestore
  - Test password verification API

## Production Checklist

Before deploying to production, verify:

- [ ] `FIREBASE_WEB_API_KEY` is set in production environment
- [ ] `FIREBASE_PROJECT_ID` is correct
- [ ] `FIREBASE_CLIENT_EMAIL` is set
- [ ] `FIREBASE_PRIVATE_KEY` is set (with proper newlines)
- [ ] `FIREBASE_DATABASE_URL` is set
- [ ] Firebase Auth users exist with proper email fields
- [ ] Firestore users collection has documents with email field
- [ ] Run diagnostic script locally: `node -r ts-node/register scripts/diagnose-auth.ts`

## Debugging Steps

If login still fails in production:

1. **Check logs** - Look for `[auth]`, `[firebase-auth]`, or `[auth-store]` prefixed messages
2. **Check environment** - Verify all Firebase env vars are set correctly
3. **Verify users** - Run the diagnostic script to see what users exist
4. **Check API key** - Ensure `FIREBASE_WEB_API_KEY` is the Web API key (not Admin SDK key)
5. **Test endpoint** - Try the `/api/auth/callback/credentials` endpoint directly

## Migration Notes

This codebase transitioned from **username/password** to **email/password** login.

If you have old users in Firebase Auth with usernames instead of emails:
- Users cannot login until their Firebase Auth email is set
- Create a migration script to update Firebase Auth users with proper emails
- Sync email field from Firestore to Firebase Auth if needed
