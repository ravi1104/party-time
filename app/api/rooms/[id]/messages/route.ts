import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { addRoomMessage, getReadableRoomError } from "@/lib/room-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RoomMessagesRouteContext = {
  params: Promise<{ id: string }>;
};

async function readRoomId(context: RoomMessagesRouteContext) {
  const params = await context.params;
  return params.id;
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
