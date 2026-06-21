import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import RoomLobby from "@/components/room-lobby";
import { listRooms } from "@/lib/room-store";
import { generateMetadata as generateSEOMetadata } from "@/lib/seo";

export const runtime = "nodejs";

export const metadata: Metadata = generateSEOMetadata({
  title: "My Rooms",
  description: "Manage your private entertainment rooms. Create, join, and explore synchronized movie watching, music listening, games, and real-time chat.",
  canonical: "/rooms",
});

// Rooms contain private user content and should never appear in search results.
metadata.robots = { index: false, follow: false };

export default async function RoomsPage() {
  const session = await auth();

  if (!session?.user) {
    redirect("/");
  }

  const rooms = await listRooms(session.user.id);

  return <RoomLobby viewer={{ id: session.user.id, name: session.user.name, email: session.user.email }} initialRooms={rooms} />;
}
