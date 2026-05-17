import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { addRoomMessage, addRoomMessageReaction, clearRoomMessages, getReadableRoomError, listRoomMessages } from "@/lib/room-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RoomMessagesRouteContext = {
  params: Promise<{ id: string }>;
};

async function readRoomId(context: RoomMessagesRouteContext) {
  const params = await context.params;
  return params.id;
}

export async function GET(request: Request, context: RoomMessagesRouteContext) {
  const session = await auth();

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const url = new URL(request.url);
    const before = url.searchParams.get("before");
    const limit = Number(url.searchParams.get("limit") ?? 40);
    const data = await listRoomMessages(await readRoomId(context), { before, limit });

    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json({ error: getReadableRoomError(error) }, { status: 400 });
  }
}

export async function POST(request: Request, context: RoomMessagesRouteContext) {
  const session = await auth();

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const room = await addRoomMessage(await readRoomId(context), body, {
      name: session.user.name,
      email: session.user.email,
    });

    return NextResponse.json({ room }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: getReadableRoomError(error) }, { status: 400 });
  }
}

export async function PATCH(request: Request, context: RoomMessagesRouteContext) {
  const session = await auth();

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const room = await addRoomMessageReaction(await readRoomId(context), body, {
      name: session.user.name,
      email: session.user.email,
    });

    return NextResponse.json({ room });
  } catch (error) {
    return NextResponse.json({ error: getReadableRoomError(error) }, { status: 400 });
  }
}

export async function DELETE(_request: Request, context: RoomMessagesRouteContext) {
  const session = await auth();

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const room = await clearRoomMessages(await readRoomId(context), {
      name: session.user.name,
      email: session.user.email,
    });

    return NextResponse.json({ room });
  } catch (error) {
    return NextResponse.json({ error: getReadableRoomError(error) }, { status: 400 });
  }
}
