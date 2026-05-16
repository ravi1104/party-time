import { redirect } from "next/navigation";
import { auth } from "@/auth";
import MovieRoom from "@/components/movie-room";
import { getRoomDetails } from "@/lib/room-store";

export const runtime = "nodejs";

export default async function RoomaPage() {
  const session = await auth();

  if (!session?.user) {
    redirect("/");
  }

  const room = await getRoomDetails("rooma");

  return (
    <div data-room-id="rooma">
      <MovieRoom viewer={session.user} roomId="rooma" initialRoom={room} />
    </div>
  );
}
