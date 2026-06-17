"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useMemo, useState } from "react";
import { signOut } from "next-auth/react";
import { RoomActionButton } from "@/components/RoomActionButton";
import {
  Bell,
  Clock3,
  Crown,
  DoorOpen,
  Hash,
  LogOut,
  Music2,
  Plus,
  Radio,
  Sparkles,
  Star,
  Users,
  UserPlus,
} from "lucide-react";
import RandomLoader from "@/components/RandomLoader";
import type { RoomDetails } from "@/lib/room-schema";

interface RoomLobbyProps {
  viewer?: {
    id?: string | null;
    name?: string | null;
    email?: string | null;
  };
  initialRooms: RoomDetails[];
}

function formatRoomTime(value: string) {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(value));
  } catch {
    return "Recently";
  }
}

function roomStateLabel(room: RoomDetails): { label: string; live: boolean } {
  if (room.youtubeVideoId && room.isPlaying) return { label: "Playing now", live: true };
  if (room.youtubeVideoId) return { label: "Track loaded", live: false };
  return { label: "Ready", live: false };
}

export function RoomLobby({ viewer, initialRooms }: RoomLobbyProps) {
  const router = useRouter();
  const [rooms, setRooms] = useState(initialRooms);
  const [tab, setTab] = useState<"create" | "join">("create");
  const [name, setName] = useState("");
  const [customId, setCustomId] = useState("");
  const [joinId, setJoinId] = useState("");
  const [pending, setPending] = useState(false);
  const [signOutPending, setSignOutPending] = useState(false);
  const [joinStatus, setJoinStatus] = useState<"idle" | "sent">("idle");
  const [error, setError] = useState("");

  const ownedRooms = useMemo(
    () => rooms.filter((r) => r.ownerId === viewer?.id),
    [rooms, viewer?.id]
  );
  const ownedCount = ownedRooms.length;
  const atLimit = ownedCount >= 3;

  const totalMembers = useMemo(
    () => rooms.reduce((count, room) => count + room.members.length, 0),
    [rooms]
  );

  async function createNewRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextName = name.trim();
    if (!nextName) { setError("Room name is required."); return; }
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: nextName, id: customId.trim() }),
      });
      const data = (await response.json().catch(() => ({}))) as { room?: RoomDetails; error?: string };
      if (!response.ok || !data.room) throw new Error(data.error ?? "Could not create room.");
      setRooms((r) => [data.room as RoomDetails, ...r]);
      router.push(`/room/${data.room.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create room.");
    } finally {
      setPending(false);
    }
  }

  async function requestJoin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = joinId.trim();
    if (!id) { setError("Room ID is required."); return; }
    setPending(true);
    setError("");
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(id)}/join`, { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not send request.");
      setJoinStatus("sent");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send request.");
    } finally {
      setPending(false);
    }
  }

  async function handleSignOut() {
    setSignOutPending(true);
    await signOut({ redirect: false });
    router.push("/");
  }

  const firstLetter = (viewer?.name ?? viewer?.email ?? "?").charAt(0).toUpperCase();

  return (
    <main className="relative min-h-screen overflow-x-hidden bg-[#040812] text-white lg:h-screen lg:overflow-hidden">

      {/* ── Ambient glows ── */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -left-40 -top-40 h-150 w-150 rounded-full bg-purple-600/20 blur-[130px]" />
        <div className="absolute -bottom-40 -right-32 h-125 w-125 rounded-full bg-teal-500/15 blur-[110px]" />
        <div className="absolute left-1/2 top-1/3 h-87.5 w-87.5 -translate-x-1/2 rounded-full bg-indigo-500/[0.07] blur-[90px]" />
      </div>

      {/* ── Dot grid ── */}
      <div
        className="pointer-events-none fixed inset-0 opacity-[0.12]"
        aria-hidden="true"
        style={{
          backgroundImage: "radial-gradient(circle,rgba(255,255,255,0.4) 1px,transparent 1px)",
          backgroundSize: "40px 40px",
          maskImage: "radial-gradient(ellipse 80% 60% at 50% 30%,black,transparent)",
        }}
      />

      <div className="relative z-10 mx-auto flex max-w-7xl flex-col px-5 py-8 sm:px-8 lg:h-full lg:px-10 lg:py-6">

        {/* ══════════════════════════════
            HEADER
        ══════════════════════════════ */}
        <header className="mb-8 flex shrink-0 flex-col gap-4 sm:flex-row sm:items-center sm:justify-between lg:mb-5">

          {/* Brand + greeting */}
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br from-purple-500 to-indigo-900 text-2xl shadow-lg ring-1 ring-white/10">
              🎉
            </div>
            <div>
              <p className="text-xs font-black uppercase tracking-[0.2em] text-white/30">Party Time</p>
              <h1 className="text-2xl font-black leading-tight text-white">
                Hey, {viewer?.name?.split(" ")[0] ?? "there"} 👋
              </h1>
            </div>
          </div>

          {/* Right actions */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 rounded-xl border border-white/8 bg-white/4 px-4 py-2.5 text-sm font-bold text-white/50 backdrop-blur-sm">
              <Music2 size={15} className="text-purple-400" />
              <span className="text-white/80">{rooms.length}</span> rooms
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-white/8 bg-white/4 px-4 py-2.5 text-sm font-bold text-white/50 backdrop-blur-sm">
              <Users size={15} className="text-teal-400" />
              <span className="text-white/80">{totalMembers}</span> members
            </div>
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/8 bg-linear-to-br from-purple-500/30 to-indigo-500/20 text-base font-black text-white/80 backdrop-blur-sm">
              {firstLetter}
            </div>
            <button
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/8 bg-white/4 text-white/50 transition hover:bg-white/8 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
              title="Sign out"
              type="button"
              disabled={signOutPending}
              onClick={() => void handleSignOut()}
            >
              {signOutPending ? <RandomLoader size={18} label="Signing out" /> : <LogOut size={17} />}
            </button>
          </div>
        </header>

        {/* ══════════════════════════════
            MAIN GRID
        ══════════════════════════════ */}
        <div className="grid gap-6 lg:min-h-0 lg:flex-1 lg:grid-cols-[420px_minmax(0,1fr)]">

          {/* ── LEFT PANEL ── */}
          <aside className="flex flex-col gap-5">

            {/* Tab toggle */}
            <div
              className="flex rounded-2xl border border-white/8 bg-white/4 p-1.5 backdrop-blur-sm"
              role="tablist"
            >
              <button
                role="tab"
                aria-selected={tab === "create"}
                type="button"
                onClick={() => { setTab("create"); setError(""); }}
                className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-base font-black transition-all duration-200 ${
                  tab === "create" ? "bg-white text-slate-950 shadow-md" : "text-white/40 hover:text-white/70"
                }`}
              >
                <Plus size={16} />
                Create
              </button>
              <button
                role="tab"
                aria-selected={tab === "join"}
                type="button"
                onClick={() => { setTab("join"); setError(""); setJoinStatus("idle"); }}
                className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-base font-black transition-all duration-200 ${
                  tab === "join" ? "bg-white text-slate-950 shadow-md" : "text-white/40 hover:text-white/70"
                }`}
              >
                <UserPlus size={16} />
                Join
              </button>
            </div>

            {/* Panel card — grid-stacked so height never shifts between tabs */}
            <div className="rounded-3xl border border-white/8 bg-white/4 p-7 shadow-2xl backdrop-blur-2xl">
              <div className="grid">

                {/* ─ CREATE tab ─ */}
                <div
                  style={{ gridArea: "1/1" }}
                  className={`transition-opacity duration-200 ${tab === "create" ? "opacity-100" : "pointer-events-none opacity-0"}`}
                  aria-hidden={tab !== "create"}
                >
                  {atLimit ? (
                    <div className="grid gap-5">
                      <div className="rounded-2xl border border-amber-400/20 bg-amber-500/8 p-6 text-center">
                        <Star size={30} className="mx-auto mb-3 text-amber-400" />
                        <p className="text-base font-black text-amber-200">Room limit reached</p>
                        <p className="mt-2 text-sm text-white/50">Free plan allows 3 rooms.</p>
                      </div>
                      <div className="rounded-2xl border border-white/8 bg-white/3 p-5 text-center">
                        <p className="mb-1 text-[11px] font-black uppercase tracking-widest text-white/30">Coming Soon</p>
                        <p className="text-xl font-black text-white">Pro Plan — ₹100/mo</p>
                        <p className="mt-1.5 text-sm text-white/45">Unlimited rooms · More features</p>
                        <button
                          className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-amber-400/20 bg-amber-500/8 py-3 text-sm font-bold text-amber-300/60 cursor-not-allowed"
                          type="button"
                          disabled
                        >
                          <Sparkles size={15} />
                          Notify me
                        </button>
                      </div>
                    </div>
                  ) : (
                    <form className="grid gap-4" onSubmit={createNewRoom}>
                      <div className="mb-1 flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-500/20 text-purple-400">
                          <Plus size={16} />
                        </div>
                        <h2 className="text-lg font-black text-white">Create a room</h2>
                      </div>

                      <label className="block">
                        <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-white/40">Room name</span>
                        <input
                          className="w-full rounded-xl border border-white/8 bg-white/5 px-4 py-3.5 text-base text-white outline-none placeholder-white/20 transition focus:border-white/20 focus:bg-white/8"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Late night songs"
                          maxLength={44}
                        />
                      </label>

                      <label className="block">
                        <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-white/40">
                          Room ID <span className="font-normal normal-case tracking-normal text-white/25">(optional)</span>
                        </span>
                        <input
                          className="w-full rounded-xl border border-white/8 bg-white/5 px-4 py-3.5 text-base text-white outline-none placeholder-white/20 transition focus:border-white/20 focus:bg-white/8"
                          value={customId}
                          onChange={(e) => setCustomId(e.target.value)}
                          placeholder="late-night-songs"
                          maxLength={48}
                        />
                      </label>

                      {error ? (
                        <p role="alert" className="rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-300">
                          {error}
                        </p>
                      ) : null}

                      <RoomActionButton type="submit" pending={pending} pendingLabel="Creating…" label="Create &amp; Enter" full className="aeb-dark mt-2" />
                    </form>
                  )}
                </div>

                {/* ─ JOIN tab ─ */}
                <div
                  style={{ gridArea: "1/1" }}
                  className={`transition-opacity duration-200 ${tab === "join" ? "opacity-100" : "pointer-events-none opacity-0"}`}
                  aria-hidden={tab !== "join"}
                >
                  <div className="grid gap-4">
                    <div className="mb-1 flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500/20 text-teal-400">
                        <UserPlus size={16} />
                      </div>
                      <h2 className="text-lg font-black text-white">Join a room</h2>
                    </div>

                    <p className="text-sm leading-relaxed text-white/45">
                      Get the room ID from the owner, enter it below, and your request will be sent instantly.
                    </p>

                    {joinStatus === "sent" ? (
                      <div className="rounded-2xl border border-teal-400/20 bg-teal-500/8 p-7 text-center">
                        <Bell size={30} className="mx-auto mb-3 text-teal-400" />
                        <p className="text-base font-black text-teal-300">Request sent!</p>
                        <p className="mt-2 text-sm text-white/50">The owner will be notified and can approve you.</p>
                      </div>
                    ) : (
                      <form className="grid gap-4" onSubmit={requestJoin}>
                        <label className="block">
                          <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-white/40">Room ID</span>
                          <input
                            className="w-full rounded-xl border border-white/8 bg-white/5 px-4 py-3.5 text-base text-white outline-none placeholder-white/20 transition focus:border-white/20 focus:bg-white/8"
                            value={joinId}
                            onChange={(e) => { setJoinId(e.target.value); setError(""); }}
                            placeholder="late-night-songs"
                            maxLength={48}
                          />
                        </label>
                        {error ? (
                          <p role="alert" className="rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-300">
                            {error}
                          </p>
                        ) : null}
                        <RoomActionButton type="submit" pending={pending} pendingLabel="Sending…" label="Request to Join" full className="aeb-dark mt-2" />
                      </form>
                    )}

                    {/* Invisible spacer that matches the Create form's extra label — keeps heights equal */}
                    <div className="invisible" aria-hidden="true">
                      <span className="mb-2 block text-xs">‎</span>
                      <div className="py-3.5" />
                    </div>
                  </div>
                </div>

              </div>
            </div>

            {/* Stat cards */}
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-2xl border border-white/8 bg-white/4 p-5 backdrop-blur-sm">
                <p className="text-xs font-black uppercase tracking-widest text-white/30">Rooms</p>
                <p className="mt-2 text-4xl font-black text-white">{rooms.length}</p>
                <p className="mt-1 text-xs text-white/25">of 3 free</p>
              </div>
              <div className="rounded-2xl border border-white/8 bg-white/4 p-5 backdrop-blur-sm">
                <p className="text-xs font-black uppercase tracking-widest text-white/30">Members</p>
                <p className="mt-2 text-4xl font-black text-white">{totalMembers}</p>
                <p className="mt-1 text-xs text-white/25">across all rooms</p>
              </div>
            </div>
          </aside>

          {/* ── RIGHT PANEL — Rooms list ── */}
          <section aria-label="Your rooms" className="lg:flex lg:flex-col">
            <div className="rounded-3xl border border-white/8 bg-white/4 shadow-2xl backdrop-blur-2xl lg:flex-1 lg:flex lg:flex-col">

              {/* Section header */}
              <div className="flex flex-col gap-3 border-b border-white/6 px-7 py-5 sm:flex-row sm:items-center sm:justify-between lg:shrink-0">
                <div>
                  <p className="text-xs font-black uppercase tracking-[0.2em] text-white/30">Your rooms</p>
                  <h2 className="text-xl font-black text-white">Continue where you left off</h2>
                </div>
                <span className="flex w-fit items-center gap-2 rounded-xl border border-white/8 bg-white/4 px-4 py-2 text-sm font-bold text-white/35">
                  <Radio size={14} className="text-teal-400" />
                  Synced live
                </span>
              </div>

              {/* Rooms */}
              <div className="p-5 lg:flex-1">
                {rooms.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-dashed border-white/8 px-8 py-20 text-center">
                    <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-3xl bg-white/4 text-4xl">
                      🎵
                    </div>
                    <p className="text-lg font-black text-white/60">No rooms yet</p>
                    <p className="mt-2 max-w-xs text-sm text-white/30">
                      Create your first room on the left, or join one with a room ID.
                    </p>
                  </div>
                ) : (
                  <ul className="grid gap-4" role="list">
                    {rooms.map((room) => {
                      const isOwner = room.ownerId === viewer?.id;
                      const hasPending = isOwner && room.pendingRequests.length > 0;
                      const state = roomStateLabel(room);

                      return (
                        <li key={room.id} role="listitem">
                          <Link
                            className="group grid gap-5 rounded-2xl border border-white/[0.07] bg-white/3 p-5 transition-all duration-200 hover:border-white/[0.14] hover:bg-white/[0.07] hover:shadow-xl hover:shadow-black/30 md:grid-cols-[minmax(0,1fr)_auto] md:items-center"
                            href={`/room/${room.id}`}
                          >
                            <div className="min-w-0">
                              {/* Name + badges row */}
                              <div className="flex flex-wrap items-center gap-2">
                                {state.live && (
                                  <span className="flex items-center gap-1.5 rounded-lg border border-red-500/20 bg-red-500/10 px-2.5 py-1 text-xs font-black uppercase tracking-widest text-red-400">
                                    <span className="inline-block h-2 w-2 animate-ping rounded-full bg-red-400" />
                                    Live
                                  </span>
                                )}
                                <h3 className="truncate text-xl font-black text-white group-hover:text-white/95">
                                  {room.name}
                                </h3>
                                <span className="flex items-center gap-1.5 rounded-lg border border-white/8 bg-white/4 px-2.5 py-1 text-xs font-bold text-white/35">
                                  <Hash size={11} />
                                  {room.id}
                                </span>
                                {isOwner ? (
                                  <span className="flex items-center gap-1.5 rounded-lg border border-purple-400/20 bg-purple-500/12 px-2.5 py-1 text-xs font-bold text-purple-300">
                                    <Crown size={11} />
                                    Owner
                                  </span>
                                ) : (
                                  <span className="flex items-center gap-1.5 rounded-lg border border-white/8 bg-white/4 px-2.5 py-1 text-xs font-bold text-white/40">
                                    <Users size={11} />
                                    Member
                                  </span>
                                )}
                                {hasPending && (
                                  <span className="flex items-center gap-1.5 rounded-lg border border-amber-400/20 bg-amber-500/10 px-2.5 py-1 text-xs font-bold text-amber-300">
                                    <Bell size={11} />
                                    {room.pendingRequests.length} pending
                                  </span>
                                )}
                              </div>

                              {/* Meta row */}
                              <div className="mt-3 flex flex-wrap items-center gap-4 text-sm text-white/35">
                                <span className="flex items-center gap-2">
                                  <Clock3 size={13} className="shrink-0" />
                                  {formatRoomTime(room.updatedAt)}
                                </span>
                                <span className="flex items-center gap-2">
                                  <DoorOpen size={13} className="shrink-0" />
                                  {state.label}
                                </span>
                                <span className="flex items-center gap-2">
                                  <Users size={13} className="shrink-0" />
                                  {room.members.length} {room.members.length === 1 ? "member" : "members"}
                                </span>
                              </div>
                            </div>

                            <RoomActionButton asSpan label="Enter" className="aeb-dark shrink-0" />
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </section>

        </div>
      </div>
    </main>
  );
}

export default RoomLobby;
