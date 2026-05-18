import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getReadableRoomError, getRoomDetails, updateRoomDetails } from "@/lib/room-store";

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
  };
}

export async function GET(_request: Request, context: RoomRouteContext) {
  const actor = await requireActor();

  if (!actor) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const room = await getRoomDetails(await readRoomId(context));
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
    const body = (await request.json()) as Record<string, unknown>;
    const action = typeof body.action === "string" ? body.action : undefined;
    const patch = body.patch && typeof body.patch === "object" ? body.patch : body;
    const roomPatch = { ...(patch as Record<string, unknown>) };
    delete roomPatch.action;
    const room = await updateRoomDetails(await readRoomId(context), roomPatch, actor, action);
    return NextResponse.json({ room });
  } catch (error) {
    return NextResponse.json({ error: getReadableRoomError(error) }, { status: 400 });
  }
}
