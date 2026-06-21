import { LoadingSpinner } from "@/components/LoadingStates";

export default function RoomLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950">
      <LoadingSpinner size="lg" message="Loading room..." />
    </div>
  );
}
