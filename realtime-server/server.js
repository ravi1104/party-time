/**
 * party-time realtime server
 * Deploy to Render — handles presence, typing indicators, keep-alive pings.
 * The Next.js app connects to this via WebSocket (NEXT_PUBLIC_REALTIME_URL).
 */

const express = require("express");
const http = require("http");
const { WebSocketServer } = require("ws");
const { Server } = require("socket.io");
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

/**
 * Live play state per room — updated by room-sync events, sent to new joiners.
 * roomId -> { isPlaying, positionAtUpdate, updatedAtMs, volume, youtubeUrl }
 */
const roomSyncState = new Map();

/** roomId -> subtitle library shared in-memory while the room is online */
const roomSubtitleLibraries = new Map();

function applyRoomSync(roomId, syncType, payload) {
  const cur = roomSyncState.get(roomId) ?? {};
  const now = Date.now();
  if (syncType === "play") {
    roomSyncState.set(roomId, { ...cur, isPlaying: true, positionAtUpdate: payload.positionSeconds ?? cur.positionAtUpdate ?? 0, updatedAtMs: now });
  } else if (syncType === "pause") {
    roomSyncState.set(roomId, { ...cur, isPlaying: false, positionAtUpdate: payload.positionSeconds ?? cur.positionAtUpdate ?? 0, updatedAtMs: now });
  } else if (syncType === "seek") {
    roomSyncState.set(roomId, { ...cur, positionAtUpdate: payload.positionSeconds ?? cur.positionAtUpdate ?? 0, updatedAtMs: now });
  } else if (syncType === "url") {
    roomSyncState.set(roomId, { ...cur, isPlaying: true, positionAtUpdate: 0, updatedAtMs: now, youtubeUrl: payload.youtubeUrl });
  } else if (syncType === "stream-navigate") {
    roomSyncState.set(roomId, { ...cur, isPlaying: false, positionAtUpdate: 0, updatedAtMs: now, youtubeUrl: payload.youtubeUrl });
  } else if (syncType === "admin-sync-push") {
    roomSyncState.set(roomId, { ...cur, positionAtUpdate: payload.positionSeconds ?? cur.positionAtUpdate ?? 0, updatedAtMs: payload.sentAtMs ?? now, isPlaying: payload.isPlaying ?? cur.isPlaying ?? false });
  }
}

function applySubtitleLibrary(roomId, payload) {
  if (!payload || !Array.isArray(payload.items)) return;
  roomSubtitleLibraries.set(roomId, payload.items);
}

/** Socket.IO drawing game room state */
const gameRooms = new Map();

/** Socket.IO snake-ladder game room state */
const slRooms = new Map();

const SL_BOARDS = {
  easy: {
    3: 20, 6: 14, 11: 28, 15: 34, 17: 74, 22: 37, 38: 59, 49: 67,
    57: 76, 61: 78, 73: 86, 81: 98, 88: 91, // ladders
    8: 4, 18: 1, 26: 10, 54: 36, 60: 23, 75: 28, 90: 48, // snakes
  },
  medium: {
    3: 20, 6: 14, 11: 28, 15: 34, 17: 74, 22: 37, 38: 59, 49: 67,
    57: 76, 61: 78, 73: 86, 81: 98, 88: 91, // ladders
    8: 4, 18: 1, 26: 10, 51: 6, 54: 36, 56: 1, 60: 23, 75: 28,
    83: 45, 85: 59, 90: 48, 92: 25, 97: 87, 99: 63, // snakes
  },
  hard: {
    3: 20, 17: 74, 22: 37, 38: 59, 81: 98, // ladders
    8: 4, 18: 1, 26: 10, 51: 6, 54: 36, 56: 1, 60: 23, 75: 28,
    83: 45, 85: 59, 90: 48, 92: 25, 97: 87, 99: 63, // snakes
  },
};
const SL_COLORS = ["#ef4444", "#3b82f6", "#22c55e", "#f59e0b"];

function getSLRoom(roomId) {
  if (!slRooms.has(roomId)) {
    slRooms.set(roomId, {
      players: [],
      currentTurnIndex: 0,
      gameRunning: false,
      winner: null,
      pendingStart: null,
      stopTimeout: null,
      botTurnTimeout: null,
      difficulty: "medium",
      arena: "classic",
    });
  }
  return slRooms.get(roomId);
}

function getCurrentDrawer(room) {
  return room.players.find((p) => p.id === room.currentDrawerId) ?? room.players[room.drawerIndex] ?? null;
}

function lookupBoardCell(board, pos) {
  if (!board) return null;
  if (board.snakes !== undefined || board.ladders !== undefined) {
    if (board.snakes?.[pos] !== undefined) return { dest: board.snakes[pos], type: "snake" };
    if (board.ladders?.[pos] !== undefined) return { dest: board.ladders[pos], type: "ladder" };
    return null;
  }
  if (board[pos] !== undefined) {
    const dest = board[pos];
    return { dest, type: dest > pos ? "ladder" : "snake" };
  }
  return null;
}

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

function getGameRoom(roomId) {
  if (!gameRooms.has(roomId)) {
    gameRooms.set(roomId, {
      players: [],
      word: null,
      drawerIndex: 0,
      turnTimeout: null,
      stopTimeout: null,
      gameRunning: false,
      playerGuessedRightWord: [],
      roundsCompleted: 0,
      turnDuration: 60,
      totalRounds: 10,
      currentDrawerId: null,
      pendingStart: null,
    });
  }
  return gameRooms.get(roomId);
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
  const syncState = roomSyncState.get(roomId);
  const subtitleLibrary = roomSubtitleLibraries.get(roomId);
  send(ws, {
    type: "joined",
    roomId,
    users: getPresence(roomId),
    typing: getTyping(roomId),
    ...(syncState ? { roomSync: syncState } : {}),
    ...(subtitleLibrary ? { subtitleLibrary } : {}),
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
    if (clients.size === 0) {
      roomClients.delete(roomId);
      roomSubtitleLibraries.delete(roomId);
    }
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
    gameRooms: gameRooms.size,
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

      case "room-sync":
        if (meta?.roomId && data.syncType) {
          if (data.syncType === "request-sync") {
            // Respond only to the requester with current live state
            const sync = roomSyncState.get(meta.roomId);
            if (sync) send(ws, { type: "room-sync", syncType: "join-state", payload: sync });
            const subtitleLibrary = roomSubtitleLibraries.get(meta.roomId);
            if (subtitleLibrary) send(ws, { type: "joined", roomId: meta.roomId, users: getPresence(meta.roomId), typing: getTyping(meta.roomId), subtitleLibrary });
          } else {
            if (data.syncType === "subtitle-library") {
              applySubtitleLibrary(meta.roomId, data.payload ?? {});
            } else {
              applyRoomSync(meta.roomId, data.syncType, data.payload ?? {});
            }
            broadcast(meta.roomId, { type: "room-sync", syncType: data.syncType, payload: data.payload ?? {} }, ws);
          }
        }
        break;

      case "voice-signal":
        if (meta?.roomId && data.payload && typeof data.payload === "object") {
          broadcast(meta.roomId, {
            type: "voice-signal",
            payload: {
              ...data.payload,
              fromUserId: meta.userId,
              fromName: meta.name,
            },
          }, ws);
        }
        break;

      case "local-media-signal":
        if (meta?.roomId && data.payload && typeof data.payload === "object") {
          broadcast(meta.roomId, {
            type: "local-media-signal",
            payload: {
              ...data.payload,
              fromUserId: meta.userId,
              fromName: meta.name,
            },
          }, ws);
        }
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

// ─── Socket.IO drawing game ───────────────────────────────────────────────────

const io = new Server(server, {
  cors: { origin: "*" },
  pingTimeout: 60000,
});

const gameNsp = io.of("/game");

gameNsp.on("connection", (socket) => {
  let joinedRoom = null;

  socket.on("watch-room", ({ roomId }) => {
    joinedRoom = roomId;
    socket.join(roomId);
    const room = getGameRoom(roomId);
    socket.emit("updated-players", room.players);
    socket.emit("game-state", { gameStarted: room.gameRunning });
    if (room.pendingStart && !room.players.some((p) => p.id === socket.id)) {
      socket.emit("game-invite", room.pendingStart);
    }
  });

  socket.on("join-room", ({ roomId, username, avatar }) => {
    joinedRoom = roomId;
    socket.join(roomId);
    const room = getGameRoom(roomId);

    if (room.stopTimeout) { clearTimeout(room.stopTimeout); room.stopTimeout = null; }

    if (!room.players.some((p) => p.id === socket.id)) {
      room.players.push({ id: socket.id, name: username, points: 0, avatar: avatar ?? "" });
    }

    gameNsp.to(roomId).emit("updated-players", room.players);

    if (room.gameRunning) {
      socket.emit("game-already-started", {});
      socket.emit("round-info", { current: room.roundsCompleted + 1, total: room.totalRounds });
    } else {
      socket.emit("game-state", { gameStarted: false });
    }

    if (room.pendingStart && room.players.length >= 2 && !room.gameRunning) {
      startGame(roomId);
    }
  });

  socket.on("request-start", ({ roomId, duration, rounds }) => {
    const room = gameRooms.get(roomId);
    if (!room || room.gameRunning) return;
    if (typeof duration === "number") room.turnDuration = Math.max(20, Math.min(120, duration));
    if (typeof rounds === "number") room.totalRounds = Math.max(1, Math.min(50, rounds));
    if (room.players.length < 2) {
      const requester = room.players.find((p) => p.id === socket.id);
      room.pendingStart = {
        requestedBy: socket.id,
        requestedByName: requester?.name ?? "Someone",
        turnDuration: room.turnDuration,
        totalRounds: room.totalRounds,
      };
      gameNsp.to(roomId).emit("game-invite", room.pendingStart);
      gameNsp.to(roomId).emit("game-state", { gameStarted: false });
      return;
    }
    startGame(roomId);
  });

  socket.on("stop-game", ({ roomId }) => {
    const room = gameRooms.get(roomId);
    if (!room || !room.gameRunning) return;
    endGame(roomId);
  });

  socket.on("play-again", ({ roomId, duration, rounds }) => {
    const room = gameRooms.get(roomId);
    if (!room || room.gameRunning) return;
    room.pendingStart = null;
    if (typeof duration === "number") room.turnDuration = Math.max(20, Math.min(120, duration));
    if (typeof rounds === "number") room.totalRounds = Math.max(1, Math.min(50, rounds));
    room.players.forEach((p) => { p.points = 0; });
    gameNsp.to(roomId).emit("updated-players", room.players);
    gameNsp.to(roomId).emit("game-ready", {
      turnDuration: room.turnDuration,
      totalRounds: room.totalRounds,
    });
  });

  socket.on("sending", ({ roomId, data }) => {
    socket.to(roomId).emit("receiving", data);
  });

  socket.on("sending-chat", ({ roomId, inputMessage }) => {
    if (!roomId || !inputMessage) return;
    const room = getGameRoom(roomId);
    const idx = room.players.findIndex((p) => p.id === socket.id);
    let rightGuess = false;

    if (room.word && inputMessage.toLowerCase() === room.word.toLowerCase()) {
      rightGuess = true;
      if (idx > -1) room.players[idx].points += 100;
    }

    gameNsp.to(roomId).emit("recieve-chat", {
      msg: inputMessage,
      player: idx > -1 ? room.players[idx] : null,
      rightGuess,
      players: room.players,
    });

    if (rightGuess && idx > -1 && !room.playerGuessedRightWord.includes(socket.id)) {
      room.playerGuessedRightWord.push(socket.id);
      const nonDrawers = room.players.length - 1;
      if (nonDrawers > 0 && room.playerGuessedRightWord.length >= nonDrawers) {
        gameNsp.to(roomId).emit("all-guessed-correct", {});
        room.playerGuessedRightWord = [];
        endTurn(roomId);
      }
    }
  });

  socket.on("word-select", ({ roomId, word }) => {
    const room = getGameRoom(roomId);
    if (!room) return;
    if (getCurrentDrawer(room)?.id !== socket.id) return;
    room.word = word;
    gameNsp.to(roomId).emit("word-len", word.length);
    startDraw(roomId);
  });

  socket.on("skip-turn", ({ roomId }) => {
    const room = gameRooms.get(roomId);
    if (!room || !room.gameRunning || room.players.length === 0) return;
    if (getCurrentDrawer(room)?.id !== socket.id) return;
    endTurn(roomId);
  });

  socket.on("disconnect", () => {
    if (!joinedRoom) return;
    const room = gameRooms.get(joinedRoom);
    if (!room) return;

    const idx = room.players.findIndex((p) => p.id === socket.id);
    if (idx > -1) room.players.splice(idx, 1);
    gameNsp.to(joinedRoom).emit("updated-players", room.players);

    if (room.players.length === 0) {
      if (room.turnTimeout) clearTimeout(room.turnTimeout);
      if (room.stopTimeout) clearTimeout(room.stopTimeout);
      gameRooms.delete(joinedRoom);
      return;
    }

    if (room.players.length < 2 && room.gameRunning) {
      if (room.stopTimeout) clearTimeout(room.stopTimeout);
      room.stopTimeout = setTimeout(() => {
        const r = gameRooms.get(joinedRoom);
        if (r && r.players.length < 2 && r.gameRunning) stopGame(joinedRoom);
        if (r) r.stopTimeout = null;
      }, 1500);
    }
  });
});

function startGame(roomId) {
  const room = getGameRoom(roomId);
  room.gameRunning = true;
  room.pendingStart = null;
  room.drawerIndex = 0;
  room.roundsCompleted = 0;
  room.word = null;
  room.playerGuessedRightWord = [];
  gameNsp.to(roomId).emit("game-start", {
    turnDuration: room.turnDuration,
    totalRounds: room.totalRounds,
  });
  gameNsp.to(roomId).emit("round-info", { current: 1, total: room.totalRounds });
  startTurn(roomId);
}

function stopGame(roomId) {
  const room = gameRooms.get(roomId);
  if (!room) return;
  room.gameRunning = false;
  room.pendingStart = null;
  room.drawerIndex = 0;
  room.word = null;
  room.playerGuessedRightWord = [];
  if (room.turnTimeout) { clearTimeout(room.turnTimeout); room.turnTimeout = null; }
  gameNsp.to(roomId).emit("game-stop", {});
}

function endGame(roomId) {
  const room = gameRooms.get(roomId);
  if (!room) return;
  room.gameRunning = false;
  room.pendingStart = null;
  if (room.turnTimeout) { clearTimeout(room.turnTimeout); room.turnTimeout = null; }
  const sorted = [...room.players].sort((a, b) => b.points - a.points);
  gameNsp.to(roomId).emit("game-end", { players: sorted });
}

function startTurn(roomId) {
  const room = getGameRoom(roomId);
  if (!room || room.players.length === 0) return;
  if (room.drawerIndex >= room.players.length) room.drawerIndex = 0;
  room.word = null;
  room.playerGuessedRightWord = [];
  room.currentDrawerId = room.players[room.drawerIndex]?.id ?? null;
  gameNsp.to(roomId).emit("start-turn", room.players[room.drawerIndex]);
}

function startDraw(roomId) {
  const room = getGameRoom(roomId);
  if (!room || room.players.length === 0) return;
  const drawer = getCurrentDrawer(room);
  if (!drawer) return;
  gameNsp.to(roomId).emit("start-draw", drawer);
  if (room.turnTimeout) clearTimeout(room.turnTimeout);
  room.turnTimeout = setTimeout(() => endTurn(roomId), room.turnDuration * 1000);
}

function endTurn(roomId) {
  const room = gameRooms.get(roomId);
  if (!room || room.players.length === 0) return;

  const drawer = getCurrentDrawer(room);
  if (!drawer) return;

  gameNsp.to(roomId).emit("end-turn", drawer);
  room.playerGuessedRightWord = [];
  if (room.turnTimeout) { clearTimeout(room.turnTimeout); room.turnTimeout = null; }

  const drawerIndex = room.players.findIndex((p) => p.id === drawer.id);
  room.drawerIndex = (drawerIndex > -1 ? drawerIndex : room.drawerIndex) + 1;
  room.currentDrawerId = null;
  if (room.drawerIndex >= room.players.length) {
    room.drawerIndex = 0;
    room.roundsCompleted++;

    if (room.roundsCompleted >= room.totalRounds) {
      endGame(roomId);
      return;
    }

    gameNsp.to(roomId).emit("round-info", {
      current: room.roundsCompleted + 1,
      total: room.totalRounds,
    });
  }

  startTurn(roomId);
}

// ─── Socket.IO snake-ladder game ─────────────────────────────────────────────

const slNsp = io.of("/snakeladder");

slNsp.on("connection", (socket) => {
  let joinedRoom = null;

  socket.on("watch-room", ({ roomId }) => {
    joinedRoom = roomId;
    socket.join(roomId);
    const room = getSLRoom(roomId);
    socket.emit("updated-players", room.players);
    socket.emit("game-state", { gameStarted: room.gameRunning });
    if (room.pendingStart && !room.players.some((p) => p.id === socket.id)) {
      socket.emit("game-invite", room.pendingStart);
    }
  });

  socket.on("join-room", ({ roomId, username, avatar }) => {
    joinedRoom = roomId;
    socket.join(roomId);
    const room = getSLRoom(roomId);
    if (room.stopTimeout) { clearTimeout(room.stopTimeout); room.stopTimeout = null; }
    if (!room.players.some((p) => p.id === socket.id) && room.players.length < 4) {
      const color = SL_COLORS[room.players.length];
      room.players.push({ id: socket.id, name: username, avatar: avatar ?? "", pos: 1, color });
    }
    slNsp.to(roomId).emit("updated-players", room.players);
    if (room.gameRunning) {
      socket.emit("game-already-started", { currentTurnIndex: room.currentTurnIndex, difficulty: room.difficulty, arena: room.arena, board: room.board });
    } else {
      socket.emit("game-state", { gameStarted: false });
    }
    if (room.pendingStart && room.players.length >= 2 && !room.gameRunning) {
      startSLGame(roomId);
    }
  });

  socket.on("request-start", ({ roomId, withBot = false, difficulty = "medium", board = null, arena = "classic" }) => {
    const room = slRooms.get(roomId);
    if (!room) {
      socket.emit("start-result", { ok: false, error: "Game room was not found. Reopen Snake & Ladder and try again." });
      return;
    }
    if (room.gameRunning) {
      socket.emit("start-result", { ok: false, error: "A Snake & Ladder game is already running." });
      return;
    }

    const botIndex = room.players.findIndex((p) => p.id === "sl-bot");
    if (withBot && botIndex === -1 && room.players.length < 4) {
      room.players.push({
        id: "sl-bot",
        name: "Bot",
        avatar: "",
        pos: 1,
        color: SL_COLORS[room.players.length],
      });
      slNsp.to(roomId).emit("updated-players", room.players);
    } else if (!withBot && botIndex !== -1) {
      room.players.splice(botIndex, 1);
      room.players.forEach((p, i) => { p.color = SL_COLORS[i]; });
      slNsp.to(roomId).emit("updated-players", room.players);
    }

    room.difficulty = ["easy", "medium", "hard"].includes(difficulty) ? difficulty : "medium";
    room.arena = ["classic", "ice", "forest", "space", "ocean"].includes(arena) ? arena : "classic";
    room.board = (board && typeof board === "object" && board.snakes && board.ladders)
      ? board : SL_BOARDS[room.difficulty];

    if (room.players.length < 2) {
      const requester = room.players.find((p) => p.id === socket.id);
      room.pendingStart = { requestedBy: socket.id, requestedByName: requester?.name ?? "Someone" };
      slNsp.to(roomId).emit("game-invite", room.pendingStart);
      slNsp.to(roomId).emit("game-state", { gameStarted: false });
      return;
    }
    socket.emit("start-result", { ok: true });
    startSLGame(roomId);
  });

  socket.on("stop-game", ({ roomId }) => {
    const room = slRooms.get(roomId);
    if (!room || !room.gameRunning) return;
    stopSLGame(roomId);
  });

  socket.on("play-again", ({ roomId }) => {
    const room = slRooms.get(roomId);
    if (!room || room.gameRunning) return;
    room.pendingStart = null;
    room.players.forEach((p) => { p.pos = 1; });
    slNsp.to(roomId).emit("updated-players", room.players);
    slNsp.to(roomId).emit("game-ready", {});
  });

  socket.on("roll-dice", ({ roomId }) => {
    const room = slRooms.get(roomId);
    if (!room || !room.gameRunning) return;
    const currentPlayer = room.players[room.currentTurnIndex];
    if (!currentPlayer || currentPlayer.id !== socket.id) return;
    rollSLDice(roomId, socket.id);
  });

  socket.on("shuffle-board", ({ roomId, board, difficulty }) => {
    const room = slRooms.get(roomId);
    if (!room || !room.gameRunning) return;
    if (board && typeof board === "object" && board.snakes && board.ladders) {
      room.board = board;
    }
    if (difficulty && ["easy", "medium", "hard"].includes(difficulty)) {
      room.difficulty = difficulty;
    }
    if (room.botTurnTimeout) { clearTimeout(room.botTurnTimeout); room.botTurnTimeout = null; }
    room.players.forEach((p) => { p.pos = 1; });
    room.currentTurnIndex = 0;
    slNsp.to(roomId).emit("updated-players", room.players);
    slNsp.to(roomId).emit("board-shuffled", { board: room.board, difficulty: room.difficulty });
    scheduleSLBotTurn(roomId);
  });

  socket.on("disconnect", () => {
    if (!joinedRoom) return;
    const room = slRooms.get(joinedRoom);
    if (!room) return;
    const idx = room.players.findIndex((p) => p.id === socket.id);
    if (idx > -1) room.players.splice(idx, 1);
    // Reassign colors after someone leaves
    room.players.forEach((p, i) => { p.color = SL_COLORS[i]; });
    // Fix turn index if needed
    if (room.currentTurnIndex >= room.players.length) {
      room.currentTurnIndex = 0;
    }
    slNsp.to(joinedRoom).emit("updated-players", room.players);
    if (room.players.every((p) => p.id === "sl-bot")) {
      if (room.stopTimeout) clearTimeout(room.stopTimeout);
      if (room.botTurnTimeout) clearTimeout(room.botTurnTimeout);
      slRooms.delete(joinedRoom);
      return;
    }
    if (room.players.length < 2 && room.gameRunning) {
      if (room.stopTimeout) clearTimeout(room.stopTimeout);
      room.stopTimeout = setTimeout(() => {
        const r = slRooms.get(joinedRoom);
        if (r && r.players.length < 2 && r.gameRunning) stopSLGame(joinedRoom);
        if (r) r.stopTimeout = null;
      }, 1500);
    }
    scheduleSLBotTurn(joinedRoom);
  });
});

function startSLGame(roomId) {
  const room = getSLRoom(roomId);
  if (room.botTurnTimeout) clearTimeout(room.botTurnTimeout);
  room.botTurnTimeout = null;
  room.gameRunning = true;
  room.pendingStart = null;
  room.currentTurnIndex = 0;
  room.winner = null;
  room.players.forEach((p) => { p.pos = 1; });
  slNsp.to(roomId).emit("updated-players", room.players);
  slNsp.to(roomId).emit("game-start", {
    difficulty: room.difficulty ?? "medium",
    arena: room.arena ?? "classic",
    board: room.board ?? SL_BOARDS[room.difficulty ?? "medium"],
  });
  scheduleSLBotTurn(roomId);
}

function stopSLGame(roomId) {
  const room = slRooms.get(roomId);
  if (!room) return;
  if (room.botTurnTimeout) clearTimeout(room.botTurnTimeout);
  room.botTurnTimeout = null;
  room.gameRunning = false;
  room.pendingStart = null;
  slNsp.to(roomId).emit("game-stop", {});
}

function endSLGame(roomId, winner) {
  const room = slRooms.get(roomId);
  if (!room) return;
  if (room.botTurnTimeout) clearTimeout(room.botTurnTimeout);
  room.botTurnTimeout = null;
  room.gameRunning = false;
  room.winner = winner;
  slNsp.to(roomId).emit("game-end", { winner, players: room.players });
}

function rollSLDice(roomId, playerId) {
  const room = slRooms.get(roomId);
  if (!room || !room.gameRunning) return;
  const currentPlayer = room.players[room.currentTurnIndex];
  if (!currentPlayer || currentPlayer.id !== playerId) return;

  const roll = Math.floor(Math.random() * 6) + 1;
  const fromPos = currentPlayer.pos;
  let toPos = fromPos + roll;
  let event = "none";
  const board = room.board ?? SL_BOARDS[room.difficulty ?? "medium"];

  if (toPos > 100) {
    toPos = fromPos;
    event = "bounce";
  } else {
    const hit = lookupBoardCell(board, toPos);
    if (hit) { event = hit.type; toPos = hit.dest; }
  }

  currentPlayer.pos = toPos;

  if (toPos === 100) {
    slNsp.to(roomId).emit("dice-rolled", {
      roll, playerId, fromPos, toPos, event,
      players: room.players, nextTurnIndex: room.currentTurnIndex,
    });
    setTimeout(() => endSLGame(roomId, currentPlayer), 800);
    return;
  }

  room.currentTurnIndex = (room.currentTurnIndex + 1) % room.players.length;
  slNsp.to(roomId).emit("dice-rolled", {
    roll, playerId, fromPos, toPos, event,
    players: room.players, nextTurnIndex: room.currentTurnIndex,
  });
  scheduleSLBotTurn(roomId);
}

function scheduleSLBotTurn(roomId) {
  const room = slRooms.get(roomId);
  if (!room || !room.gameRunning) return;
  if (room.botTurnTimeout) clearTimeout(room.botTurnTimeout);
  room.botTurnTimeout = null;

  const currentPlayer = room.players[room.currentTurnIndex];
  if (currentPlayer?.id !== "sl-bot") return;

  room.botTurnTimeout = setTimeout(() => {
    const latestRoom = slRooms.get(roomId);
    if (latestRoom) latestRoom.botTurnTimeout = null;
    rollSLDice(roomId, "sl-bot");
  }, 4000);
}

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
