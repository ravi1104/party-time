/**
 * party-time realtime server
 * Deploy to Render — handles presence, typing indicators, keep-alive pings.
 * The Next.js app connects to this via WebSocket (NEXT_PUBLIC_REALTIME_URL).
 */

const express = require("express");
const http = require("http");
const { WebSocketServer } = require("ws");
const cors = require("cors");

const app = express();
const server = http.createServer(app);

app.use(cors());
app.use(express.json());

// ─── In-memory state ──────────────────────────────────────────────────────────

/** roomId -> Set<WebSocket> */
const roomClients = new Map();

/** ws -> { userId, name, email, avatarUrl, roomId, joinedAt, lastSeen } */
const connMeta = new Map();

/** roomId -> Map<userId, { name, avatarUrl, userId, timer }> */
const typingState = new Map();

let startTime = Date.now();

// ─── Helpers ──────────────────────────────────────────────────────────────────

function send(ws, data) {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(data));
  }
}

function broadcast(roomId, data, excludeWs = null) {
  const clients = roomClients.get(roomId);
  if (!clients) return;
  const msg = JSON.stringify(data);
  for (const ws of clients) {
    if (ws !== excludeWs && ws.readyState === ws.OPEN) {
      ws.send(msg);
    }
  }
}

function getPresence(roomId) {
  const clients = roomClients.get(roomId);
  if (!clients) return [];
  const users = [];
  for (const ws of clients) {
    const m = connMeta.get(ws);
    if (m && ws.readyState === ws.OPEN) {
      users.push({
        userId: m.userId,
        name: m.name,
        email: m.email,
        avatarUrl: m.avatarUrl,
        joinedAt: m.joinedAt,
        lastSeen: m.lastSeen,
      });
    }
  }
  return users;
}

function getTyping(roomId) {
  const room = typingState.get(roomId);
  if (!room) return [];
  return Array.from(room.values()).map(({ userId, name, avatarUrl }) => ({ userId, name, avatarUrl }));
}

function stopTyping(roomId, userId) {
  const room = typingState.get(roomId);
  if (!room) return;
  const entry = room.get(userId);
  if (entry) {
    clearTimeout(entry.timer);
    room.delete(userId);
  }
  if (room.size === 0) typingState.delete(roomId);
}

function startTyping(ws, roomId, userId, name, avatarUrl) {
  if (!typingState.has(roomId)) typingState.set(roomId, new Map());
  const room = typingState.get(roomId);

  // Clear existing auto-stop timer
  const existing = room.get(userId);
  if (existing) clearTimeout(existing.timer);

  // Auto-clear after 4s of no updates
  const timer = setTimeout(() => {
    stopTyping(roomId, userId);
    broadcast(roomId, { type: "typing", roomId, users: getTyping(roomId) });
  }, 4000);

  room.set(userId, { userId, name, avatarUrl, timer });
  broadcast(roomId, { type: "typing", roomId, users: getTyping(roomId) }, ws);
}

function joinRoom(ws, { roomId, userId, name, email, avatarUrl }) {
  // Leave any previous room first
  const prev = connMeta.get(ws);
  if (prev?.roomId && prev.roomId !== roomId) {
    leaveRoom(ws, prev.roomId, false);
  }

  if (!roomClients.has(roomId)) roomClients.set(roomId, new Set());
  roomClients.get(roomId).add(ws);

  const now = new Date().toISOString();
  connMeta.set(ws, {
    userId: userId || `anon-${Math.random().toString(36).slice(2, 8)}`,
    name: name || "Guest",
    email: email || null,
    avatarUrl: avatarUrl || null,
    roomId,
    joinedAt: now,
    lastSeen: now,
  });

  // Tell the joiner the current room state
  send(ws, {
    type: "joined",
    roomId,
    users: getPresence(roomId),
    typing: getTyping(roomId),
  });

  // Tell everyone else someone joined
  broadcast(roomId, { type: "presence", roomId, users: getPresence(roomId) }, ws);
}

function leaveRoom(ws, roomId, deleteMetadata = true) {
  const meta = connMeta.get(ws);
  if (meta) stopTyping(roomId, meta.userId);

  const clients = roomClients.get(roomId);
  if (clients) {
    clients.delete(ws);
    if (clients.size === 0) roomClients.delete(roomId);
  }

  if (deleteMetadata) connMeta.delete(ws);

  broadcast(roomId, { type: "presence", roomId, users: getPresence(roomId) });
}

// ─── HTTP endpoints ───────────────────────────────────────────────────────────

/** Render health check + general status */
app.get("/health", (_req, res) => {
  const totalConns = Array.from(roomClients.values()).reduce((s, set) => s + set.size, 0);
  res.json({
    status: "ok",
    uptime: Math.floor((Date.now() - startTime) / 1000),
    connections: totalConns,
    rooms: roomClients.size,
    memory: `${Math.round(process.memoryUsage().heapUsed / 1024 / 1024)} MB`,
  });
});

/** External ping bots hit this to keep Render awake */
app.get("/ping", (_req, res) => {
  res.json({ pong: true, time: new Date().toISOString(), uptime: Math.floor((Date.now() - startTime) / 1000) });
});

/** Room stats (who's online per room) */
app.get("/rooms", (_req, res) => {
  const rooms = {};
  for (const [roomId, clients] of roomClients) {
    const users = [];
    for (const ws of clients) {
      const m = connMeta.get(ws);
      if (m) users.push({ name: m.name, lastSeen: m.lastSeen });
    }
    rooms[roomId] = { online: clients.size, users };
  }
  res.json({ rooms, totalOnline: Array.from(roomClients.values()).reduce((s, c) => s + c.size, 0) });
});

// ─── WebSocket ────────────────────────────────────────────────────────────────

const wss = new WebSocketServer({ server, path: "/ws" });

wss.on("connection", (ws) => {
  ws.isAlive = true;
  ws.on("pong", () => { ws.isAlive = true; });

  ws.on("message", (raw) => {
    let data;
    try { data = JSON.parse(raw.toString()); } catch { return; }

    const meta = connMeta.get(ws);

    switch (data.type) {
      case "join":
        joinRoom(ws, data);
        break;

      case "typing":
        if (meta) startTyping(ws, meta.roomId, meta.userId, meta.name, meta.avatarUrl);
        break;

      case "stop-typing":
        if (meta) {
          stopTyping(meta.roomId, meta.userId);
          broadcast(meta.roomId, { type: "typing", roomId: meta.roomId, users: getTyping(meta.roomId) });
        }
        break;

      case "ping":
        if (meta) meta.lastSeen = new Date().toISOString();
        send(ws, { type: "pong", time: new Date().toISOString() });
        break;

      case "leave":
        if (meta?.roomId) leaveRoom(ws, meta.roomId);
        break;
    }
  });

  ws.on("close", () => {
    const meta = connMeta.get(ws);
    if (meta?.roomId) leaveRoom(ws, meta.roomId);
  });

  ws.on("error", () => {
    const meta = connMeta.get(ws);
    if (meta?.roomId) leaveRoom(ws, meta.roomId);
  });
});

// ─── Server-side heartbeat — terminates dead connections every 30s ─────────────

const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      const meta = connMeta.get(ws);
      if (meta?.roomId) leaveRoom(ws, meta.roomId);
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 30_000);

wss.on("close", () => clearInterval(heartbeat));

// ─── Start ────────────────────────────────────────────────────────────────────

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  startTime = Date.now();
  console.log(`[party-time realtime] listening on port ${PORT}`);
  console.log(`  WebSocket : ws://localhost:${PORT}/ws`);
  console.log(`  Health    : http://localhost:${PORT}/health`);
  console.log(`  Ping      : http://localhost:${PORT}/ping`);
});
