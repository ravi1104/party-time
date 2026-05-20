import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getRoomAccess, getRoomDetails, normalizeRoomId } from "@/lib/room-store";
import RoomJoinGate from "@/components/room-join-gate";

export const runtime = "nodejs";

interface JoinPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string }>;
}

export default async function RoomJoinPage({ params, searchParams }: JoinPageProps) {
  const { id: roomId } = await params;
  const { status } = await searchParams;
  const session = await auth();

  if (!session?.user) redirect("/");

  const normalizedId = normalizeRoomId(roomId);
  const access = await getRoomAccess(normalizedId, session.user.id ?? "");

  if (access === "owner" || access === "member" || access === "open") {
    redirect(`/room/${roomId}`);
  }

  // Get minimal room info (just name and id)
  let roomName = roomId;
  try {
    const room = await getRoomDetails(normalizedId);
    roomName = room.name;
  } catch { /* room might not exist */ }

  return (
    <RoomJoinGate
      roomId={roomId}
      roomName={roomName}
      isPending={access === "pending" || status === "pending"}
      viewer={{ name: session.user.name, email: session.user.email }}
    />
  );
}
