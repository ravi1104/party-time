"use client";

import Link from "next/link";
import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { signOut } from "next-auth/react";
import {
  Activity,
  Brush,
  Check,
  Copy,
  Link as LinkIcon,
  ListMusic,
  Loader2,
  LogOut,
  MessageCircle,
  Music,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Save,
  Send,
  Settings,
  SkipBack,
  SkipForward,
  Users,
  Volume2,
  Wifi,
  WifiOff,
} from "lucide-react";
import { io, type Socket } from "socket.io-client";
import type { RoomDetails, RoomTheme } from "@/lib/room-schema";
import { extractYouTubeVideoId, getYouTubeWatchUrl } from "@/lib/youtube";

type RoomPatch = Partial<
  Pick<RoomDetails, "name" | "theme" | "youtubeUrl" | "isPlaying" | "positionSeconds" | "volume">
>;

type PlayerVideoOptions = string | { videoId: string; startSeconds?: number };

interface YouTubePlayer {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setVolume: (volume: number) => void;
  getCurrentTime: () => number;
  loadVideoById: (options: PlayerVideoOptions) => void;
  cueVideoById: (options: PlayerVideoOptions) => void;
  destroy: () => void;
}

interface YouTubePlayerEvent {
  data: number;
  target: YouTubePlayer;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement,
        options: {
          videoId?: string;
          width?: string;
          height?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: () => void;
            onStateChange?: (event: YouTubePlayerEvent) => void;
          };
        }
      ) => YouTubePlayer;
      PlayerState?: {
        PLAYING: number;
        PAUSED: number;
        ENDED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface MovieRoomProps {
  viewer?: {
    name?: string | null;
    email?: string | null;
  };
  roomId: string;
  initialRoom: RoomDetails;
}

const roomThemes: Array<{
  id: RoomTheme;
  label: string;
  page: string;
  panel: string;
  panelStrong: string;
  input: string;
  chip: string;
  button: string;
  softButton: string;
  textMuted: string;
  swatch: string;
  focus: string;
}> = [
    {
      id: "midnight",
      label: "Midnight",
      page: "bg-gradient-to-br from-slate-950 via-zinc-950 to-indigo-950 text-white",
      panel: "border-white/10 bg-white/10 shadow-black/30",
      panelStrong: "border-white/15 bg-white/15 shadow-black/40",
      input: "border-white/10 bg-black/25 text-white placeholder:text-white/50",
      chip: "border-white/10 bg-white/10 text-white/80",
      button: "bg-cyan-300 text-slate-950 hover:bg-cyan-200",
      softButton: "border-white/10 bg-white/10 text-white hover:bg-white/15",
      textMuted: "text-white/60",
      swatch: "bg-cyan-300",
      focus: "focus:ring-cyan-300/45",
    },
    {
      id: "aurora",
      label: "Aurora",
      page: "bg-gradient-to-br from-fuchsia-950 via-slate-950 to-teal-950 text-white",
      panel: "border-fuchsia-100/10 bg-fuchsia-50/10 shadow-fuchsia-950/30",
      panelStrong: "border-teal-100/15 bg-white/14 shadow-fuchsia-950/35",
      input: "border-white/10 bg-black/20 text-white placeholder:text-white/50",
      chip: "border-teal-100/15 bg-teal-50/10 text-white/80",
      button: "bg-teal-200 text-slate-950 hover:bg-teal-100",
      softButton: "border-white/10 bg-white/10 text-white hover:bg-white/15",
      textMuted: "text-white/60",
      swatch: "bg-teal-300",
      focus: "focus:ring-teal-200/45",
    },
    {
      id: "sunset",
      label: "Sunset",
      page: "bg-gradient-to-br from-rose-950 via-orange-950 to-slate-950 text-white",
      panel: "border-orange-100/15 bg-orange-50/10 shadow-rose-950/30",
      panelStrong: "border-orange-100/15 bg-white/15 shadow-rose-950/40",
      input: "border-orange-100/15 bg-black/20 text-white placeholder:text-white/50",
      chip: "border-orange-100/15 bg-orange-50/10 text-white/80",
      button: "bg-amber-200 text-slate-950 hover:bg-amber-100",
      softButton: "border-orange-100/15 bg-white/10 text-white hover:bg-white/15",
      textMuted: "text-white/60",
      swatch: "bg-amber-300",
      focus: "focus:ring-amber-200/45",
    },
    {
      id: "ocean",
      label: "Ocean",
      page: "bg-gradient-to-br from-cyan-950 via-blue-950 to-slate-950 text-white",
      panel: "border-sky-100/15 bg-sky-50/10 shadow-blue-950/30",
      panelStrong: "border-sky-100/15 bg-white/15 shadow-blue-950/40",
      input: "border-sky-100/15 bg-black/20 text-white placeholder:text-white/50",
      chip: "border-sky-100/15 bg-sky-50/10 text-white/80",
      button: "bg-sky-200 text-slate-950 hover:bg-sky-100",
      softButton: "border-sky-100/15 bg-white/10 text-white hover:bg-white/15",
      textMuted: "text-white/60",
      swatch: "bg-sky-300",
      focus: "focus:ring-sky-200/45",
    },
    {
      id: "forest",
      label: "Forest",
      page: "bg-gradient-to-br from-emerald-950 via-lime-950 to-stone-950 text-white",
      panel: "border-lime-100/15 bg-lime-50/10 shadow-emerald-950/30",
      panelStrong: "border-lime-100/15 bg-white/15 shadow-emerald-950/40",
      input: "border-lime-100/15 bg-black/20 text-white placeholder:text-white/50",
      chip: "border-lime-100/15 bg-lime-50/10 text-white/80",
      button: "bg-lime-200 text-slate-950 hover:bg-lime-100",
      softButton: "border-lime-100/15 bg-white/10 text-white hover:bg-white/15",
      textMuted: "text-white/60",
      swatch: "bg-lime-300",
      focus: "focus:ring-lime-200/45",
    },
    {
      id: "studio",
      label: "Studio",
      page: "bg-gradient-to-br from-slate-100 via-sky-100 to-amber-100 text-slate-950",
      panel: "border-slate-900/10 bg-white/70 shadow-slate-900/10",
      panelStrong: "border-slate-900/10 bg-white/85 shadow-slate-900/10",
      input: "border-slate-900/10 bg-white/80 text-slate-950 placeholder:text-slate-500",
      chip: "border-slate-900/10 bg-white/70 text-slate-700",
      button: "bg-slate-950 text-white hover:bg-slate-800",
      softButton: "border-slate-900/10 bg-white/70 text-slate-900 hover:bg-white",
      textMuted: "text-slate-600",
      swatch: "bg-slate-900",
      focus: "focus:ring-slate-900/20",
    },
  ];

function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

function formatTime(seconds: number) {
  const safeSeconds = Math.max(0, Math.floor(seconds || 0));
  const minutes = Math.floor(safeSeconds / 60);
  const remainingSeconds = safeSeconds % 60;
  return `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`;
}

function safePlayerTime(player: YouTubePlayer | null, fallback: number) {
  try {
    return player?.getCurrentTime() ?? fallback;
  } catch {
    return fallback;
  }
}

export function MovieRoom({ viewer, roomId, initialRoom }: MovieRoomProps) {
  const [room, setRoom] = useState(initialRoom);
  const [roomNameDraft, setRoomNameDraft] = useState(initialRoom.name);
  const [linkInput, setLinkInput] = useState(
    initialRoom.youtubeUrl || getYouTubeWatchUrl(initialRoom.youtubeVideoId)
  );
  const [chatInput, setChatInput] = useState("");
  const [connection, setConnection] = useState<"connecting" | "live" | "offline">("connecting");
  const [onlineCount, setOnlineCount] = useState(1);
  const [saving, setSaving] = useState(false);
  const [chatSaving, setChatSaving] = useState(false);
  const [playerReady, setPlayerReady] = useState(false);
  const [localVolume, setLocalVolume] = useState(initialRoom.volume);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const playerMountRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YouTubePlayer | null>(null);
  const loadedVideoIdRef = useRef("");
  const suppressPlayerEventsRef = useRef(false);
  const roomRef = useRef(initialRoom);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const clientIdRef = useRef("");

  if (!clientIdRef.current) {
    clientIdRef.current = `client-${Math.random().toString(36).slice(2)}`;
  }

  const theme = useMemo(
    () => roomThemes.find((item) => item.id === room.theme) ?? roomThemes[0],
    [room.theme]
  );

  const panelClass = cn("rounded-lg border shadow-2xl backdrop-blur-2xl", theme.panel);
  const strongPanelClass = cn("rounded-lg border shadow-2xl backdrop-blur-2xl", theme.panelStrong);
  const inputClass = cn(
    "min-h-11 rounded-md border px-3 py-2 text-sm outline-none transition focus:ring-2",
    theme.input,
    theme.focus
  );
  const iconButtonClass = cn(
    "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md border transition disabled:cursor-not-allowed disabled:opacity-50",
    theme.softButton
  );

  const visibleMessages = room.messages.slice(-80);
  const currentVideoUrl = room.youtubeVideoId ? getYouTubeWatchUrl(room.youtubeVideoId) : "";

  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  useEffect(() => {
    setRoomNameDraft(room.name);
  }, [room.name]);

  useEffect(() => {
    setLinkInput(room.youtubeUrl || getYouTubeWatchUrl(room.youtubeVideoId));
  }, [room.youtubeUrl, room.youtubeVideoId]);

  useEffect(() => {
    setLocalVolume(room.volume);
  }, [room.volume]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ block: "end" });
  }, [room.messages.length]);

  const acceptRoom = useCallback((nextRoom: RoomDetails) => {
    setRoom((currentRoom) => (nextRoom.revision >= currentRoom.revision ? nextRoom : currentRoom));
  }, []);

  const patchRoom = useCallback(
    async (patch: RoomPatch, action = "update") => {
      setSaving(true);
      setError("");

      try {
        const response = await fetch(`/api/rooms/${encodeURIComponent(roomId)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        const data = (await response.json().catch(() => ({}))) as {
          room?: RoomDetails;
          error?: string;
        };

        if (!response.ok || !data.room) {
          throw new Error(data.error ?? "Room update failed.");
        }

        setRoom(data.room);
        socketRef.current?.emit("room:update", {
          roomId,
          room: data.room,
          sourceId: clientIdRef.current,
          action,
        });
        return data.room;
      } catch (caughtError) {
        setError(caughtError instanceof Error ? caughtError.message : "Room update failed.");
        return null;
      } finally {
        setSaving(false);
      }
    },
    [roomId]
  );

  const applyRoomToPlayer = useCallback((nextRoom: RoomDetails) => {
    const player = playerRef.current;

    if (!player || !nextRoom.youtubeVideoId) {
      return;
    }

    suppressPlayerEventsRef.current = true;

    try {
      const startSeconds = Math.max(0, Math.floor(nextRoom.positionSeconds));

      if (loadedVideoIdRef.current !== nextRoom.youtubeVideoId) {
        loadedVideoIdRef.current = nextRoom.youtubeVideoId;

        if (nextRoom.isPlaying) {
          player.loadVideoById({ videoId: nextRoom.youtubeVideoId, startSeconds });
        } else {
          player.cueVideoById({ videoId: nextRoom.youtubeVideoId, startSeconds });
        }
      } else {
        const currentSeconds = safePlayerTime(player, startSeconds);

        if (Math.abs(currentSeconds - startSeconds) > 2) {
          player.seekTo(startSeconds, true);
        }

        if (nextRoom.isPlaying) {
          player.playVideo();
        } else {
          player.pauseVideo();
        }
      }

      player.setVolume(Math.round(nextRoom.volume));
    } catch {
      // The iframe can reject commands while it is still initializing.
    }

    window.setTimeout(() => {
      suppressPlayerEventsRef.current = false;
    }, 800);
  }, []);

  const handleSetPlaying = useCallback(
    (nextIsPlaying: boolean) => {
      const positionSeconds = safePlayerTime(playerRef.current, roomRef.current.positionSeconds);
      void patchRoom({ isPlaying: nextIsPlaying, positionSeconds }, nextIsPlaying ? "play" : "pause");
    },
    [patchRoom]
  );

  const handleSeek = useCallback(
    (deltaSeconds: number) => {
      const currentSeconds = safePlayerTime(playerRef.current, roomRef.current.positionSeconds);
      const positionSeconds = Math.max(0, currentSeconds + deltaSeconds);

      try {
        playerRef.current?.seekTo(positionSeconds, true);
      } catch {
        // Best-effort seek; the database state still updates below.
      }

      void patchRoom({ positionSeconds }, "seek");
    },
    [patchRoom]
  );

  const handlePlayerStateChange = useCallback(
    (event: YouTubePlayerEvent) => {
      if (suppressPlayerEventsRef.current) {
        return;
      }

      const playerState = window.YT?.PlayerState;
      const latestRoom = roomRef.current;
      const positionSeconds = safePlayerTime(event.target, latestRoom.positionSeconds);

      if (event.data === playerState?.PLAYING && !latestRoom.isPlaying) {
        void patchRoom({ isPlaying: true, positionSeconds }, "play");
      }

      if (
        (event.data === playerState?.PAUSED || event.data === playerState?.ENDED) &&
        latestRoom.isPlaying
      ) {
        void patchRoom({ isPlaying: false, positionSeconds }, event.data === playerState?.ENDED ? "ended" : "pause");
      }
    },
    [patchRoom]
  );

  useEffect(() => {
    const socket = io({
      path: "/api/socket",
      withCredentials: true,
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionDelay: 500,
      reconnectionDelayMax: 4000,
    });

    socketRef.current = socket;
    setConnection("connecting");

    socket.on("connect", () => {
      setConnection("live");
      socket.emit("room:join", {
        roomId,
        userName: viewer?.name ?? "Guest",
      });
    });

    socket.on("disconnect", () => {
      setConnection("offline");
    });

    socket.on("connect_error", () => {
      setConnection("offline");
    });

    socket.on("presence:count", (payload: { count?: number }) => {
      setOnlineCount(Math.max(1, payload.count ?? 1));
    });

    socket.on("room:state", (payload: { room?: RoomDetails }) => {
      if (payload.room) {
        acceptRoom(payload.room);
      }
    });

    socket.on("room:message", (payload: { room?: RoomDetails }) => {
      if (payload.room) {
        acceptRoom(payload.room);
      }
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [acceptRoom, roomId, viewer?.name]);

  useEffect(() => {
    let cancelled = false;

    async function refreshRoom() {
      try {
        const response = await fetch(`/api/rooms/${encodeURIComponent(roomId)}`);
        const data = (await response.json().catch(() => ({}))) as { room?: RoomDetails };

        if (!cancelled && data.room) {
          acceptRoom(data.room);
        }
      } catch {
        // Socket.IO is the primary path; polling is only a quiet fallback.
      }
    }

    const interval = window.setInterval(refreshRoom, connection === "live" ? 20000 : 5000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [acceptRoom, connection, roomId]);

  useEffect(() => {
    if (!room.youtubeVideoId || playerRef.current) {
      return;
    }

    let cancelled = false;

    function createPlayer() {
      if (cancelled || playerRef.current || !playerMountRef.current || !window.YT?.Player) {
        return;
      }

      playerRef.current = new window.YT.Player(playerMountRef.current, {
        videoId: roomRef.current.youtubeVideoId,
        width: "100%",
        height: "100%",
        playerVars: {
          playsinline: 1,
          rel: 0,
          modestbranding: 1,
          enablejsapi: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: () => {
            setPlayerReady(true);
            applyRoomToPlayer(roomRef.current);
          },
          onStateChange: handlePlayerStateChange,
        },
      });
    }

    if (window.YT?.Player) {
      createPlayer();
    } else {
      const previousReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        previousReady?.();
        createPlayer();
      };

      if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
        const script = document.createElement("script");
        script.src = "https://www.youtube.com/iframe_api";
        script.async = true;
        document.body.appendChild(script);
      }
    }

    return () => {
      cancelled = true;
    };
  }, [applyRoomToPlayer, handlePlayerStateChange, room.youtubeVideoId]);

  useEffect(() => {
    if (playerRef.current && room.youtubeVideoId) {
      applyRoomToPlayer(room);
    }
  }, [applyRoomToPlayer, room]);

  useEffect(() => {
    return () => {
      try {
        playerRef.current?.destroy();
      } catch {
        // Ignore iframe teardown errors.
      }
    };
  }, []);

  useEffect(() => {
    if (!("mediaSession" in navigator)) {
      return;
    }

    try {
      if ("MediaMetadata" in window) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: room.name,
          artist: room.youtubeVideoId ? "party-time shared room" : "party-time",
          album: viewer?.name ? `Listening with ${viewer.name}` : "Private listening room",
        });
      }

      navigator.mediaSession.playbackState = room.isPlaying ? "playing" : "paused";
      navigator.mediaSession.setActionHandler("play", () => handleSetPlaying(true));
      navigator.mediaSession.setActionHandler("pause", () => handleSetPlaying(false));
      navigator.mediaSession.setActionHandler("previoustrack", () => handleSeek(-10));
      navigator.mediaSession.setActionHandler("nexttrack", () => handleSeek(10));
      navigator.mediaSession.setActionHandler("seekbackward", () => handleSeek(-10));
      navigator.mediaSession.setActionHandler("seekforward", () => handleSeek(10));
    } catch {
      // Some browsers expose Media Session only partially.
    }

    return () => {
      try {
        navigator.mediaSession.setActionHandler("play", null);
        navigator.mediaSession.setActionHandler("pause", null);
        navigator.mediaSession.setActionHandler("previoustrack", null);
        navigator.mediaSession.setActionHandler("nexttrack", null);
        navigator.mediaSession.setActionHandler("seekbackward", null);
        navigator.mediaSession.setActionHandler("seekforward", null);
      } catch {
        // Cleanup is best effort across mobile browsers.
      }
    };
  }, [handleSeek, handleSetPlaying, room.isPlaying, room.name, room.youtubeVideoId, viewer?.name]);

  async function handleRoomNameSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextName = roomNameDraft.trim();

    if (nextName && nextName !== room.name) {
      await patchRoom({ name: nextName }, "rename");
    }
  }

  async function handleLoadLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const videoId = extractYouTubeVideoId(linkInput);

    if (!videoId) {
      setError("Please paste a valid YouTube link.");
      return;
    }

    await patchRoom(
      {
        youtubeUrl: linkInput.trim(),
        isPlaying: false,
        positionSeconds: 0,
      },
      "load"
    );
  }

  async function handleSendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = chatInput.trim();

    if (!text) {
      return;
    }

    setChatSaving(true);
    setError("");

    try {
      const response = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        room?: RoomDetails;
        error?: string;
      };

      if (!response.ok || !data.room) {
        throw new Error(data.error ?? "Message failed.");
      }

      setChatInput("");
      setRoom(data.room);
      socketRef.current?.emit("room:message", {
        roomId,
        room: data.room,
        sourceId: clientIdRef.current,
      });
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Message failed.");
    } finally {
      setChatSaving(false);
    }
  }

  async function copyRoomLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      setError("Room link copy failed.");
    }
  }

  function commitVolume(nextVolume = localVolume) {
    void patchRoom({ volume: nextVolume }, "volume");
  }

  return (
    <main className={cn("min-h-screen px-3 py-3 sm:px-5 lg:px-6", theme.page)}>
      <div className="mx-auto flex min-h-[calc(100vh-24px)] max-w-[1520px] flex-col gap-3">
        <header className={cn("sticky top-3 z-30 grid gap-3 p-3 lg:grid-cols-[auto_minmax(280px,1fr)_auto] lg:items-center", strongPanelClass)}>
          <div className="flex min-w-0 items-center gap-3">
            <div className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-md", theme.button)}>
              <Music size={22} />
            </div>
            <div className="min-w-0">
              <p className={cn("text-xs font-semibold uppercase tracking-wide", theme.textMuted)}>party-time</p>
              <h1 className="truncate text-lg font-bold sm:text-xl">{room.name}</h1>
            </div>
          </div>

          <form className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto]" onSubmit={handleRoomNameSubmit}>
            <input
              className={inputClass}
              value={roomNameDraft}
              onChange={(event) => setRoomNameDraft(event.target.value)}
              maxLength={44}
              aria-label="Room name"
            />
            <button className={cn("inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-bold transition", theme.button)} type="submit" disabled={saving}>
              {saving ? <Loader2 className="animate-spin" size={17} /> : <Save size={17} />}
              Save
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            <span className={cn("inline-flex h-10 items-center gap-2 rounded-md border px-3 text-sm font-semibold", theme.chip)}>
              {connection === "live" ? <Wifi size={16} /> : <WifiOff size={16} />}
              {connection === "live" ? "Live" : connection === "connecting" ? "Connecting" : "Offline"}
            </span>
            <button className={iconButtonClass} title="Copy room link" type="button" onClick={copyRoomLink}>
              {copied ? <Check size={18} /> : <Copy size={18} />}
            </button>
            <Link className={iconButtonClass} href="/rooms" title="Rooms">
              <ListMusic size={18} />
            </Link>
            <button className={iconButtonClass} title="Sign out" type="button" onClick={() => void signOut({ callbackUrl: "/" })}>
              <LogOut size={18} />
            </button>
          </div>
        </header>

        {error ? (
          <div className="rounded-md border border-red-300/40 bg-red-500/15 px-4 py-3 text-sm font-semibold text-red-50">
            {error}
          </div>
        ) : null}

        <div className="grid flex-1 gap-3 lg:grid-cols-[340px_minmax(0,1fr)]">
          <aside className={cn("grid content-start gap-3 p-3", panelClass)}>
            <section className="grid gap-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className={cn("text-xs font-semibold uppercase tracking-wide", theme.textMuted)}>Room</p>
                  <h2 className="text-lg font-bold">Controls</h2>
                </div>
                <Settings size={20} />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className={cn("rounded-lg border p-3", theme.chip)}>
                  <p className={cn("text-xs font-semibold uppercase tracking-wide", theme.textMuted)}>Signed in</p>
                  <p className="mt-1 truncate text-sm font-bold">{viewer?.name ?? "Guest"}</p>
                </div>
                <div className={cn("rounded-lg border p-3", theme.chip)}>
                  <p className={cn("text-xs font-semibold uppercase tracking-wide", theme.textMuted)}>Revision</p>
                  <p className="mt-1 text-sm font-bold">#{room.revision}</p>
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center gap-2">
                  <Brush size={17} />
                  <h3 className="font-bold">Background</h3>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {roomThemes.map((item) => (
                    <button
                      key={item.id}
                      className={cn(
                        "grid min-h-16 place-items-center rounded-md border p-2 text-xs font-bold transition",
                        room.theme === item.id ? "ring-2 ring-white/70" : "",
                        theme.softButton
                      )}
                      type="button"
                      onClick={() => void patchRoom({ theme: item.id }, "theme")}
                      title={item.label}
                    >
                      <span className={cn("mb-1 h-5 w-8 rounded-sm", item.swatch)} />
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className={cn("rounded-lg border p-3", theme.chip)}>
                <div className="flex items-center gap-2">
                  <Activity size={17} />
                  <h3 className="font-bold">Now</h3>
                </div>
                <dl className="mt-3 grid gap-2 text-sm">
                  <div className="flex justify-between gap-3">
                    <dt className={theme.textMuted}>Track</dt>
                    <dd className="truncate font-semibold">{currentVideoUrl ? "YouTube" : "Empty"}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className={theme.textMuted}>State</dt>
                    <dd className="font-semibold">{room.isPlaying ? "Playing" : "Paused"}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className={theme.textMuted}>Updated</dt>
                    <dd className="font-semibold">
                      {new Date(room.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </dd>
                  </div>
                </dl>
              </div>

              <button className={cn("inline-flex min-h-11 items-center justify-center gap-2 rounded-md border px-4 text-sm font-bold transition", theme.softButton)} type="button" onClick={() => void patchRoom({ positionSeconds: safePlayerTime(playerRef.current, room.positionSeconds) }, "sync")} disabled={!room.youtubeVideoId}>
                <RefreshCw size={17} />
                Sync
              </button>
            </section>
          </aside>
          <section className="order-1 grid gap-3 lg:order-2 xl:grid-cols-[minmax(0,1fr)_320px]">
            <div className={cn("flex min-w-0 flex-col p-3", strongPanelClass)}>
              <form className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]" onSubmit={handleLoadLink}>
                <label className="sr-only" htmlFor="youtube-url">
                  YouTube link
                </label>
                <div className="relative min-w-0">
                  <LinkIcon className={cn("pointer-events-none absolute left-3 top-1/2 -translate-y-1/2", theme.textMuted)} size={17} />
                  <input
                    id="youtube-url"
                    className={cn(inputClass, "w-full pl-10")}
                    value={linkInput}
                    onChange={(event) => setLinkInput(event.target.value)}
                    placeholder="Paste YouTube link"
                    aria-label="YouTube link"
                  />
                </div>
                <button className={cn("inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-bold transition", theme.button)} type="submit" disabled={saving}>
                  {saving ? <Loader2 className="animate-spin" size={17} /> : <Radio size={17} />}
                  Load
                </button>
              </form>

              <div className="mt-3 grid gap-3">
                <div className="relative flex min-h-[50vh] overflow-hidden rounded-lg border border-black/20 bg-black shadow-2xl shadow-black/40">
                  {room.youtubeVideoId ? (
                    <div ref={playerMountRef} className="absolute inset-0 h-full w-full [&>iframe]:h-full [&>iframe]:w-full" />
                  ) : (
                    <div className="grid w-full place-items-center px-6 text-center text-white">
                      <div>
                        <Music className="mx-auto" size={42} />
                        <h2 className="mt-4 text-2xl font-bold">Drop a YouTube song</h2>
                        <p className="mt-2 max-w-md text-sm text-white/60">
                          The player, room name, theme, chat, and controls are saved for everyone in this room.
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="grid gap-3 rounded-lg border border-white/10 bg-black/20 p-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center">
                  <div className="flex items-center gap-2">
                    <button className={iconButtonClass} title="Back 10 seconds" type="button" onClick={() => handleSeek(-10)} disabled={!room.youtubeVideoId}>
                      <SkipBack size={18} />
                    </button>
                    <button
                      className={cn("inline-flex h-12 min-w-24 items-center justify-center gap-2 rounded-md px-4 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50", theme.button)}
                      type="button"
                      onClick={() => handleSetPlaying(!room.isPlaying)}
                      disabled={!room.youtubeVideoId}
                    >
                      {room.isPlaying ? <Pause size={18} /> : <Play size={18} />}
                      {room.isPlaying ? "Pause" : "Play"}
                    </button>
                    <button className={iconButtonClass} title="Forward 10 seconds" type="button" onClick={() => handleSeek(10)} disabled={!room.youtubeVideoId}>
                      <SkipForward size={18} />
                    </button>
                  </div>

                  <div className="min-w-0">
                    <div className="mb-2 flex items-center justify-between gap-2 text-xs font-semibold">
                      <span className={theme.textMuted}>Position {formatTime(room.positionSeconds)}</span>
                      <span className={theme.textMuted}>{playerReady ? "Player ready" : room.youtubeVideoId ? "Loading player" : "No track"}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-white/15">
                      <div
                        className={cn("h-full rounded-full", theme.swatch)}
                        style={{ width: `${Math.min(100, (room.positionSeconds % 240) / 2.4)}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Volume2 size={18} />
                    <input
                      className="h-2 w-full min-w-28 accent-current sm:w-28"
                      type="range"
                      min={0}
                      max={100}
                      value={localVolume}
                      aria-label="Volume"
                      onChange={(event) => {
                        const nextVolume = Number(event.target.value);
                        setLocalVolume(nextVolume);

                        try {
                          playerRef.current?.setVolume(nextVolume);
                        } catch {
                          // Volume state is committed on release/blur.
                        }
                      }}
                      onPointerUp={() => commitVolume()}
                      onBlur={() => commitVolume()}
                    />
                  </div>
                </div>
              </div>
            </div>
            <aside className={cn("order-2 flex min-h-[520px] flex-col overflow-hidden p-3 lg:order-1 lg:h-[calc(100vh-112px)]", panelClass)}>
              <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
                <div>
                  <h2 className="text-lg font-bold">Chat</h2>
                </div>
                {/* <span className={cn("inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-semibold", theme.chip)}>
                <Users size={16} />
                {onlineCount}
              </span> */}
              </div>

              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto py-3 pr-1">
                {visibleMessages.length ? (
                  visibleMessages.map((message) => {
                    const mine = message.authorEmail && viewer?.email && message.authorEmail === viewer.email;

                    return (
                      <div key={message.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                        <div className={cn("max-w-[88%] rounded-lg border px-3 py-2", mine ? theme.panelStrong : theme.chip)}>
                          <div className="mb-1 flex items-center justify-between gap-3">
                            <span className="truncate text-xs font-bold">{message.authorName}</span>
                            <span className={cn("text-[11px]", theme.textMuted)}>
                              {new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                            </span>
                          </div>
                          <p className="break-words text-sm leading-6">{message.text}</p>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className={cn("grid h-full place-items-center rounded-lg border border-dashed p-6 text-center", theme.chip)}>
                    <MessageCircle size={28} />
                    <p className="mt-3 text-sm font-semibold">Start the room chat</p>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              <form className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 border-t border-white/10 pt-3" onSubmit={handleSendMessage}>
                <input
                  className={inputClass}
                  value={chatInput}
                  onChange={(event) => setChatInput(event.target.value)}
                  placeholder="Message"
                  maxLength={500}
                  aria-label="Chat message"
                />
                <button className={iconButtonClass} title="Send message" type="submit" disabled={chatSaving}>
                  {chatSaving ? <Loader2 className="animate-spin" size={18} /> : <Send size={18} />}
                </button>
              </form>
            </aside>
          </section>
        </div>
      </div>
    </main>
  );
}

export default MovieRoom;
