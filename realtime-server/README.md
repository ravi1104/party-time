# party-time realtime server

Standalone WebSocket server for party-time. Handles:
- **Presence** — who's online in each room (with avatar, name, email)
- **Typing indicators** — real-time "X is typing…" shown in chat
- **Keep-alive** — clients ping every 30s; external bots hit `/ping` to keep Render awake

## Deploy to Render

1. Push this repo to GitHub
2. New Web Service on Render → connect repo
3. **Root Directory**: `realtime-server`
4. **Build Command**: `npm install`
5. **Start Command**: `node server.js`
6. **Environment**: Node

That's it. Copy the service URL (e.g. `https://party-time-realtime.onrender.com`).

## Next.js env vars

Add to your Next.js app (Vercel or `.env.local`):

```
NEXT_PUBLIC_REALTIME_URL=wss://party-time-realtime.onrender.com
```

For local dev (run `node server.js` in this dir first):
```
NEXT_PUBLIC_REALTIME_URL=ws://localhost:3001
```

## Endpoints

| Path | Description |
|------|-------------|
| `GET /health` | Status, uptime, connection count |
| `GET /ping` | Ping-pong for external keep-alive bots |
| `GET /rooms` | Who's online per room |
| `WS /ws` | WebSocket connection |

## WebSocket protocol

**Client → Server:**
```json
{ "type": "join",        "roomId": "...", "userId": "...", "name": "...", "email": "...", "avatarUrl": "..." }
{ "type": "typing" }
{ "type": "stop-typing" }
{ "type": "ping" }
{ "type": "leave" }
```

**Server → Client:**
```json
{ "type": "joined",   "roomId": "...", "users": [...], "typing": [...] }
{ "type": "presence", "roomId": "...", "users": [...] }
{ "type": "typing",   "roomId": "...", "users": [...] }
{ "type": "pong",     "time": "..." }
```

## Keep Render awake

Point an external cron/uptime service (UptimeRobot, cron-job.org, etc.) to:
```
https://your-app.onrender.com/ping
```
Every 5 minutes prevents the 15-minute spin-down. While any user has the app open,
the WebSocket connection itself also keeps the server alive.
