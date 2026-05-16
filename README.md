# party-time

party-time is a minimal Next.js App Router prototype for a private movie night for two.

## Included in this scaffold

- Private room shell to host synchronized viewing and chat
- Tailwind-powered listening dashboard with YouTube playback, themes, and chat
- Protected room lobby at `/rooms` for old rooms and new room creation
- Socket.IO realtime room sync through the local custom server
- Manually managed MongoDB accounts (no public signup)
- JWT sessions, bcrypt password hashing, and simple MongoDB persistence

## Run locally

```bash
npm install
npm run dev
```

`npm run dev` starts `server.mjs`, which runs Next.js and Socket.IO together. Keep this custom server path for realtime room sync.

### MongoDB setup

1. Install MongoDB locally or use a MongoDB Atlas URI.
2. Set env vars in `.env.local` (or your environment):

```env
MONGODB_URI=mongodb://localhost:27017
MONGODB_DB=partytime
AUTH_SECRET=your-very-secret-key
# Optional for local development only
# AUTH_URL=http://localhost:3000
```

3. Start app:

```bash
npm run dev
```

## Deploying to Vercel

- Add `MONGODB_URI`, `MONGODB_DB`, and `AUTH_SECRET` in your Vercel project settings before the first production build.
- This app uses standard Next.js `build` and `start` commands and is compatible with Vercel.

## Notes

- User accounts are stored in the MongoDB `auth_users` collection.
- If you want to rename back or change branding, update the `app/manifest.ts`, `app/layout.tsx`, and `package.json` fields.
