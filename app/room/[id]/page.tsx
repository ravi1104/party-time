import { redirect } from "next/navigation";
import { auth } from "@/auth";
import MovieRoom from "@/components/movie-room";
import { getRoomAccess, getRoomDetails, normalizeRoomId } from "@/lib/room-store";

export const runtime = "nodejs";

interface RoomPageProps {
  params: Promise<{
    id: string;
  }>;
}

export default async function RoomPage({ params }: RoomPageProps) {
  const { id: roomId } = await params;
  const session = await auth();

  if (!session?.user) {
    redirect("/");
  }

  const normalizedId = normalizeRoomId(roomId);

  let access: Awaited<ReturnType<typeof getRoomAccess>>;
  try {
    access = await getRoomAccess(normalizedId, session.user.id ?? "");
  } catch (error) {
    console.error("[room page] failed to check room access:", error);
    redirect("/rooms");
  }

  if (access === "none") {
    redirect(`/room/${roomId}/join`);
  }
  if (access === "pending") {
    redirect(`/room/${roomId}/join?status=pending`);
  }

  let room;
  try {
    room = await getRoomDetails(roomId);
  } catch (error) {
    console.error("[room page] failed to load room:", error);
    redirect("/rooms");
  }

  return (
    <div data-room-id={roomId}>
      <MovieRoom viewer={session.user} roomId={roomId} initialRoom={room!} />
    </div>
  );
}
