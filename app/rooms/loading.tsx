import { RoomLobbyLoadingSkeleton } from "@/components/LoadingStates";

export default function RoomsLoading() {
  return (
    <div className="min-h-screen bg-slate-950">
      <RoomLobbyLoadingSkeleton />
    </div>
  );
}
