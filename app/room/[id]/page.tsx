import { redirect } from "next/navigation";
import { auth } from "@/auth";
import MovieRoom from "@/components/movie-room";
import { getRoomDetails } from "@/lib/room-store";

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

  const room = await getRoomDetails(roomId);

  return (
    <div data-room-id={roomId}>
      <MovieRoom viewer={session.user} roomId={roomId} initialRoom={room} />
    </div>
  );
}
