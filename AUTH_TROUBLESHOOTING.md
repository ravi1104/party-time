# Authentication Troubleshooting Guide

## Quick Diagnosis

### Step 1: Check Environment Variables (Production)
Make sure these are set in your production environment (Vercel/Railway/etc):

```
FIREBASE_PROJECT_ID=party-time-47c86
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-fbsvc@party-time-47c86.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY=... (with proper \n newlines)
FIREBASE_DATABASE_URL=https://party-time-47c86-default-rtdb.asia-southeast1.firebasedatabase.app
FIREBASE_WEB_API_KEY=AIzaSyBI8iXZu_9H9nDGs_6P77GSd0xm8ZSCqjM
```

**⚠️ Critical**: `FIREBASE_WEB_API_KEY` is commonly forgotten in production!

### Step 2: Check Logs
Look for these log patterns in production:
- `[auth] Validation failed` - Email/password format invalid
- `[auth] User verification failed` - Credentials don't match
- `[firebase-auth] Password sign-in failed` - Firebase API error
- `[auth-store] Failed to lookup Firestore profile` - Firestore connection issue

### Step 3: Verify User Data
Users must exist in **both**:
1. **Firebase Auth** - With email field set
2. **Firestore** - In the `users` collection with email field

If a user is only in one place, the login will fail.

## Common Issues & Solutions

### Issue: "CredentialsSignin" Error

**Cause 1: FIREBASE_WEB_API_KEY Missing**
```
Error: Missing FIREBASE_WEB_API_KEY for password verification.
```
**Solution**: Add `FIREBASE_WEB_API_KEY` to production environment

**Cause 2: User Not in Firebase Auth**
- User exists in Firestore but not Firebase Auth
- **Solution**: Create user via Firebase Console or API

**Cause 3: User Missing Email in Firebase Auth**
- User was created with username instead of email
- **Solution**: Run migration script (see below)

**Cause 4: Wrong API Key**
- Using Admin SDK key instead of Web API key
- **Solution**: Get Web API key from Firebase Console > Project Settings > General tab

### Issue: Email/Password Validation Fails

**Cause**: Email format invalid or password too short
**Solution**: Check frontend validation matches server schema:
- Email: valid format, max 120 chars
- Password: 6-72 chars

### Issue: Login Works Locally but Not in Production

**Cause**: Environment variables not propagated to production
**Solution**:
1. Check that Vercel/Railway has env vars set
2. Redeploy after adding env vars
3. Check that FIREBASE_WEB_API_KEY matches your Firebase project

## Running Diagnostic Tools

### Local Diagnosis
```bash
# Check Firebase setup and list users
node -r ts-node/register scripts/diagnose-auth.ts

# Find users missing email and see what needs syncing
node -r ts-node/register scripts/migrate-user-emails.ts
```

### Production Diagnosis
1. Enable detailed logging (see next section)
2. Try login and watch server logs
3. Look for `[auth]`, `[firebase-auth]`, `[auth-store]` prefixed messages

## Enabling Detailed Logging

The code now logs:
- Validation failures with actual error messages
- User verification failures with email
- Firebase API errors with status code and error message
- Firestore lookup failures with details

Check your production logs for these patterns when login fails.

## Database Schema Requirements

### Firebase Auth User
```
- uid (auto-generated)
- email (REQUIRED for email/password login)
- displayName (optional, falls back to email prefix)
- password (Firebase manages this)
```

### Firestore `users` Collection Document
```
{
  id: string,           // Must match Firebase Auth uid
  name: string,         // User's display name
  email: string,        // Must match Firebase Auth email
  city: string,         // Optional
  ageGroup: enum,       // "kids" | "young-adult" | "guardian"
  role: enum,           // "student" | "member" | "guardian"
  guardianEmail: string | null,
  createdAt: ISO string // Timestamp
}
```

## Migration from Username to Email

If you switched from username-based auth to email-based:

1. Old Firebase Auth users might have `uid` as username
2. New users should have `email` field
3. To fix old users:
   ```bash
   node -r ts-node/register scripts/migrate-user-emails.ts
   ```
   This script will show you which users need email updates

## Next Steps

1. **Verify production env vars** - Double-check all Firebase variables are set
2. **Run diagnostics locally** - See what users exist and their state
3. **Check logs** - Monitor production logs during login attempts
4. **Run migration if needed** - Update old users with email field
5. **Test login** - Try login with known email/password in production

## Still Having Issues?

Check these in order:
1. Is `FIREBASE_WEB_API_KEY` set in production? ✓
2. Do Firebase Auth users have `email` field? ✓
3. Do Firestore users have matching `email` field? ✓
4. Are you using correct email/password combo? ✓
5. Does the error message in logs give more detail? ✓

The updated code with better logging will help identify the exact issue!
