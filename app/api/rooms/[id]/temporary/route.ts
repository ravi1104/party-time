import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { addRoomTemporaryItem, clearRoomTemporaryItems, getReadableRoomError } from "@/lib/room-store";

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
    const room = await addRoomTemporaryItem(await readRoomId(context), await request.json(), {
      name: session.user.name,
      email: session.user.email,
    });
    return NextResponse.json({ room }, { status: 201 });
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
    const room = await clearRoomTemporaryItems(await readRoomId(context));
    return NextResponse.json({ room });
  } catch (error) {
    return NextResponse.json({ error: getReadableRoomError(error) }, { status: 400 });
  }
}
