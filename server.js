const { createServer } = require("http");
const { parse } = require("url");
const next = require("next");
const { Server } = require("socket.io");
const compression = require("compression");

const dev = process.env.NODE_ENV !== "production";
const port = parseInt(process.env.PORT ?? "3000", 10);

const app = next({ dev });
const handle = app.getRequestHandler();

const gameRooms = new Map();

const slRooms = new Map();

const DIFFICULTY_SL_BOARDS = {
  easy: {
    ladders: { 3:20, 6:14, 11:28, 15:34, 17:74, 22:37, 38:59, 49:67, 57:76, 61:78, 73:86, 81:98, 88:91 },
    snakes:  { 8:4, 18:1, 26:10, 54:36, 60:23, 75:28, 90:48 },
  },
  medium: {
    ladders: { 3:20, 6:14, 11:28, 15:34, 17:74, 22:37, 38:59, 49:67, 57:76, 61:78, 73:86, 81:98, 88:91 },
    snakes:  { 8:4, 18:1, 26:10, 51:6, 54:36, 56:1, 60:23, 75:28, 83:45, 85:59, 90:48, 92:25, 97:87, 99:63 },
  },
  hard: {
    ladders: { 3:20, 17:74, 22:37, 38:59, 81:98 },
    snakes:  { 8:4, 18:1, 26:10, 51:6, 54:36, 56:1, 60:23, 75:28, 83:45, 85:59, 90:48, 92:25, 97:87, 99:63 },
  },
};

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
      board: null,
      difficulty: "medium",
      hasBot: false,
      botTurnTimer: null,
      arena: "classic",
    });
  }
  return slRooms.get(roomId);
}

function getCurrentDrawer(room) {
  return room.players.find((p) => p.id === room.currentDrawerId) ?? room.players[room.drawerIndex] ?? null;
}

function getRoom(roomId) {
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
      turnDuration: 45,   // seconds — overridden by request-start settings
      totalRounds: 10,
      currentDrawerId: null,
      pendingStart: null,
      turnId: 0,
    });
  }
  return gameRooms.get(roomId);
}

const compress = compression();

app.prepare().then(() => {
  const httpServer = createServer((req, res) => {
    if (req.url?.startsWith("/socket.io")) return;
    const parsedUrl = parse(req.url, true);
    compress(req, res, () => { handle(req, res, parsedUrl).catch(console.error); });
  });

  const io = new Server(httpServer, {
    cors: { origin: "*" },
    pingTimeout: 20000,
    pingInterval: 10000,
    transports: ["websocket", "polling"],
    upgradeTimeout: 10000,
    maxHttpBufferSize: 2e6,
    perMessageDeflate: { threshold: 1024 },
  });

  const gameNsp = io.of("/game");

  gameNsp.on("connection", (socket) => {
    let joinedRoom = null;

    socket.on("watch-room", ({ roomId }) => {
      joinedRoom = roomId;
      socket.join(roomId);
      const room = getRoom(roomId);
      socket.emit("updated-players", room.players);
      socket.emit("game-state", { gameStarted: room.gameRunning });
      if (room.pendingStart && !room.players.some((p) => p.id === socket.id)) {
        socket.emit("game-invite", room.pendingStart);
      }
    });

    socket.on("join-room", ({ roomId, username, avatar }) => {
      joinedRoom = roomId;
      socket.join(roomId);
      const room = getRoom(roomId);

      if (room.stopTimeout) { clearTimeout(room.stopTimeout); room.stopTimeout = null; }

      if (!room.players.some((p) => p.id === socket.id)) {
        room.players.push({ id: socket.id, name: username, points: 0, avatar: avatar ?? "" });
      }

      gameNsp.to(roomId).emit("updated-players", room.players);

      if (room.gameRunning) {
        socket.emit("game-already-started", {});
        socket.emit("round-info", { current: room.roundsCompleted + 1, total: room.totalRounds });

        // If this reconnecting player is the current drawer, update currentDrawerId
        // and re-send the appropriate turn event so their word picker / drawing state
        // is restored (their old socket.id was stale after reconnect).
        const currentDrawer = getCurrentDrawer(room);
        const thisPlayer = room.players.find((p) => p.id === socket.id);
        if (currentDrawer && thisPlayer && currentDrawer.name === thisPlayer.name) {
          room.currentDrawerId = socket.id;
          if (room.word === null) {
            socket.emit("start-turn", thisPlayer);
          } else {
            socket.emit("start-draw", thisPlayer);
          }
        }
      } else if (room.players.length >= 2) {
        // Auto-start only if nobody has customised settings yet
        // (waits for explicit request-start so settings UI can be shown)
        socket.emit("game-state", { gameStarted: false });
        gameNsp.to(roomId).emit("updated-players", room.players);
      } else {
        socket.emit("game-state", { gameStarted: false });
      }

      if (room.pendingStart && room.players.length >= 2 && !room.gameRunning) {
        startGame(roomId);
      }
    });

    // Called when a player clicks "Start Game" — carries chosen settings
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

    // Manual stop — shows results
    socket.on("stop-game", ({ roomId }) => {
      const room = gameRooms.get(roomId);
      if (!room || !room.gameRunning) return;
      endGame(roomId);
    });

    // Reset and play again with (optionally) new settings
    socket.on("play-again", ({ roomId, duration, rounds }) => {
      const room = gameRooms.get(roomId);
      if (!room || room.gameRunning) return;
      room.pendingStart = null;
      if (typeof duration === "number") room.turnDuration = Math.max(20, Math.min(120, duration));
      if (typeof rounds === "number") room.totalRounds = Math.max(1, Math.min(50, rounds));
      room.players.forEach((p) => { p.points = 0; });
      gameNsp.to(roomId).emit("updated-players", room.players);
      // Don't auto-start — let the settings UI show again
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
      const room = getRoom(roomId);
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
      const room = getRoom(roomId);
      if (!room) return;
      if (getCurrentDrawer(room)?.id !== socket.id) return;
      room.word = word;
      gameNsp.to(roomId).emit("word-len", word.length);
      startDraw(roomId);
    });

    socket.on("celebrate", ({ roomId, emoji }) => {
      if (typeof emoji !== "string" || emoji.length > 8) return;
      gameNsp.to(roomId).emit("celebrate", { emoji });
    });

    socket.on("skip-turn", ({ roomId }) => {
      const room = gameRooms.get(roomId);
      if (!room || !room.gameRunning || room.players.length === 0) return;
      // Allow skip only during word-selection phase (word not yet chosen).
      // No socket-id check — stale IDs after reconnects would silently block skips.
      // The skip button is only rendered for the drawer client-side anyway.
      if (room.word !== null) return;
      if (!room.players.some((p) => p.id === socket.id)) return;
      endTurn(roomId);
    });

    socket.on("disconnect", () => {
      if (!joinedRoom) return;
      const room = gameRooms.get(joinedRoom);
      if (!room) return;

      const wasDrawer = room.gameRunning && room.currentDrawerId === socket.id;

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
      } else if (wasDrawer) {
        // Drawer left — clear the turn timer, notify clients, then start the next turn.
        // drawerIndex still points to the removed slot; after splice the player at that
        // index is already the next player, so startTurn uses it directly.
        if (room.turnTimeout) { clearTimeout(room.turnTimeout); room.turnTimeout = null; }
        room.playerGuessedRightWord = [];
        room.currentDrawerId = null;
        room.turnId = (room.turnId ?? 0) + 1; // invalidate any queued timer callback
        gameNsp.to(joinedRoom).emit("end-turn", { id: socket.id, name: "?", points: 0 });
        startTurn(joinedRoom);
      }
    });
  });

  function startGame(roomId) {
    const room = getRoom(roomId);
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
    const room = getRoom(roomId);
    if (!room || room.players.length === 0) return;
    if (room.drawerIndex >= room.players.length) room.drawerIndex = 0;
    room.word = null;
    room.playerGuessedRightWord = [];
    room.turnId = (room.turnId ?? 0) + 1;
    room.currentDrawerId = room.players[room.drawerIndex]?.id ?? null;
    gameNsp.to(roomId).emit("start-turn", room.players[room.drawerIndex]);
  }

  function startDraw(roomId) {
    const room = getRoom(roomId);
    if (!room || room.players.length === 0) return;
    const drawer = getCurrentDrawer(room);
    if (!drawer) return;
    gameNsp.to(roomId).emit("start-draw", drawer);
    if (room.turnTimeout) clearTimeout(room.turnTimeout);
    const turnId = room.turnId;
    room.turnTimeout = setTimeout(() => {
      const r = gameRooms.get(roomId);
      if (r && r.turnId === turnId) endTurn(roomId);
    }, room.turnDuration * 1000);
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

  // ── Snake-Ladder namespace ──────────────────────────────────────────────────
  const slNsp = io.of("/snakeladder");

  slNsp.on("connection", (socket) => {
    let joinedRoom = null;

    socket.on("watch-room", ({ roomId }) => {
      joinedRoom = roomId;
      socket.join(roomId);
      const room = getSLRoom(roomId);
      socket.emit("updated-players", room.players);
      if (room.gameRunning) {
        socket.emit("game-already-started", { currentTurnIndex: room.currentTurnIndex, difficulty: room.difficulty, arena: room.arena, board: room.board ?? DIFFICULTY_SL_BOARDS[room.difficulty ?? "medium"] });
      } else {
        socket.emit("game-state", { gameStarted: false });
      }
      if (room.pendingStart && !room.players.some((p) => p.id === socket.id)) {
        socket.emit("game-invite", room.pendingStart);
      }
    });

    socket.on("join-room", ({ roomId, username, avatar, userId }) => {
      joinedRoom = roomId;
      socket.join(roomId);
      const room = getSLRoom(roomId);
      if (room.stopTimeout) { clearTimeout(room.stopTimeout); room.stopTimeout = null; }
      // Match an existing player by userId or name so a reconnect reclaims their slot
      const existingIdx = room.players.findIndex((p) =>
        p.id !== "sl-bot" && (
          (userId && p.userId && p.userId === userId) ||
          p.name === username
        )
      );
      if (existingIdx !== -1) {
        room.players[existingIdx].id = socket.id;
        if (avatar) room.players[existingIdx].avatar = avatar;
      } else if (!room.players.some((p) => p.id === socket.id) && room.players.length < 4) {
        const color = SL_COLORS[room.players.length];
        room.players.push({ id: socket.id, name: username, avatar: avatar ?? "", pos: 1, color, userId: userId || undefined });
      }
      slNsp.to(roomId).emit("updated-players", room.players);
      if (room.gameRunning) {
        socket.emit("game-already-started", { currentTurnIndex: room.currentTurnIndex, arena: room.arena, difficulty: room.difficulty, board: room.board ?? DIFFICULTY_SL_BOARDS[room.difficulty ?? "medium"] });
      } else {
        socket.emit("game-state", { gameStarted: false });
      }
      if (room.pendingStart && room.players.length >= 2 && !room.gameRunning) {
        startSLGame(roomId);
      }
    });

    socket.on("request-start", ({ roomId, difficulty, withBot, arena = "classic", board = null }) => {
      const room = slRooms.get(roomId);
      if (!room) {
        socket.emit("start-result", { ok: false, error: "Game room was not found. Reopen Snake & Ladder and try again." });
        return;
      }
      if (room.gameRunning) {
        socket.emit("start-result", { ok: false, error: "A Snake & Ladder game is already running." });
        return;
      }
      room.difficulty = ["easy", "medium", "hard"].includes(difficulty) ? difficulty : "medium";
      room.arena = ["classic", "ice", "forest", "space", "ocean"].includes(arena) ? arena : "classic";
      room.board = (board && typeof board === "object" && board.snakes && board.ladders)
        ? board : DIFFICULTY_SL_BOARDS[room.difficulty];
      const botIndex = room.players.findIndex((p) => p.id === "sl-bot");
      if (withBot && botIndex === -1 && room.players.length < 4) {
        room.players.push({ id: "sl-bot", name: "Bot", avatar: "", pos: 1, color: SL_COLORS[room.players.length] });
        room.hasBot = true;
        slNsp.to(roomId).emit("updated-players", room.players);
      } else if (!withBot && botIndex !== -1) {
        room.players.splice(botIndex, 1);
        room.hasBot = false;
        room.players.forEach((p, i) => { p.color = SL_COLORS[i]; });
        slNsp.to(roomId).emit("updated-players", room.players);
      }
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
      if (room.botTurnTimer) { clearTimeout(room.botTurnTimer); room.botTurnTimer = null; }
      // Remove bot so pre-game screen lets player re-choose
      const botIdx = room.players.findIndex((p) => p.id === "sl-bot");
      if (botIdx > -1) room.players.splice(botIdx, 1);
      room.hasBot = false;
      room.players.forEach((p, i) => { p.pos = 1; p.color = SL_COLORS[i]; });
      slNsp.to(roomId).emit("updated-players", room.players);
      slNsp.to(roomId).emit("game-ready", {});
    });

    socket.on("roll-dice", ({ roomId }) => {
      const room = slRooms.get(roomId);
      if (!room || !room.gameRunning) return;
      const currentPlayer = room.players[room.currentTurnIndex];
      if (!currentPlayer || currentPlayer.id !== socket.id) return;

      const roll = Math.floor(Math.random() * 6) + 1;
      const fromPos = currentPlayer.pos;
      let toPos = fromPos + roll;
      let event = "none";

      if (toPos > 100) {
        toPos = fromPos;
        event = "bounce";
      } else {
        const hit = lookupBoardCell(room.board ?? DIFFICULTY_SL_BOARDS[room.difficulty ?? "medium"], toPos);
        if (hit) { event = hit.type; toPos = hit.dest; }
      }

      currentPlayer.pos = toPos;

      if (toPos === 100) {
        slNsp.to(roomId).emit("dice-rolled", {
          roll, playerId: socket.id, fromPos, toPos, event,
          players: room.players, nextTurnIndex: room.currentTurnIndex,
        });
        setTimeout(() => endSLGame(roomId, currentPlayer), 800);
        return;
      }

      room.currentTurnIndex = (room.currentTurnIndex + 1) % room.players.length;
      slNsp.to(roomId).emit("dice-rolled", {
        roll, playerId: socket.id, fromPos, toPos, event,
        players: room.players, nextTurnIndex: room.currentTurnIndex,
      });

      // Auto-roll for bot after a delay
      if (room.hasBot && room.players[room.currentTurnIndex]?.id === "sl-bot") {
        if (room.botTurnTimer) clearTimeout(room.botTurnTimer);
        room.botTurnTimer = setTimeout(() => executeBotRoll(roomId), 2000);
      }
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
      if (room.botTurnTimer) { clearTimeout(room.botTurnTimer); room.botTurnTimer = null; }
      room.players.forEach((p) => { p.pos = 1; });
      room.currentTurnIndex = 0;
      slNsp.to(roomId).emit("updated-players", room.players);
      slNsp.to(roomId).emit("board-shuffled", { board: room.board, difficulty: room.difficulty });
      if (room.hasBot && room.players[0]?.id === "sl-bot") {
        room.botTurnTimer = setTimeout(() => executeBotRoll(roomId), 2000);
      }
    });

    socket.on("disconnect", () => {
      if (!joinedRoom) return;
      const room = slRooms.get(joinedRoom);
      if (!room) return;
      if (room.botTurnTimer) { clearTimeout(room.botTurnTimer); room.botTurnTimer = null; }
      const disconnectedSocketId = socket.id;
      const idx = room.players.findIndex((p) => p.id === disconnectedSocketId);

      function removeDisconnectedPlayer() {
        const r = slRooms.get(joinedRoom);
        if (!r) return;
        // Only remove if socket ID wasn't reclaimed by a reconnect
        const i = r.players.findIndex((p) => p.id === disconnectedSocketId);
        if (i === -1) return;
        r.players.splice(i, 1);
        if (r.hasBot && !r.players.some((p) => p.id !== "sl-bot")) {
          const bi = r.players.findIndex((p) => p.id === "sl-bot");
          if (bi > -1) r.players.splice(bi, 1);
          r.hasBot = false;
        }
        r.players.forEach((p, ci) => { p.color = SL_COLORS[ci]; });
        if (r.currentTurnIndex >= r.players.length) r.currentTurnIndex = 0;
        slNsp.to(joinedRoom).emit("updated-players", r.players);
        if (r.players.length === 0) {
          if (r.stopTimeout) clearTimeout(r.stopTimeout);
          slRooms.delete(joinedRoom);
          return;
        }
        if (r.players.length < 2 && r.gameRunning) {
          if (r.stopTimeout) clearTimeout(r.stopTimeout);
          r.stopTimeout = setTimeout(() => {
            const rr = slRooms.get(joinedRoom);
            if (rr && rr.players.length < 2 && rr.gameRunning) stopSLGame(joinedRoom);
            if (rr) rr.stopTimeout = null;
          }, 1500);
        }
      }

      // During a running game give the player a 4 s grace window to reconnect.
      // The reconnect handler (join-room) replaces their socket ID in-place,
      // so removeDisconnectedPlayer will be a no-op when it fires.
      if (idx !== -1 && room.gameRunning) {
        setTimeout(removeDisconnectedPlayer, 4000);
        return;
      }

      if (idx > -1) room.players.splice(idx, 1);
      // Also remove bot if no humans left
      if (room.hasBot && !room.players.some((p) => p.id !== "sl-bot")) {
        const bi = room.players.findIndex((p) => p.id === "sl-bot");
        if (bi > -1) room.players.splice(bi, 1);
        room.hasBot = false;
      }
      room.players.forEach((p, i) => { p.color = SL_COLORS[i]; });
      if (room.currentTurnIndex >= room.players.length) room.currentTurnIndex = 0;
      slNsp.to(joinedRoom).emit("updated-players", room.players);
      if (room.players.length === 0) {
        if (room.stopTimeout) clearTimeout(room.stopTimeout);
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
    });
  });

  function executeBotRoll(roomId) {
    const room = slRooms.get(roomId);
    if (!room || !room.gameRunning) return;
    const currentPlayer = room.players[room.currentTurnIndex];
    if (!currentPlayer || currentPlayer.id !== "sl-bot") return;
    room.botTurnTimer = null;

    const roll = Math.floor(Math.random() * 6) + 1;
    const fromPos = currentPlayer.pos;
    let toPos = fromPos + roll;
    let event = "none";

    if (toPos > 100) {
      toPos = fromPos;
      event = "bounce";
    } else {
      const hit = lookupBoardCell(room.board ?? DIFFICULTY_SL_BOARDS[room.difficulty ?? "medium"], toPos);
      if (hit) { event = hit.type; toPos = hit.dest; }
    }

    currentPlayer.pos = toPos;

    if (toPos === 100) {
      slNsp.to(roomId).emit("dice-rolled", {
        roll, playerId: "sl-bot", fromPos, toPos, event,
        players: room.players, nextTurnIndex: room.currentTurnIndex,
      });
      setTimeout(() => endSLGame(roomId, currentPlayer), 800);
      return;
    }

    room.currentTurnIndex = (room.currentTurnIndex + 1) % room.players.length;
    slNsp.to(roomId).emit("dice-rolled", {
      roll, playerId: "sl-bot", fromPos, toPos, event,
      players: room.players, nextTurnIndex: room.currentTurnIndex,
    });
  }

  function startSLGame(roomId) {
    const room = getSLRoom(roomId);
    room.gameRunning = true;
    room.pendingStart = null;
    room.currentTurnIndex = 0;
    room.winner = null;
    room.players.forEach((p) => { p.pos = 1; });
    slNsp.to(roomId).emit("updated-players", room.players);
    slNsp.to(roomId).emit("game-start", {
      arena: room.arena ?? "classic",
      difficulty: room.difficulty ?? "medium",
      board: room.board ?? DIFFICULTY_SL_BOARDS[room.difficulty ?? "medium"],
    });
    // If bot goes first, schedule its roll
    if (room.hasBot && room.players[0]?.id === "sl-bot") {
      if (room.botTurnTimer) clearTimeout(room.botTurnTimer);
      room.botTurnTimer = setTimeout(() => executeBotRoll(roomId), 2000);
    }
  }

  function stopSLGame(roomId) {
    const room = slRooms.get(roomId);
    if (!room) return;
    if (room.botTurnTimer) { clearTimeout(room.botTurnTimer); room.botTurnTimer = null; }
    room.gameRunning = false;
    room.pendingStart = null;
    slNsp.to(roomId).emit("game-stop", {});
  }

  function endSLGame(roomId, winner) {
    const room = slRooms.get(roomId);
    if (!room) return;
    if (room.botTurnTimer) { clearTimeout(room.botTurnTimer); room.botTurnTimer = null; }
    room.gameRunning = false;
    room.winner = winner;
    slNsp.to(roomId).emit("game-end", { winner, players: room.players });
  }

  const tryListen = (listenPort) => {
    httpServer
      .once("error", (err) => {
        if (err.code === "EADDRINUSE") {
          console.warn(`Port ${listenPort} is in use, trying ${listenPort + 1}...`);
          tryListen(listenPort + 1);
          return;
        }
        console.error(err);
        process.exit(1);
      })
      .listen(listenPort, () => {
        console.log(`> Ready on http://localhost:${listenPort}`);
      });
  };

  tryListen(port);
});
