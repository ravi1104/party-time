import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getReadableRoomError, getRoomAccess, getRoomDetails, normalizeRoomId, updateRoomDetails } from "@/lib/room-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RoomRouteContext = {
  params: Promise<{ id: string }>;
};

async function readRoomId(context: RoomRouteContext) {
  const params = await context.params;
  return params.id;
}

async function requireActor() {
  const session = await auth();

  if (!session?.user) {
    return null;
  }

  return {
    name: session.user.name,
    email: session.user.email,
    id: session.user.id ?? null,
  };
}

async function checkRoomAccess(roomId: string, actorId: string | null | undefined) {
  if (!actorId) return "none" as const;
  const access = await getRoomAccess(roomId, actorId);
  return access;
}

export async function GET(_request: Request, context: RoomRouteContext) {
  const actor = await requireActor();

  if (!actor) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const id = normalizeRoomId(await readRoomId(context));
    const access = await checkRoomAccess(id, actor.id);
    if (access === "none" || access === "pending") {
      return NextResponse.json({ error: "Access denied. Request to join this room first." }, { status: 403 });
    }
    const room = await getRoomDetails(id);
    return NextResponse.json({ room });
  } catch (error) {
    return NextResponse.json({ error: getReadableRoomError(error) }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: RoomRouteContext) {
  const actor = await requireActor();

  if (!actor) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const id = normalizeRoomId(await readRoomId(context));
    const access = await checkRoomAccess(id, actor.id);
    if (access === "none" || access === "pending") {
      return NextResponse.json({ error: "Access denied. Request to join this room first." }, { status: 403 });
    }
    const body = (await request.json()) as Record<string, unknown>;
    const action = typeof body.action === "string" ? body.action : undefined;
    const patch = body.patch && typeof body.patch === "object" ? body.patch : body;
    const roomPatch = { ...(patch as Record<string, unknown>) };
    delete roomPatch.action;
    const room = await updateRoomDetails(id, roomPatch, actor, action);
    return NextResponse.json({ room });
  } catch (error) {
    return NextResponse.json({ error: getReadableRoomError(error) }, { status: 400 });
  }
}
