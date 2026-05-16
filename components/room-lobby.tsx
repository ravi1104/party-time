"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useMemo, useState } from "react";
import { signOut } from "next-auth/react";
import {
  ArrowRight,
  Clock3,
  DoorOpen,
  Hash,
  Loader2,
  LogOut,
  Music2,
  Plus,
  Radio,
  Sparkles,
  Users,
} from "lucide-react";
import type { RoomDetails } from "@/lib/room-schema";

interface RoomLobbyProps {
  viewer?: {
    name?: string | null;
    email?: string | null;
  };
  initialRooms: RoomDetails[];
}

function formatRoomTime(value: string) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(value));
  } catch {
    return "Recently";
  }
}

function roomStateLabel(room: RoomDetails) {
  if (room.youtubeVideoId && room.isPlaying) {
    return "Playing now";
  }

  if (room.youtubeVideoId) {
    return "Track loaded";
  }

  return "Ready";
}

export function RoomLobby({ viewer, initialRooms }: RoomLobbyProps) {
  const router = useRouter();
  const [rooms, setRooms] = useState(initialRooms);
  const [name, setName] = useState("");
  const [id, setId] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const totalMessages = useMemo(
    () => rooms.reduce((count, room) => count + room.messages.length, 0),
    [rooms]
  );

  async function createNewRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextName = name.trim();

    if (!nextName) {
      setError("Room name is required.");
      return;
    }

    setPending(true);
    setError("");

    try {
      const response = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: nextName, id: id.trim() }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        room?: RoomDetails;
        error?: string;
      };

      if (!response.ok || !data.room) {
        throw new Error(data.error ?? "Could not create room.");
      }

      setRooms((currentRooms) => [data.room as RoomDetails, ...currentRooms]);
      router.push(`/room/${data.room.id}`);
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Could not create room.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,rgba(45,212,191,0.28),transparent_34%),radial-gradient(circle_at_top_right,rgba(251,191,36,0.22),transparent_30%),linear-gradient(135deg,#07111f,#101827_52%,#111111)] px-4 py-5 text-white sm:px-6 lg:px-8">
      <section className="mx-auto grid min-h-[calc(100vh-40px)] max-w-6xl content-start gap-5">
        <header className="flex flex-col gap-3 rounded-lg border border-white/10 bg-white/10 p-4 shadow-2xl shadow-black/30 backdrop-blur-2xl md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-md bg-teal-200 text-slate-950">
              <Music2 size={23} />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-white/60">party-time rooms</p>
              <h1 className="truncate text-2xl font-bold">Choose your listening room</h1>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <span className="inline-flex min-h-10 items-center gap-2 rounded-md border border-white/10 bg-white/10 px-3 text-sm font-semibold text-white/80">
              <Users size={16} />
              {viewer?.name ?? "Signed in"}
            </span>
            <button
              className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-white/10 bg-white/10 text-white transition hover:bg-white/15"
              title="Sign out"
              type="button"
              onClick={() => void signOut({ callbackUrl: "/" })}
            >
              <LogOut size={17} />
            </button>
          </div>
        </header>

        <div className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
          <aside className="rounded-lg border border-white/10 bg-white/10 p-4 shadow-2xl shadow-black/30 backdrop-blur-2xl">
            <div className="flex items-center gap-2">
              <Sparkles size={18} />
              <h2 className="text-lg font-bold">Create room</h2>
            </div>

            <form className="mt-4 grid gap-3" onSubmit={createNewRoom}>
              <label className="grid gap-2 text-sm font-semibold">
                <span>Room name</span>
                <input
                  className="min-h-11 rounded-md border border-white/10 bg-black/25 px-3 py-2 text-white outline-none placeholder:text-white/50 focus:ring-2 focus:ring-teal-200/50"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Late night songs"
                  maxLength={44}
                />
              </label>

              <label className="grid gap-2 text-sm font-semibold">
                <span>Room id</span>
                <input
                  className="min-h-11 rounded-md border border-white/10 bg-black/25 px-3 py-2 text-white outline-none placeholder:text-white/50 focus:ring-2 focus:ring-teal-200/50"
                  value={id}
                  onChange={(event) => setId(event.target.value)}
                  placeholder="late-night-songs"
                  maxLength={48}
                />
              </label>

              {error ? (
                <p className="rounded-md border border-red-300/40 bg-red-500/15 px-3 py-2 text-sm font-semibold text-red-50">
                  {error}
                </p>
              ) : null}

              <button
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-teal-200 px-4 text-sm font-bold text-slate-950 transition hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-60"
                type="submit"
                disabled={pending}
              >
                {pending ? <Loader2 className="animate-spin" size={17} /> : <Plus size={17} />}
                Create and enter
              </button>
            </form>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-white/10 bg-white/10 p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-white/55">Rooms</p>
                <p className="mt-1 text-2xl font-bold">{rooms.length}</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/10 p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-white/55">Messages</p>
                <p className="mt-1 text-2xl font-bold">{totalMessages}</p>
              </div>
            </div>
          </aside>

          <section className="rounded-lg border border-white/10 bg-white/10 p-4 shadow-2xl shadow-black/30 backdrop-blur-2xl">
            <div className="flex flex-col gap-2 border-b border-white/10 pb-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-white/60">Old rooms</p>
                <h2 className="text-xl font-bold">Continue where you left off</h2>
              </div>
              <span className="inline-flex w-fit items-center gap-2 rounded-md border border-white/10 bg-white/10 px-3 py-2 text-sm font-semibold text-white/75">
                <Radio size={16} />
                Saved in database
              </span>
            </div>

            <div className="mt-4 grid gap-3">
              {rooms.map((room) => (
                <Link
                  key={room.id}
                  className="group grid gap-3 rounded-lg border border-white/10 bg-black/20 p-4 transition hover:-translate-y-0.5 hover:bg-white/15 hover:shadow-xl hover:shadow-black/25 md:grid-cols-[minmax(0,1fr)_auto] md:items-center"
                  href={`/room/${room.id}`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-lg font-bold">{room.name}</h3>
                      <span className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/10 px-2 py-1 text-xs font-semibold text-white/70">
                        <Hash size={12} />
                        {room.id}
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2 text-sm text-white/60">
                      <span className="inline-flex items-center gap-1">
                        <Clock3 size={15} />
                        {formatRoomTime(room.updatedAt)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <DoorOpen size={15} />
                        {roomStateLabel(room)}
                      </span>
                      <span>{room.messages.length} chat messages</span>
                    </div>
                  </div>

                  <span className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-white px-4 text-sm font-bold text-slate-950 transition group-hover:bg-teal-100">
                    Enter
                    <ArrowRight size={17} />
                  </span>
                </Link>
              ))}
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}

export default RoomLobby;
