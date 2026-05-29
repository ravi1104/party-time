# party-time realtime server

Standalone realtime server for party-time. Handles:
- **Presence** - who's online in each room (with avatar, name, email)
- **Typing indicators** - real-time typing state shown in chat
- **Drawing game** - Socket.IO game namespace for the canvas game
- **Keep-alive** - clients ping every 30s; external bots hit `/ping` to keep Render awake

## Deploy to Render

1. Push this repo to GitHub
2. New Web Service on Render -> connect repo
3. **Root Directory**: `realtime-server`
4. **Build Command**: `npm install`
5. **Start Command**: `node server.js`
6. **Environment**: Node

Copy the service URL, for example `https://party-time-realtime.onrender.com`.

## Next.js env vars

Add to your Next.js app, either in Vercel or `.env.local`:

```env
NEXT_PUBLIC_REALTIME_URL=wss://party-time-realtime.onrender.com
NEXT_PUBLIC_SOCKET_URL=https://party-time-realtime.onrender.com
```

For local dev, run `node server.js` in this directory first:

```env
NEXT_PUBLIC_REALTIME_URL=ws://localhost:3001
NEXT_PUBLIC_SOCKET_URL=http://localhost:3001
```

## Endpoints

| Path | Description |
|------|-------------|
| `GET /health` | Status, uptime, connection count |
| `GET /ping` | Ping-pong for external keep-alive bots |
| `GET /rooms` | Who's online per room |
| `WS /ws` | WebSocket presence/typing connection |
| `Socket.IO /game` | Drawing game namespace |

## WebSocket protocol

Client -> Server:

```json
{ "type": "join", "roomId": "...", "userId": "...", "name": "...", "email": "...", "avatarUrl": "..." }
{ "type": "typing" }
{ "type": "stop-typing" }
{ "type": "ping" }
{ "type": "leave" }
```

Server -> Client:

```json
{ "type": "joined", "roomId": "...", "users": [...], "typing": [...] }
{ "type": "presence", "roomId": "...", "users": [...] }
{ "type": "typing", "roomId": "...", "users": [...] }
{ "type": "pong", "time": "..." }
```

## Keep Render awake

Point an external cron/uptime service (UptimeRobot, cron-job.org, etc.) to:

```text
https://your-app.onrender.com/ping
```

Every 5 minutes prevents the 15-minute spin-down. While any user has the app open, the WebSocket connection itself also keeps the server alive.
