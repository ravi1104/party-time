import { createServer } from "node:http";
import next from "next";
import { Server } from "socket.io";

const dev = process.argv.includes("--dev");
process.env.NODE_ENV ||= dev ? "development" : "production";

const hostname = process.env.HOSTNAME ?? "0.0.0.0";
const port = Number.parseInt(process.env.PORT ?? "3000", 10);
const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();
const maxEphemeralMediaBytes = 5 * 1024 * 1024;
const maxEphemeralMediaDataUrlLength = Math.ceil(maxEphemeralMediaBytes * 1.5);

function normalizeRoomId(roomId) {
  return String(roomId ?? "private")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "private";
}

function hasSessionCookie(cookieHeader = "") {
  return /(?:^|;\s*)(?:__Secure-)?(?:authjs|next-auth)\.session-token(?:\.\d+)?=/.test(cookieHeader);
}

app.prepare().then(() => {
  const httpServer = createServer((request, response) => {
    handle(request, response);
  });

  const io = new Server(httpServer, {
    path: "/api/socket",
    maxHttpBufferSize: maxEphemeralMediaDataUrlLength,
    cors: {
      origin: true,
      credentials: true,
    },
  });

  io.use((socket, nextSocket) => {
    if (hasSessionCookie(socket.handshake.headers.cookie)) {
      nextSocket();
      return;
    }

    nextSocket(new Error("Unauthorized"));
  });

  async function getPresence(roomId) {
    const sockets = await io.in(`room:${roomId}`).fetchSockets();
    const users = sockets.map((roomSocket) => ({
      id: roomSocket.id,
      name: String(roomSocket.data.userName ?? "Guest").slice(0, 80),
    }));

    return { sockets, users };
  }

  async function emitPresence(roomId) {
    const { sockets, users } = await getPresence(roomId);

    io.in(`room:${roomId}`).emit("presence:count", { roomId, count: sockets.length, users });
  }

  io.on("connection", (socket) => {
    let activeRoomId = "";
    socket.data.mediaIds = new Set();

    function emitMediaRemoval(roomId) {
      const mediaIds = Array.from(socket.data.mediaIds ?? []);

      if (!roomId || !mediaIds.length) {
        return;
      }

      socket.to(`room:${roomId}`).emit("room:media:remove", { mediaIds });
      socket.data.mediaIds.clear();
    }

    socket.on("room:join", async (payload = {}) => {
      const roomId = normalizeRoomId(payload.roomId);

      if (activeRoomId && activeRoomId !== roomId) {
        emitMediaRemoval(activeRoomId);
        socket.leave(`room:${activeRoomId}`);
        await emitPresence(activeRoomId);
      }

      activeRoomId = roomId;
      socket.data.userName = String(payload.userName ?? "Guest").slice(0, 80);
      socket.join(`room:${roomId}`);
      socket.to(`room:${roomId}`).emit("presence:joined", {
        roomId,
        userName: socket.data.userName,
      });
      await emitPresence(roomId);
    });

    socket.on("room:update", (payload = {}) => {
      const roomId = normalizeRoomId(payload.roomId ?? activeRoomId);

      if (!roomId || !payload.room) {
        return;
      }

      socket.to(`room:${roomId}`).emit("room:state", {
        room: payload.room,
        sourceId: payload.sourceId ?? socket.id,
        action: payload.action ?? "update",
      });
    });

    socket.on("room:message", (payload = {}) => {
      const roomId = normalizeRoomId(payload.roomId ?? activeRoomId);

      if (!roomId || !payload.room) {
        return;
      }

      socket.to(`room:${roomId}`).emit("room:message", {
        room: payload.room,
        sourceId: payload.sourceId ?? socket.id,
        action: payload.action ?? "message",
      });
    });

    socket.on("room:emoji", (payload = {}) => {
      const roomId = normalizeRoomId(payload.roomId ?? activeRoomId);
      const emoji = String(payload.emoji ?? "").slice(0, 16);

      if (!roomId || !emoji) {
        return;
      }

      socket.to(`room:${roomId}`).emit("room:emoji", {
        emoji,
        sourceId: payload.sourceId ?? socket.id,
      });
    });

    socket.on("room:media", (payload = {}) => {
      const roomId = normalizeRoomId(payload.roomId ?? activeRoomId);
      const media = payload.media ?? {};
      const id = String(media.id ?? "").slice(0, 128);
      const fileName = String(media.fileName ?? "attachment").slice(0, 180);
      const mimeType = String(media.mimeType ?? "application/octet-stream").slice(0, 120);
      const size = Number(media.size ?? 0);
      const dataUrl = String(media.dataUrl ?? "");
      const createdAt = String(media.createdAt ?? "");
      const authorName = String(media.authorName ?? socket.data.userName ?? "Guest").slice(0, 80);
      const authorEmail = media.authorEmail ? String(media.authorEmail).slice(0, 180) : null;

      if (
        !roomId ||
        !id ||
        !Number.isFinite(size) ||
        size <= 0 ||
        size > maxEphemeralMediaBytes ||
        !dataUrl.startsWith("data:") ||
        dataUrl.length > maxEphemeralMediaDataUrlLength ||
        Number.isNaN(Date.parse(createdAt))
      ) {
        socket.emit("room:media:error", {
          id,
          message: "Media must be 5 MB or smaller.",
        });
        return;
      }

      socket.data.mediaIds.add(id);
      socket.to(`room:${roomId}`).emit("room:media", {
        media: {
          id,
          authorName,
          authorEmail,
          fileName,
          mimeType,
          size,
          dataUrl,
          createdAt,
        },
        sourceId: payload.sourceId ?? socket.id,
      });
    });

    socket.on("room:reaction", (payload = {}) => {
      const roomId = normalizeRoomId(payload.roomId ?? activeRoomId);
      const emoji = String(payload.emoji ?? "").slice(0, 16);
      const messageId = String(payload.messageId ?? "").slice(0, 128);

      if (!roomId || !emoji || !messageId) {
        return;
      }

      socket.to(`room:${roomId}`).emit("room:reaction", {
        emoji,
        messageId,
        sourceId: payload.sourceId ?? socket.id,
      });
    });

    socket.on("disconnect", async () => {
      if (activeRoomId) {
        emitMediaRemoval(activeRoomId);
        const { sockets } = await getPresence(activeRoomId);
        io.in(`room:${activeRoomId}`).emit("presence:left", {
          roomId: activeRoomId,
          userName: socket.data.userName,
          count: sockets.length,
        });
        await emitPresence(activeRoomId);
      }
    });
  });

  httpServer.listen(port, hostname, () => {
    console.log(`party-time ready on http://${hostname}:${port}`);
  });
});
