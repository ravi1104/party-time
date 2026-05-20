import { redirect } from "next/navigation";
import { auth } from "@/auth";
import RoomLobby from "@/components/room-lobby";
import { listRooms } from "@/lib/room-store";

export const runtime = "nodejs";

export default async function RoomsPage() {
  const session = await auth();

  if (!session?.user) {
    redirect("/");
  }

  const rooms = await listRooms(session.user.id);

  return <RoomLobby viewer={{ id: session.user.id, name: session.user.name, email: session.user.email }} initialRooms={rooms} />;
}
