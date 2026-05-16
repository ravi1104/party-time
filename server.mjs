import { createServer } from "node:http";
import next from "next";
import { Server } from "socket.io";

const dev = process.argv.includes("--dev");
process.env.NODE_ENV ||= dev ? "development" : "production";

const hostname = process.env.HOSTNAME ?? "0.0.0.0";
const port = Number.parseInt(process.env.PORT ?? "3000", 10);
const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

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

  async function emitPresence(roomId) {
    const sockets = await io.in(`room:${roomId}`).fetchSockets();
    io.in(`room:${roomId}`).emit("presence:count", { roomId, count: sockets.length });
  }

  io.on("connection", (socket) => {
    let activeRoomId = "";

    socket.on("room:join", async (payload = {}) => {
      const roomId = normalizeRoomId(payload.roomId);

      if (activeRoomId && activeRoomId !== roomId) {
        socket.leave(`room:${activeRoomId}`);
        await emitPresence(activeRoomId);
      }

      activeRoomId = roomId;
      socket.join(`room:${roomId}`);
      socket.to(`room:${roomId}`).emit("presence:joined", {
        roomId,
        userName: String(payload.userName ?? "Someone").slice(0, 80),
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
      });
    });

    socket.on("disconnect", async () => {
      if (activeRoomId) {
        await emitPresence(activeRoomId);
      }
    });
  });

  httpServer.listen(port, hostname, () => {
    console.log(`party-time ready on http://${hostname}:${port}`);
  });
});
