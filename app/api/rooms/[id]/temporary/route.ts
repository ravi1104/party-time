import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { addRoomTemporaryItem, addRoomTemporaryItemReaction, clearRoomTemporaryItems, getReadableRoomError, getRoomAccess, listRoomTemporaryItems, normalizeRoomId } from "@/lib/room-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RoomTemporaryRouteContext = {
  params: Promise<{ id: string }>;
};

async function readRoomId(context: RoomTemporaryRouteContext) {
  const params = await context.params;
  return params.id;
}

export async function POST(request: Request, context: RoomTemporaryRouteContext) {
  const session = await auth();

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const rawId = await readRoomId(context);
    const roomId = normalizeRoomId(rawId);
    const access = await getRoomAccess(roomId, session.user.id ?? "");
    if (access === "none" || access === "pending") {
      return NextResponse.json({ error: "Access denied." }, { status: 403 });
    }
    const room = await addRoomTemporaryItem(roomId, await request.json(), {
      name: session.user.name,
      email: session.user.email,
    });
    return NextResponse.json({ room }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: getReadableRoomError(error) }, { status: 400 });
  }
}

export async function PATCH(request: Request, context: RoomTemporaryRouteContext) {
  const session = await auth();

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const rawId = await readRoomId(context);
    const roomId = normalizeRoomId(rawId);
    const access = await getRoomAccess(roomId, session.user.id ?? "");
    if (access === "none" || access === "pending") {
      return NextResponse.json({ error: "Access denied." }, { status: 403 });
    }
    const room = await addRoomTemporaryItemReaction(roomId, await request.json(), {
      name: session.user.name,
      email: session.user.email,
    });
    return NextResponse.json({ room });
  } catch (error) {
    return NextResponse.json({ error: getReadableRoomError(error) }, { status: 400 });
  }
}

export async function GET(request: Request, context: RoomTemporaryRouteContext) {
  const session = await auth();

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const rawId = await readRoomId(context);
    const roomId = normalizeRoomId(rawId);
    const access = await getRoomAccess(roomId, session.user.id ?? "");
    if (access === "none" || access === "pending") {
      return NextResponse.json({ error: "Access denied." }, { status: 403 });
    }
    const since = new URL(request.url).searchParams.get("since");
    const data = await listRoomTemporaryItems(roomId, since, {
      name: session.user.name,
      email: session.user.email,
    });
    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json({ error: getReadableRoomError(error) }, { status: 400 });
  }
}

export async function DELETE(_request: Request, context: RoomTemporaryRouteContext) {
  const session = await auth();

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const rawId = await readRoomId(context);
    const roomId = normalizeRoomId(rawId);
    const access = await getRoomAccess(roomId, session.user.id ?? "");
    if (access === "none" || access === "pending") {
      return NextResponse.json({ error: "Access denied." }, { status: 403 });
    }
    const room = await clearRoomTemporaryItems(roomId);
    return NextResponse.json({ room });
  } catch (error) {
    return NextResponse.json({ error: getReadableRoomError(error) }, { status: 400 });
  }
}
