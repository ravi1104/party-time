import { auth } from "@/auth";
import { getRoomAccess, getOnlineUsers, normalizeRoomId, pingRoomPresence, subscribeToRoomStream } from "@/lib/room-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type StreamRouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(request: Request, context: StreamRouteContext) {
  const session = await auth();
  if (!session?.user) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { id } = await context.params;
  const actor = { name: session.user.name, email: session.user.email, id: session.user.id };
  const roomId = normalizeRoomId(id);

  const access = await getRoomAccess(roomId, session.user.id ?? "");
  if (access === "none" || access === "pending") {
    return new Response("Access denied.", { status: 403 });
  }

  const tag = `[stream] room=${roomId} user=${actor.name ?? actor.id}`;
  console.log(`${tag} connected`);

  const encoder = new TextEncoder();
  const abortController = new AbortController();

  const stream = new ReadableStream({
    async start(controller) {
      function send(data: object) {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
        } catch { /* ignore writes to closed stream */ }
      }

      request.signal.addEventListener(
        "abort",
        () => {
          abortController.abort();
          try { controller.close(); } catch { /* already closed */ }
          console.log(`${tag} disconnected`);
        },
        { once: true }
      );

      let heartbeatTimer: ReturnType<typeof setInterval> | null = null;

      try {
        const initial = await subscribeToRoomStream(
          roomId,
          actor,
          (event) => send(event),
          abortController.signal
        );

        send({ type: "init", room: initial, onlineUsers: getOnlineUsers(roomId) });

        heartbeatTimer = setInterval(() => {
          pingRoomPresence(roomId, actor);
          send({ type: "heartbeat", onlineUsers: getOnlineUsers(roomId) });
        }, 10_000);

        abortController.signal.addEventListener(
          "abort",
          () => { if (heartbeatTimer) clearInterval(heartbeatTimer); },
          { once: true }
        );
      } catch {
        send({ type: "error", message: "Failed to initialize room stream." });
        try { controller.close(); } catch { /* already closed */ }
        console.log(`${tag} error — stream closed`);
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
