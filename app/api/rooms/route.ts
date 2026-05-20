import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { countOwnedRooms, createRoom, getReadableRoomError, listRooms } from "@/lib/room-store";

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
    id: session.user.id ?? null,
  };
}

export async function GET() {
  const actor = await requireActor();

  if (!actor) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const rooms = await listRooms(actor.id ?? undefined);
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
    // Count owned rooms and enforce 3-room free limit
    if (actor.id) {
      const owned = await countOwnedRooms(actor.id);
      if (owned >= 3) {
        return NextResponse.json(
          { error: "Free plan allows up to 3 rooms. Subscription (coming soon) will unlock more." },
          { status: 403 }
        );
      }
    }

    const body = await request.json();
    const room = await createRoom(body, { name: actor.name, email: actor.email, id: actor.id });
    return NextResponse.json({ room }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: getReadableRoomError(error) }, { status: 400 });
  }
}
