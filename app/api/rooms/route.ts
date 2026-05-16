import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { createRoom, getReadableRoomError, listRooms } from "@/lib/room-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

export async function GET() {
  const actor = await requireActor();

  if (!actor) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const rooms = await listRooms();
    return NextResponse.json({ rooms });
  } catch (error) {
    return NextResponse.json({ error: getReadableRoomError(error) }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const actor = await requireActor();

  if (!actor) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const room = await createRoom(body, actor);
    return NextResponse.json({ room }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: getReadableRoomError(error) }, { status: 400 });
  }
}
