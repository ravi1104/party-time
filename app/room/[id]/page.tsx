import { redirect } from "next/navigation";
import { auth } from "@/auth";
import MovieRoom from "@/components/movie-room";
import { getRoomDetails, normalizeRoomId } from "@/lib/room-store";

export const metadata = {
  robots: { index: false, follow: false },
};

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

  let room;
  try {
    room = await getRoomDetails(normalizedId);
  } catch (error) {
    console.error("[room page] failed to load room:", error);
    redirect("/rooms");
  }

  const userId = session.user.id ?? "";
  const access =
    room.ownerId === userId
      ? "owner"
      : room.memberIds.includes(userId)
        ? "member"
        : room.pendingRequests.some((request) => request.userId === userId)
          ? "pending"
          : !room.ownerId
            ? "open"
            : "none";

  if (access === "none") {
    redirect(`/room/${roomId}/join`);
  }
  if (access === "pending") {
    redirect(`/room/${roomId}/join?status=pending`);
  }

  const bgUrl = room!.activeBackgroundUrl;

  return (
    <div
      data-room-id={roomId}
      style={bgUrl ? {
        backgroundImage: `url("${bgUrl.replaceAll('"', '%22')}")`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundAttachment: "fixed",
      } : undefined}
    >
      <MovieRoom viewer={session.user} roomId={roomId} initialRoom={room!} />
    </div>
  );
}
