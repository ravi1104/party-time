import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  addRoomJoinRequest,
  approveRoomJoinRequest,
  getRoomAccess,
  getRoomDetails,
  normalizeRoomId,
  rejectRoomJoinRequest,
  removeRoomMember,
} from "@/lib/room-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type JoinRouteContext = { params: Promise<{ id: string }> };

// GET: get pending requests (owner only)
export async function GET(_request: Request, context: JoinRouteContext) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const { id } = await context.params;
  const roomId = normalizeRoomId(id);
  const access = await getRoomAccess(roomId, session.user.id);

  if (access !== "owner") return NextResponse.json({ error: "Only the room owner can view requests." }, { status: 403 });

  const room = await getRoomDetails(roomId);
  return NextResponse.json({ pendingRequests: room.pendingRequests });
}

// POST: send a join request
export async function POST(_request: Request, context: JoinRouteContext) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const { id } = await context.params;
  const roomId = normalizeRoomId(id);
  const access = await getRoomAccess(roomId, session.user.id);

  if (access === "owner" || access === "member") {
    return NextResponse.json({ error: "You are already a member of this room." }, { status: 409 });
  }
  if (access === "pending") {
    return NextResponse.json({ error: "Join request already sent. Waiting for owner approval." }, { status: 409 });
  }

  try {
    const room = await addRoomJoinRequest(
      roomId,
      session.user.id,
      session.user.email ?? null,
      session.user.name ?? "Guest"
    );
    return NextResponse.json({ message: "Join request sent. The room owner will be notified.", room });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Failed to send join request." }, { status: 500 });
  }
}

// PATCH: approve or reject a request (owner only)
export async function PATCH(request: Request, context: JoinRouteContext) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const { id } = await context.params;
  const roomId = normalizeRoomId(id);
  const access = await getRoomAccess(roomId, session.user.id);

  if (access !== "owner") return NextResponse.json({ error: "Only the room owner can approve or reject requests." }, { status: 403 });

  const body = (await request.json().catch(() => ({}))) as { requestId?: string; action?: "approve" | "reject" };
  if (!body.requestId || !body.action) {
    return NextResponse.json({ error: "requestId and action (approve|reject) are required." }, { status: 400 });
  }

  try {
    const room = body.action === "approve"
      ? await approveRoomJoinRequest(roomId, body.requestId)
      : await rejectRoomJoinRequest(roomId, body.requestId);
    return NextResponse.json({ room });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Failed to update request." }, { status: 500 });
  }
}

// DELETE: leave room (member) or remove member (owner passes userId in body)
export async function DELETE(request: Request, context: JoinRouteContext) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const { id } = await context.params;
  const roomId = normalizeRoomId(id);
  const body = (await request.json().catch(() => ({}))) as { userId?: string };
  const targetUserId = body.userId ?? session.user.id;

  // Only owner can remove others; members can only remove themselves
  if (targetUserId !== session.user.id) {
    const access = await getRoomAccess(roomId, session.user.id);
    if (access !== "owner") return NextResponse.json({ error: "Only the owner can remove other members." }, { status: 403 });
  }

  try {
    const room = await removeRoomMember(roomId, targetUserId);
    return NextResponse.json({ room });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Failed to leave room." }, { status: 500 });
  }
}
