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

  let room;
  try {
    const normalizedId = normalizeRoomId(roomId);
    const access = await getRoomAccess(normalizedId, session.user.id ?? "");
    if (access === "none") {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      redirect(`/room/${roomId}/join` as any);
    }
    if (access === "pending") {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      redirect(`/room/${roomId}/join?status=pending` as any);
    }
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
