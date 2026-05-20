"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Clock, Loader2, Music2 } from "lucide-react";

interface RoomJoinGateProps {
  roomId: string;
  roomName: string;
  isPending: boolean;
  viewer?: { name?: string | null; email?: string | null };
}

export default function RoomJoinGate({ roomId, roomName, isPending: initialPending, viewer }: RoomJoinGateProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [requested, setRequested] = useState(initialPending);
  const [error, setError] = useState("");

  async function handleRequestJoin() {
    setPending(true);
    setError("");
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/join`, { method: "POST" });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Request failed.");
      setRequested(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[radial-gradient(circle_at_top_left,rgba(45,212,191,0.28),transparent_34%),linear-gradient(135deg,#07111f,#101827_52%,#111111)] p-4 text-white">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-white/10 p-8 shadow-2xl backdrop-blur-2xl">
        <div className="mb-6 flex items-center gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-teal-200 text-slate-950">
            <Music2 size={22} />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-white/60">party-time</p>
            <h1 className="text-xl font-bold">{roomName}</h1>
          </div>
        </div>

        {requested ? (
          <div className="rounded-xl border border-teal-400/30 bg-teal-500/15 p-5 text-center">
            <Clock size={32} className="mx-auto mb-3 text-teal-300" />
            <p className="text-base font-bold text-teal-200">Join request sent</p>
            <p className="mt-2 text-sm text-white/70">The room owner will review your request. Come back once approved.</p>
          </div>
        ) : (
          <>
            <p className="mb-6 text-sm text-white/70">
              {viewer?.name ? `Hi ${viewer.name}, this` : "This"} room is private. Request access from the room owner.
            </p>

            {error ? (
              <p className="mb-4 rounded-lg border border-red-300/40 bg-red-500/15 px-3 py-2 text-sm font-semibold text-red-100">{error}</p>
            ) : null}

            <button
              className="inline-flex w-full min-h-12 items-center justify-center gap-2 rounded-xl bg-teal-200 px-4 text-sm font-bold text-slate-950 transition hover:bg-teal-100 disabled:opacity-60"
              type="button"
              disabled={pending}
              onClick={handleRequestJoin}
            >
              {pending ? <Loader2 className="animate-spin" size={17} /> : <ArrowRight size={17} />}
              {pending ? "Sending…" : "Request to join"}
            </button>
          </>
        )}

        <button
          className="mt-4 w-full text-center text-sm text-white/50 transition hover:text-white/80 underline"
          type="button"
          onClick={() => router.push("/rooms")}
        >
          Back to my rooms
        </button>
      </div>
    </main>
  );
}
