"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { type CSSProperties, type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { signOut } from "next-auth/react";
import {
  ChevronDown,
  ChevronRight,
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
  Plus,
  Sparkles,
  Radio,
  RefreshCw,
  Save,
  Send,
  Settings,
  SkipBack,
  SkipForward,
  Trash2,
  Users,
  Volume2,
  Wifi,
  WifiOff,
} from "lucide-react";
import { io, type Socket } from "socket.io-client";
import type { RoomDetails, RoomHistoryItem, RoomMessage, RoomPlaylist, RoomPlaylistTrack, RoomTheme } from "@/lib/room-schema";
import { extractYouTubeVideoId, getYouTubeWatchUrl } from "@/lib/youtube";

const EmojiPicker = dynamic(() => import("emoji-picker-react"), { ssr: false });

type RoomPatch = Partial<
  Pick<
    RoomDetails,
    | "name"
    | "theme"
    | "youtubeUrl"
    | "isPlaying"
    | "positionSeconds"
    | "volume"
    | "playlists"
    | "youtubeHistory"
    | "activePlaylistId"
    | "activeTrackIndex"
  >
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

function getLivePositionSeconds(room: Pick<RoomDetails, "isPlaying" | "positionSeconds" | "updatedAt">) {
  if (!room.isPlaying) {
    return room.positionSeconds;
  }

  const updatedAtMs = Date.parse(room.updatedAt);

  if (!Number.isFinite(updatedAtMs)) {
    return room.positionSeconds;
  }

  return Math.max(0, room.positionSeconds + (Date.now() - updatedAtMs) / 1000);
}

function makeLocalId(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function mergeMessages(currentMessages: RoomMessage[], nextMessages: RoomMessage[]) {
  const messagesById = new Map<string, RoomMessage>();

  for (const message of [...currentMessages, ...nextMessages]) {
    messagesById.set(message.id, message);
  }

  return Array.from(messagesById.values()).sort((left, right) => left.createdAt.localeCompare(right.createdAt));
}

const quickEmojiPack = ["💃", "🕺", "💋", "😘", "✨", "❤️", "🔥", "🎉", "🥳"];
type ScreenEmoji = {
  id: string;
  emoji: string;
  left: number;
  top: number;
  delay: number;
  duration: number;
  size: number;
  drift: number;
  spin: number;
};

type PresenceUser = {
  id: string;
  name: string;
};

function isQuickEmoji(text: string) {
  return quickEmojiPack.includes(text.trim());
}

function buildYoutubeHistory(currentHistory: RoomHistoryItem[], item: Omit<RoomHistoryItem, "id" | "playedAt">) {
  const nextItem: RoomHistoryItem = {
    ...item,
    id: makeLocalId("history"),
    playedAt: new Date().toISOString(),
  };

  return [
    nextItem,
    ...currentHistory.filter((historyItem) => historyItem.videoId !== item.videoId),
  ].slice(0, 40);
}

async function fetchYouTubeTitle(url: string, videoId: string) {
  try {
    const params = new URLSearchParams({ url, videoId });
    const response = await fetch(`/api/youtube-title?${params.toString()}`);
    const data = (await response.json().catch(() => ({}))) as { title?: string };
    const title = data.title?.trim();

    if (response.ok && title) {
      return title.slice(0, 120);
    }
  } catch {
    // Title lookup is a visual upgrade; loading the video should still work.
  }

  return `YouTube ${videoId}`;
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
  const [onlineUsers, setOnlineUsers] = useState<PresenceUser[]>([
    { id: "self", name: viewer?.name || "You" },
  ]);
  const [saving, setSaving] = useState(false);
  const [chatSaving, setChatSaving] = useState(false);
  const [playerReady, setPlayerReady] = useState(false);
  const [localVolume, setLocalVolume] = useState(initialRoom.volume);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [selectedPlaylistId, setSelectedPlaylistId] = useState(initialRoom.playlists[0]?.id ?? "");
  const [expandedPlaylistId, setExpandedPlaylistId] = useState(initialRoom.playlists[0]?.id ?? "");
  const [playlistTrackInput, setPlaylistTrackInput] = useState("");
  const [chatMessages, setChatMessages] = useState<RoomMessage[]>(initialRoom.messages);
  const [hasMoreMessages, setHasMoreMessages] = useState(initialRoom.messages.length >= 40);
  const [loadingOlderMessages, setLoadingOlderMessages] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [emojiBursts, setEmojiBursts] = useState<Array<{ id: string; emoji: string }>>([]);
  const [screenEmojis, setScreenEmojis] = useState<ScreenEmoji[]>([]);
  const [chatSavesToDb, setChatSavesToDb] = useState(true);
  const socketRef = useRef<Socket | null>(null);
  const playerMountRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YouTubePlayer | null>(null);
  const loadedVideoIdRef = useRef("");
  const suppressPlayerEventsRef = useRef(false);
  const roomRef = useRef(initialRoom);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const clientIdRef = useRef("");
  const autoAdvanceRef = useRef("");
  const onlineCountRef = useRef(1);
  const lastViewerPauseSentRef = useRef(false);
  const chatShouldStickRef = useRef(true);
  const initialChatScrollRef = useRef(false);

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
    "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border transition disabled:cursor-not-allowed disabled:opacity-50 sm:h-11 sm:w-11",
    theme.softButton
  );

  const visibleMessages = chatMessages;
  const selectedPlaylist = useMemo(
    () => room.playlists.find((playlist) => playlist.id === selectedPlaylistId) ?? room.playlists[0] ?? null,
    [room.playlists, selectedPlaylistId]
  );
  const expandedPlaylist = useMemo(
    () => room.playlists.find((playlist) => playlist.id === expandedPlaylistId) ?? null,
    [expandedPlaylistId, room.playlists]
  );
  const currentPlayableUrl = room.youtubeUrl || getYouTubeWatchUrl(room.youtubeVideoId);

  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  useEffect(() => {
    onlineCountRef.current = onlineCount;
  }, [onlineCount]);

  useEffect(() => {
    setRoomNameDraft(room.name);
  }, [room.name]);

  useEffect(() => {
    setLinkInput(room.youtubeUrl || getYouTubeWatchUrl(room.youtubeVideoId));
  }, [room.youtubeUrl, room.youtubeVideoId]);

  useEffect(() => {
    setPlaylistTrackInput((currentValue) => (currentValue.trim() || !currentPlayableUrl ? currentValue : currentPlayableUrl));
  }, [currentPlayableUrl]);

  useEffect(() => {
    setLocalVolume(room.volume);
  }, [room.volume]);

  useEffect(() => {
    if (!initialChatScrollRef.current) {
      const scrollElement = chatScrollRef.current;

      if (scrollElement) {
        scrollElement.scrollTop = scrollElement.scrollHeight;
      }

      initialChatScrollRef.current = true;
    }
  }, [chatMessages.length]);

  useEffect(() => {
    if (!room.playlists.length) {
      setSelectedPlaylistId("");
      setExpandedPlaylistId("");
      return;
    }

    if (!room.playlists.some((playlist) => playlist.id === selectedPlaylistId)) {
      setSelectedPlaylistId(room.playlists[0].id);
    }

    if (!room.playlists.some((playlist) => playlist.id === expandedPlaylistId)) {
      setExpandedPlaylistId(room.playlists[0].id);
    }
  }, [expandedPlaylistId, room.playlists, selectedPlaylistId]);

  const acceptRoom = useCallback((nextRoom: RoomDetails) => {
    if (nextRoom.messages.length) {
      setChatMessages((currentMessages) => mergeMessages(currentMessages, nextRoom.messages));
    }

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

  const pauseIfLastViewerIsLeaving = useCallback(() => {
    const latestRoom = roomRef.current;

    if (!latestRoom.isPlaying || !latestRoom.youtubeVideoId || onlineCountRef.current > 1 || lastViewerPauseSentRef.current) {
      return;
    }

    lastViewerPauseSentRef.current = true;

    const positionSeconds = safePlayerTime(playerRef.current, latestRoom.positionSeconds);
    const body = JSON.stringify({ isPlaying: false, positionSeconds });

    void fetch(`/api/rooms/${encodeURIComponent(roomId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body,
      credentials: "include",
      keepalive: true,
    }).catch(() => {
      lastViewerPauseSentRef.current = false;
    });
  }, [roomId]);

  const loadOlderMessages = useCallback(async () => {
    const firstMessage = chatMessages[0];

    if (!firstMessage || !hasMoreMessages || loadingOlderMessages) {
      return;
    }

    const scrollElement = chatScrollRef.current;
    const previousScrollHeight = scrollElement?.scrollHeight ?? 0;

    setLoadingOlderMessages(true);

    try {
      const params = new URLSearchParams({
        limit: "40",
        before: firstMessage.createdAt,
      });
      const response = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/messages?${params.toString()}`);
      const data = (await response.json().catch(() => ({}))) as {
        messages?: RoomMessage[];
        hasMore?: boolean;
        error?: string;
      };

      if (!response.ok || !data.messages) {
        throw new Error(data.error ?? "Older messages failed to load.");
      }

      chatShouldStickRef.current = false;
      setHasMoreMessages(Boolean(data.hasMore));
      setChatMessages((currentMessages) => mergeMessages(data.messages ?? [], currentMessages));

      window.requestAnimationFrame(() => {
        if (scrollElement) {
          scrollElement.scrollTop += scrollElement.scrollHeight - previousScrollHeight;
        }
      });
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Older messages failed to load.");
    } finally {
      setLoadingOlderMessages(false);
    }
  }, [chatMessages, hasMoreMessages, loadingOlderMessages, roomId]);

  const handleChatScroll = useCallback(() => {
    const scrollElement = chatScrollRef.current;

    if (!scrollElement) {
      return;
    }

    const distanceFromBottom = scrollElement.scrollHeight - scrollElement.scrollTop - scrollElement.clientHeight;
    chatShouldStickRef.current = distanceFromBottom < 96;

    if (scrollElement.scrollTop < 72) {
      void loadOlderMessages();
    }
  }, [loadOlderMessages]);

  const applyRoomToPlayer = useCallback((nextRoom: RoomDetails) => {
    const player = playerRef.current;

    if (!player || !nextRoom.youtubeVideoId) {
      return;
    }

    suppressPlayerEventsRef.current = true;

    try {
      const startSeconds = Math.max(0, Math.floor(getLivePositionSeconds(nextRoom)));

      if (loadedVideoIdRef.current !== nextRoom.youtubeVideoId) {
        loadedVideoIdRef.current = nextRoom.youtubeVideoId;

        if (nextRoom.isPlaying) {
          player.loadVideoById({ videoId: nextRoom.youtubeVideoId, startSeconds });
        } else {
          player.cueVideoById({ videoId: nextRoom.youtubeVideoId, startSeconds });
        }
      } else {
        const currentSeconds = safePlayerTime(player, startSeconds);

        if (Math.abs(currentSeconds - startSeconds) > 3.5) {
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

  const playPlaylistTrack = useCallback(
    (playlist: RoomPlaylist, track: RoomPlaylistTrack, trackIndex: number) => {
      void patchRoom(
        {
          youtubeUrl: track.url,
          isPlaying: true,
          positionSeconds: 0,
          youtubeHistory: buildYoutubeHistory(roomRef.current.youtubeHistory, {
            title: track.title,
            url: track.url,
            videoId: track.videoId,
          }),
          activePlaylistId: playlist.id,
          activeTrackIndex: trackIndex,
        },
        "playlist-play"
      );
    },
    [patchRoom]
  );

  const playPlaylistFromStart = useCallback(
    (playlist: RoomPlaylist) => {
      const firstTrack = playlist.tracks[0];

      if (!firstTrack) {
        setError("Add a song before playing this playlist.");
        return;
      }

      setSelectedPlaylistId(playlist.id);
      setExpandedPlaylistId(playlist.id);
      playPlaylistTrack(playlist, firstTrack, 0);
    },
    [playPlaylistTrack]
  );

  const playNextPlaylistTrack = useCallback(
    (latestRoom: RoomDetails) => {
      if (!latestRoom.activePlaylistId || latestRoom.activeTrackIndex === null) {
        return false;
      }

      const playlist = latestRoom.playlists.find((item) => item.id === latestRoom.activePlaylistId);
      const nextTrackIndex = latestRoom.activeTrackIndex + 1;
      const nextTrack = playlist?.tracks[nextTrackIndex];

      if (!playlist || !nextTrack) {
        return false;
      }

      const advanceKey = `${playlist.id}:${nextTrackIndex}:${nextTrack.videoId}:${latestRoom.revision}`;

      if (autoAdvanceRef.current === advanceKey) {
        return true;
      }

      autoAdvanceRef.current = advanceKey;
      playPlaylistTrack(playlist, nextTrack, nextTrackIndex);
      return true;
    },
    [playPlaylistTrack]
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

      if (event.data === playerState?.ENDED && latestRoom.isPlaying) {
        if (!playNextPlaylistTrack(latestRoom)) {
          void patchRoom({ isPlaying: false, positionSeconds, activePlaylistId: null, activeTrackIndex: null }, "ended");
        }
      }

      if (event.data === playerState?.PAUSED && latestRoom.isPlaying) {
        void patchRoom({ isPlaying: false, positionSeconds }, "pause");
      }
    },
    [patchRoom, playNextPlaylistTrack]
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

    socket.on("presence:count", (payload: { count?: number; users?: PresenceUser[] }) => {
      const users = payload.users?.length ? payload.users : [{ id: "self", name: viewer?.name || "You" }];

      setOnlineCount(Math.max(1, payload.count ?? users.length));
      setOnlineUsers(users);
    });

    socket.on("room:state", (payload: { room?: RoomDetails }) => {
      if (payload.room) {
        acceptRoom(payload.room);
      }
    });

    socket.on("room:message", (payload: { room?: RoomDetails; action?: string }) => {
      if (payload.room) {
        if (payload.action === "clear-chat") {
          setChatMessages([]);
          setHasMoreMessages(false);
        }

        acceptRoom(payload.room);
      }
    });

    socket.on("room:emoji", (payload: { emoji?: string; sourceId?: string }) => {
      const emoji = payload.emoji ?? "";

      if (payload.sourceId !== clientIdRef.current && isQuickEmoji(emoji)) {
        launchEmojiParty(emoji);
      }
    });

    return () => {
      pauseIfLastViewerIsLeaving();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [acceptRoom, pauseIfLastViewerIsLeaving, roomId, viewer?.name]);

  useEffect(() => {
    window.addEventListener("pagehide", pauseIfLastViewerIsLeaving);
    window.addEventListener("beforeunload", pauseIfLastViewerIsLeaving);

    return () => {
      window.removeEventListener("pagehide", pauseIfLastViewerIsLeaving);
      window.removeEventListener("beforeunload", pauseIfLastViewerIsLeaving);
    };
  }, [pauseIfLastViewerIsLeaving]);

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
      const nextRoom = await patchRoom({ name: nextName }, "rename");

      if (nextRoom) {
        setSettingsOpen(false);
      }
      return;
    }

    setSettingsOpen(false);
  }

  async function handleLoadLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const videoId = extractYouTubeVideoId(linkInput);

    if (!videoId) {
      setError("Please paste a valid YouTube link.");
      return;
    }

    const url = linkInput.trim();
    const title = await fetchYouTubeTitle(url, videoId);

    await patchRoom(
      {
        youtubeUrl: url,
        isPlaying: false,
        positionSeconds: 0,
        youtubeHistory: buildYoutubeHistory(room.youtubeHistory, {
          title,
          url,
          videoId,
        }),
        activePlaylistId: null,
        activeTrackIndex: null,
      },
      "load"
    );
  }

  async function handleCreatePlaylist(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newPlaylistName.trim();

    if (!name) {
      return;
    }

    const nextPlaylist = { id: makeLocalId("playlist"), name, tracks: [] };
    const nextRoom = await patchRoom({ playlists: [...room.playlists, nextPlaylist] }, "playlist-create");

    if (nextRoom) {
      setSelectedPlaylistId(nextPlaylist.id);
      setExpandedPlaylistId(nextPlaylist.id);
      setNewPlaylistName("");
    }
  }

  async function handleAddPlaylistTrack(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const targetPlaylist = expandedPlaylist ?? selectedPlaylist;

    if (!targetPlaylist) {
      setError("Create a playlist first.");
      return;
    }

    const url = playlistTrackInput.trim() || currentPlayableUrl;
    const videoId = extractYouTubeVideoId(url);

    if (!videoId) {
      setError("Please paste a valid YouTube link for the playlist.");
      return;
    }

    const trackNumber = targetPlaylist.tracks.length + 1;
    const title = await fetchYouTubeTitle(url, videoId);
    const nextTrack: RoomPlaylistTrack = {
      id: makeLocalId("track"),
      title: title || `Song ${trackNumber}`,
      url,
      videoId,
    };
    const playlists = room.playlists.map((playlist) =>
      playlist.id === targetPlaylist.id
        ? { ...playlist, tracks: [...playlist.tracks, nextTrack] }
        : playlist
    );
    const nextRoom = await patchRoom({ playlists }, "playlist-track-add");

    if (nextRoom) {
      setPlaylistTrackInput(currentPlayableUrl);
    }
  }

  function deletePlaylist(playlistId: string) {
    const playlists = room.playlists.filter((playlist) => playlist.id !== playlistId);
    const isActivePlaylist = room.activePlaylistId === playlistId;
    const fallbackPlaylistId = playlists[0]?.id ?? "";

    if (selectedPlaylistId === playlistId) {
      setSelectedPlaylistId(fallbackPlaylistId);
    }

    if (expandedPlaylistId === playlistId) {
      setExpandedPlaylistId(fallbackPlaylistId);
    }

    void patchRoom(
      {
        playlists,
        activePlaylistId: isActivePlaylist ? null : room.activePlaylistId,
        activeTrackIndex: isActivePlaylist ? null : room.activeTrackIndex,
      },
      "playlist-delete"
    );
  }

  function deletePlaylistTrack(playlistId: string, trackId: string) {
    const playlists = room.playlists.map((playlist) =>
      playlist.id === playlistId
        ? { ...playlist, tracks: playlist.tracks.filter((track) => track.id !== trackId) }
        : playlist
    );
    void patchRoom({ playlists }, "playlist-track-delete");
  }

  function playHistoryItem(item: RoomHistoryItem) {
    void patchRoom(
      {
        youtubeUrl: item.url,
        isPlaying: true,
        positionSeconds: 0,
        youtubeHistory: buildYoutubeHistory(room.youtubeHistory, {
          title: item.title,
          url: item.url,
          videoId: item.videoId,
        }),
        activePlaylistId: null,
        activeTrackIndex: null,
      },
      "history-play"
    );
  }

  function launchEmojiParty(emoji: string) {
    const partyId = makeLocalId("party");
    const icons = Array.from({ length: 29 }, (_, index) => {
      const isCenterHero = index === 0;
      const isHero = isCenterHero || index % 5 === 0;

      return {
        id: `${partyId}-${index}`,
        emoji,
        left: isCenterHero ? 50 : 4 + Math.random() * 92,
        top: isCenterHero ? 48 : 8 + Math.random() * 78,
        delay: isCenterHero ? 0 : Math.random() * 0.42,
        duration: isCenterHero ? 2.6 : 1.8 + Math.random() * 1.1,
        size: isCenterHero ? 82 : isHero ? 32 + Math.random() * 22 : 18 + Math.random() * 18,
        drift: isCenterHero ? 0 : -70 + Math.random() * 140,
        spin: isCenterHero ? 0 : -28 + Math.random() * 56,
      };
    });

    setScreenEmojis((currentIcons) => [...currentIcons.slice(-60), ...icons]);
    window.setTimeout(() => {
      setScreenEmojis((currentIcons) => currentIcons.filter((item) => !item.id.startsWith(partyId)));
    }, 3400);
  }

  function addEmojiToMessage(emoji: string, animated = false) {
    setChatInput((currentValue) => `${currentValue}${currentValue ? " " : ""}${emoji}`);

    if (animated) {
      launchEmojiParty(emoji);
      const burst = { id: makeLocalId("emoji"), emoji };
      setEmojiBursts((currentBursts) => [...currentBursts.slice(-5), burst]);
      window.setTimeout(() => {
        setEmojiBursts((currentBursts) => currentBursts.filter((item) => item.id !== burst.id));
      }, 1100);
    }
  }

  function broadcastEmojiParty(emoji: string) {
    socketRef.current?.emit("room:emoji", {
      roomId,
      emoji,
      sourceId: clientIdRef.current,
    });
  }

  async function sendChatText(
    nextText: string,
    options: { animateEmoji?: string; broadcastEmoji?: boolean } = {}
  ) {
    const text = nextText.trim();

    if (!text) {
      return;
    }

    if (options.animateEmoji) {
      launchEmojiParty(options.animateEmoji);
    }

    if (options.broadcastEmoji && options.animateEmoji) {
      broadcastEmojiParty(options.animateEmoji);
    }

    setChatSaving(true);
    setError("");

    try {
      if (!chatSavesToDb) {
        const localMessage: RoomMessage = {
          id: makeLocalId("local-chat"),
          authorName: viewer?.name || "You",
          authorEmail: viewer?.email ?? null,
          text,
          createdAt: new Date().toISOString(),
        };

        setChatInput("");
        setEmojiOpen(false);
        setChatMessages((currentMessages) => mergeMessages(currentMessages, [localMessage]));
        return;
      }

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
      setEmojiOpen(false);
      setChatMessages((currentMessages) => mergeMessages(currentMessages, data.room?.messages ?? []));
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

  async function handleSendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = chatInput.trim();

    await sendChatText(
      text,
      isQuickEmoji(text) ? { animateEmoji: text, broadcastEmoji: true } : {}
    );
  }

  function handleQuickEmojiClick(emoji: string) {
    void sendChatText(emoji, { animateEmoji: emoji, broadcastEmoji: true });
  }

  async function clearChatMessages() {
    setChatSaving(true);
    setError("");

    try {
      const response = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/messages`, {
        method: "DELETE",
      });
      const data = (await response.json().catch(() => ({}))) as {
        room?: RoomDetails;
        error?: string;
      };

      if (!response.ok || !data.room) {
        throw new Error(data.error ?? "Chat clear failed.");
      }

      chatShouldStickRef.current = true;
      setChatMessages([]);
      setHasMoreMessages(false);
      setRoom(data.room);
      socketRef.current?.emit("room:message", {
        roomId,
        room: data.room,
        sourceId: clientIdRef.current,
        action: "clear-chat",
      });
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Chat clear failed.");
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
      {screenEmojis.length ? (
        <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-hidden="true">
          {screenEmojis.map((item) => (
            <span
              key={item.id}
              className="screen-party-emoji"
              style={
                {
                  left: `${item.left}%`,
                  top: `${item.top}%`,
                  fontSize: `${item.size}px`,
                  animationDelay: `${item.delay}s`,
                  animationDuration: `${item.duration}s`,
                  "--emoji-drift": `${item.drift}px`,
                  "--emoji-spin": `${item.spin}deg`,
                } as CSSProperties
              }
            >
              {item.emoji}
            </span>
          ))}
        </div>
      ) : null}

      <div className="mx-auto flex min-h-[calc(100vh-24px)] max-w-[1520px] flex-col gap-3">
        <header className={cn("grid gap-2 p-2 sm:gap-3 sm:p-3 lg:sticky lg:top-3 lg:z-30 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center", strongPanelClass)}>
          <div className="flex min-w-0 items-center gap-3">
            <div className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-md sm:h-11 sm:w-11", theme.button)}>
              <Music size={20} />
            </div>
            <div className="min-w-0">
              <p className={cn("text-xs font-semibold uppercase tracking-wide", theme.textMuted)}>party-time</p>
              <h1 className="truncate text-lg font-bold sm:text-xl">{room.name}</h1>
            </div>
          </div>

          <div className="relative flex flex-wrap items-center gap-2 lg:justify-end">
            <span className={cn("inline-flex h-9 items-center gap-1.5 rounded-md border px-2 text-xs font-semibold sm:h-10 sm:gap-2 sm:px-3 sm:text-sm", theme.chip)}>
              {connection === "live" ? <Wifi size={16} /> : <WifiOff size={16} />}
              {connection === "live" ? "Live" : connection === "connecting" ? "Connecting" : "Offline"}
            </span>
            <span className={cn("inline-flex h-9 max-w-[min(54vw,360px)] items-center gap-1.5 overflow-hidden rounded-md border px-2 text-xs font-semibold sm:h-10 sm:gap-2 sm:px-3", theme.chip)} title={`${onlineCount} online`}>
              <Users className="shrink-0" size={16} />
              <span className="flex min-w-0 items-center gap-1.5 overflow-hidden">
                {onlineUsers.slice(0, 3).map((user) => (
                  <span key={user.id} className="inline-flex min-w-0 shrink items-center gap-1 rounded-sm">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-300 shadow-[0_0_10px_rgb(110_231_183_/_0.8)]" />
                    <span className="max-w-20 truncate">{user.name}</span>
                  </span>
                ))}
                {onlineUsers.length > 3 ? <span className="shrink-0">+{onlineUsers.length - 3}</span> : null}
              </span>
            </span>
            <button className={iconButtonClass} title="Room settings" type="button" onClick={() => setSettingsOpen((isOpen) => !isOpen)} aria-expanded={settingsOpen}>
              <Settings size={18} />
            </button>
            <button className={iconButtonClass} title="Copy room link" type="button" onClick={copyRoomLink}>
              {copied ? <Check size={18} /> : <Copy size={18} />}
            </button>
            <Link className={iconButtonClass} href="/rooms" title="Rooms">
              <ListMusic size={18} />
            </Link>
            <button className={iconButtonClass} title="Sign out" type="button" onClick={() => void signOut({ callbackUrl: "/" })}>
              <LogOut size={18} />
            </button>

            {settingsOpen ? (
              <form className={cn("absolute right-0 top-[calc(100%+0.5rem)] z-[100] hidden w-[min(88vw,380px)] gap-3 rounded-lg border border-white/20 bg-slate-950/85 p-3 text-white shadow-2xl shadow-black/55 backdrop-blur-2xl sm:grid", room.theme === "studio" && "border-slate-900/15 bg-white/85 text-slate-950 shadow-slate-900/20")} onSubmit={handleRoomNameSubmit}>
                <div>
                  <p className={cn("text-xs font-semibold uppercase tracking-wide", theme.textMuted)}>Room settings</p>
                  <h2 className="mt-0.5 truncate text-sm font-bold">{room.name}</h2>
                </div>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                  <input
                    className={cn(inputClass, "min-h-10 px-2.5 py-1.5 text-sm")}
                    value={roomNameDraft}
                    onChange={(event) => setRoomNameDraft(event.target.value)}
                    maxLength={44}
                    aria-label="Room name"
                  />
                  <button className={cn("inline-flex min-h-10 items-center justify-center gap-1.5 rounded-md px-3 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50", theme.button)} type="submit" disabled={saving}>
                    {saving ? <Loader2 className="animate-spin" size={15} /> : <Save size={15} />}
                    Save
                  </button>
                </div>
                <div className="grid gap-2 border-t border-white/10 pt-3">
                  <p className={cn("text-xs font-semibold uppercase tracking-wide", theme.textMuted)}>Theme</p>
                  <div className="grid grid-cols-3 gap-2">
                    {roomThemes.map((roomTheme) => {
                      const active = room.theme === roomTheme.id;

                      return (
                        <button
                          key={roomTheme.id}
                          className={cn(
                            "flex min-h-10 items-center gap-2 rounded-md border px-2 text-left text-xs font-bold transition",
                            active ? theme.button : theme.softButton
                          )}
                          type="button"
                          onClick={() => void patchRoom({ theme: roomTheme.id }, "theme")}
                          aria-pressed={active}
                          title={`Use ${roomTheme.label} theme`}
                        >
                          <span className={cn("h-4 w-4 shrink-0 rounded-full border border-white/30", roomTheme.swatch)} />
                          <span className="truncate">{roomTheme.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </form>
            ) : null}
          </div>
        </header>

        {settingsOpen ? (
          <form className={cn("grid gap-3 rounded-lg border border-white/20 bg-slate-950/85 p-3 text-white shadow-2xl shadow-black/55 backdrop-blur-2xl sm:hidden", room.theme === "studio" && "border-slate-900/15 bg-white/85 text-slate-950 shadow-slate-900/20")} onSubmit={handleRoomNameSubmit}>
            <div>
              <p className={cn("text-xs font-semibold uppercase tracking-wide", theme.textMuted)}>Room settings</p>
              <h2 className="mt-0.5 truncate text-sm font-bold">{room.name}</h2>
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
              <input
                className={cn(inputClass, "min-h-10 px-2.5 py-1.5 text-sm")}
                value={roomNameDraft}
                onChange={(event) => setRoomNameDraft(event.target.value)}
                maxLength={44}
                aria-label="Room name"
              />
              <button className={cn("inline-flex min-h-10 items-center justify-center gap-1.5 rounded-md px-3 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50", theme.button)} type="submit" disabled={saving}>
                {saving ? <Loader2 className="animate-spin" size={15} /> : <Save size={15} />}
                Save
              </button>
            </div>
            <div className="grid gap-2 border-t border-white/10 pt-3">
              <p className={cn("text-xs font-semibold uppercase tracking-wide", theme.textMuted)}>Theme</p>
              <div className="grid grid-cols-2 gap-2">
                {roomThemes.map((roomTheme) => {
                  const active = room.theme === roomTheme.id;

                  return (
                    <button
                      key={roomTheme.id}
                      className={cn(
                        "flex min-h-10 items-center gap-2 rounded-md border px-2 text-left text-xs font-bold transition",
                        active ? theme.button : theme.softButton
                      )}
                      type="button"
                      onClick={() => void patchRoom({ theme: roomTheme.id }, "theme")}
                      aria-pressed={active}
                      title={`Use ${roomTheme.label} theme`}
                    >
                      <span className={cn("h-4 w-4 shrink-0 rounded-full border border-white/30", roomTheme.swatch)} />
                      <span className="truncate">{roomTheme.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </form>
        ) : null}

        {error ? (
          <div className="rounded-md border border-red-300/40 bg-red-500/15 px-4 py-3 text-sm font-semibold text-red-50">
            {error}
          </div>
        ) : null}

        <div className="grid flex-1 gap-3 lg:grid-cols-[340px_minmax(0,1fr)]">
          <aside className={cn("order-2 grid content-start gap-3 p-3 lg:order-1", panelClass)}>
            <section className="grid gap-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className={cn("text-xs font-semibold uppercase tracking-wide", theme.textMuted)}>Queue</p>
                  <h2 className="text-lg font-bold">Playlists</h2>
                </div>
                <ListMusic size={20} />
              </div>

              <form className="grid grid-cols-[minmax(0,1fr)_auto] gap-2" onSubmit={handleCreatePlaylist}>
                <input
                  className={inputClass}
                  value={newPlaylistName}
                  onChange={(event) => setNewPlaylistName(event.target.value)}
                  placeholder="Love, Party, Old songs"
                  maxLength={40}
                  aria-label="New playlist name"
                />
                <button className={cn("inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50", theme.button)} type="submit" disabled={saving}>
                  <Plus size={17} />
                  Add
                </button>
              </form>

              <div className="grid gap-2">
                {room.playlists.length ? (
                  room.playlists.map((playlist) => {
                    const expanded = expandedPlaylistId === playlist.id;
                    const activePlaylist = room.activePlaylistId === playlist.id;

                    return (
                      <div key={playlist.id} className="overflow-hidden rounded-lg border border-white/10">
                        <div className={cn("grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-2 p-2", expanded ? theme.chip : "")}>
                          <button
                            className={cn("grid h-9 w-9 place-items-center rounded-md border transition", theme.softButton)}
                            type="button"
                            onClick={() => {
                              setSelectedPlaylistId(playlist.id);
                              setExpandedPlaylistId(expanded ? "" : playlist.id);
                            }}
                            title={expanded ? "Collapse playlist" : "Expand playlist"}
                            aria-expanded={expanded}
                          >
                            {expanded ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
                          </button>

                          <button
                            className="min-w-0 text-left"
                            type="button"
                            onClick={() => {
                              setSelectedPlaylistId(playlist.id);
                              setExpandedPlaylistId(expanded ? "" : playlist.id);
                            }}
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <span className="truncate text-sm font-bold">{playlist.name}</span>
                              {activePlaylist ? <span className={cn("rounded-sm border px-1.5 py-0.5 text-[10px] font-bold uppercase", theme.chip)}>Live</span> : null}
                            </span>
                            <span className={cn("mt-0.5 block text-xs font-semibold", theme.textMuted)}>
                              {playlist.tracks.length} {playlist.tracks.length === 1 ? "song" : "songs"}
                            </span>
                          </button>

                          <button
                            className={cn("inline-flex h-9 items-center justify-center gap-1.5 rounded-md px-3 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50", theme.button)}
                            type="button"
                            onClick={() => playPlaylistFromStart(playlist)}
                            disabled={!playlist.tracks.length}
                            title="Play playlist"
                          >
                            <Play size={15} />
                            Play
                          </button>

                          <button className={cn("grid h-9 w-9 place-items-center rounded-md border transition", theme.softButton)} title="Delete playlist" type="button" onClick={() => deletePlaylist(playlist.id)}>
                            <Trash2 size={15} />
                          </button>
                        </div>

                        {expanded ? (
                          <div className="grid gap-2 border-t border-white/10 p-2">
                            <form className="grid grid-cols-[minmax(0,1fr)_auto] gap-2" onSubmit={handleAddPlaylistTrack}>
                              <input
                                className={inputClass}
                                value={playlistTrackInput}
                                onChange={(event) => setPlaylistTrackInput(event.target.value)}
                                placeholder={currentPlayableUrl || `Add YouTube link to ${playlist.name}`}
                                aria-label="Playlist YouTube link"
                              />
                              <button className={cn("inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border px-3 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50", theme.softButton)} type="submit" disabled={saving}>
                                <Plus size={17} />
                                Add
                              </button>
                            </form>

                            <div className="max-h-64 overflow-y-auto rounded-md border border-white/10">
                              {playlist.tracks.length ? (
                                playlist.tracks.map((track, trackIndex) => {
                                  const active = activePlaylist && room.activeTrackIndex === trackIndex;

                                  return (
                                    <div key={track.id} className="grid grid-cols-[36px_minmax(0,1fr)_36px] items-center gap-2 border-t border-white/10 px-2 py-2 first:border-t-0">
                                      <button
                                        className={cn("grid h-8 w-8 place-items-center rounded-md border text-xs font-bold transition", active ? theme.button : theme.softButton)}
                                        type="button"
                                        onClick={() => playPlaylistTrack(playlist, track, trackIndex)}
                                        title="Play from here"
                                      >
                                        {active ? <Play size={14} /> : trackIndex + 1}
                                      </button>
                                      <button className="min-w-0 text-left" type="button" onClick={() => playPlaylistTrack(playlist, track, trackIndex)}>
                                        <span className="block truncate text-sm font-bold">{track.title}</span>
                                        <span className={cn("block truncate text-xs", theme.textMuted)}>{track.videoId}</span>
                                      </button>
                                      <button className={cn("grid h-8 w-8 place-items-center rounded-md border transition", theme.softButton)} title="Remove song" type="button" onClick={() => deletePlaylistTrack(playlist.id, track.id)}>
                                        <Trash2 size={14} />
                                      </button>
                                    </div>
                                  );
                                })
                              ) : (
                                <div className={cn("px-3 py-6 text-center text-sm font-semibold", theme.textMuted)}>
                                  Add songs, then Play starts this playlist automatically.
                                </div>
                              )}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    );
                  })
                ) : (
                  <div className={cn("rounded-lg border border-dashed px-3 py-6 text-center text-sm font-semibold", theme.chip)}>
                    Create a playlist to start a queue.
                  </div>
                )}
              </div>
            </section>

            <section className="grid gap-3 border-t border-white/10 pt-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className={cn("text-xs font-semibold uppercase tracking-wide", theme.textMuted)}>Played</p>
                  <h2 className="text-lg font-bold">History</h2>
                </div>
                <Radio size={20} />
              </div>

              <div className="grid max-h-72 gap-2 overflow-y-auto pr-1">
                {room.youtubeHistory.length ? (
                  room.youtubeHistory.map((item) => (
                    <div key={item.id} className={cn("grid grid-cols-[36px_minmax(0,1fr)] items-center gap-2 rounded-md border p-2", theme.chip)}>
                      <button
                        className={cn("grid h-8 w-8 place-items-center rounded-md border transition", theme.softButton)}
                        type="button"
                        onClick={() => playHistoryItem(item)}
                        title="Play from history"
                      >
                        <Play size={14} />
                      </button>
                      <button className="min-w-0 text-left" type="button" onClick={() => playHistoryItem(item)}>
                        <span className="block truncate text-sm font-bold">{item.title}</span>
                        <span className={cn("block truncate text-xs", theme.textMuted)}>
                          {new Date(item.playedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · {item.videoId}
                        </span>
                      </button>
                    </div>
                  ))
                ) : (
                  <div className={cn("rounded-lg border border-dashed px-3 py-6 text-center text-sm font-semibold", theme.chip)}>
                    Loaded songs will land here with names.
                  </div>
                )}
              </div>
            </section>
          </aside>
          <section className="order-1 grid gap-3 lg:order-2 xl:grid-cols-[minmax(0,1fr)_320px]">
            <div className={cn("flex min-w-0 flex-col p-3", strongPanelClass)}>
              <form className="grid grid-cols-[minmax(0,1fr)_auto] gap-2" onSubmit={handleLoadLink}>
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
                <button className={cn("inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50 sm:px-4", theme.button)} type="submit" disabled={saving}>
                  {saving ? <Loader2 className="animate-spin" size={17} /> : <Radio size={17} />}
                  Load
                </button>
              </form>

              <div className="mt-3 grid gap-3">
                <div className="relative flex h-[50svh] min-h-[280px] overflow-hidden rounded-lg border border-black/20 bg-black shadow-2xl shadow-black/40 lg:h-auto lg:min-h-[50vh]">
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
                    <button
                      className={cn("inline-flex h-11 items-center justify-center gap-2 rounded-md border px-3 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50", theme.softButton)}
                      title="Sync everyone to this position"
                      type="button"
                      onClick={() => void patchRoom({ positionSeconds: safePlayerTime(playerRef.current, room.positionSeconds) }, "sync")}
                      disabled={!room.youtubeVideoId}
                    >
                      <RefreshCw size={17} />
                      Sync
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
            <aside className={cn("order-2 flex h-[430px] min-h-0 flex-col overflow-hidden p-3 sm:h-[460px] lg:order-1 lg:h-[520px] xl:h-[calc(100vh-160px)]", panelClass)}>
              <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
                <div>
                  <h2 className="text-lg font-bold">Chat</h2>
                  <p className={cn("mt-1 text-xs font-semibold", theme.textMuted)}>
                    {visibleMessages.length ? `${visibleMessages.length} recent messages` : "Say hello"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    className={cn(
                      "inline-flex h-10 items-center justify-center gap-2 rounded-md border px-2.5 text-xs font-black uppercase tracking-wide transition sm:h-11",
                      chatSavesToDb ? "border-emerald-300/35 bg-emerald-300/15 text-emerald-100" : "border-rose-300/35 bg-rose-400/15 text-rose-100"
                    )}
                    title={chatSavesToDb ? "Chats save to database" : "Chats stay local"}
                    type="button"
                    onClick={() => setChatSavesToDb((isSaving) => !isSaving)}
                    aria-pressed={chatSavesToDb}
                  >
                    <span className={cn("h-2.5 w-2.5 rounded-full shadow-lg", chatSavesToDb ? "bg-emerald-300 shadow-emerald-300/60" : "bg-rose-400 shadow-rose-400/60")} />
                    {chatSavesToDb ? "Vault" : "Local"}
                  </button>
                  <button className={iconButtonClass} title="Clear chat" type="button" onClick={() => void clearChatMessages()} disabled={chatSaving || !visibleMessages.length}>
                    {chatSaving ? <Loader2 className="animate-spin" size={18} /> : <Trash2 size={18} />}
                  </button>
                </div>
              </div>

              <div ref={chatScrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto py-3 pr-1" onScroll={handleChatScroll}>
                {hasMoreMessages ? (
                  <button
                    className={cn("mx-auto flex min-h-9 items-center justify-center gap-2 rounded-md border px-3 text-xs font-bold transition", theme.softButton)}
                    type="button"
                    onClick={() => void loadOlderMessages()}
                    disabled={loadingOlderMessages}
                  >
                    {loadingOlderMessages ? <Loader2 className="animate-spin" size={15} /> : <MessageCircle size={15} />}
                    Older messages
                  </button>
                ) : visibleMessages.length ? (
                  <div className={cn("text-center text-xs font-semibold", theme.textMuted)}>Beginning of chat</div>
                ) : null}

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

              <div className="relative border-t border-white/10 pt-3">
                {emojiOpen ? (
                  <div className="absolute bottom-[calc(100%+0.75rem)] left-0 z-20 max-w-full overflow-hidden rounded-lg shadow-2xl">
                    <EmojiPicker
                      height={360}
                      width={320}
                      lazyLoadEmojis
                      previewConfig={{ showPreview: false }}
                      onEmojiClick={(emojiData: { emoji: string }) => addEmojiToMessage(emojiData.emoji)}
                    />
                  </div>
                ) : null}

                {emojiBursts.length ? (
                  <div className="pointer-events-none absolute bottom-16 left-0 right-0 z-10 flex justify-center gap-2">
                    {emojiBursts.map((burst) => (
                      <span key={burst.id} className="emoji-burst text-4xl">
                        {burst.emoji}
                      </span>
                    ))}
                  </div>
                ) : null}

                <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
                  {quickEmojiPack.map((emoji) => (
                    <button
                      key={emoji}
                      className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-md border text-lg transition hover:scale-105", theme.softButton)}
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => handleQuickEmojiClick(emoji)}
                      disabled={chatSaving}
                      title={`Send ${emoji}`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>

                <form className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-2" onSubmit={handleSendMessage}>
                  <button className={iconButtonClass} title="Emoji picker" type="button" onClick={() => setEmojiOpen((isOpen) => !isOpen)}>
                    <Sparkles size={18} />
                  </button>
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
              </div>
            </aside>
          </section>
        </div>
      </div>
      <style jsx>{`
        .screen-party-emoji {
          position: absolute;
          display: inline-grid;
          place-items: center;
          line-height: 1;
          opacity: 0;
          transform: translate(-50%, -50%) scale(0.35);
          animation-name: emoji-ziggle;
          animation-timing-function: cubic-bezier(0.16, 1, 0.3, 1);
          animation-fill-mode: forwards;
          filter: drop-shadow(0 14px 18px rgb(0 0 0 / 0.38));
          will-change: transform, opacity;
        }

        .emoji-burst {
          animation: emoji-pop 1.1s ease-out forwards;
          filter: drop-shadow(0 12px 18px rgb(0 0 0 / 0.35));
        }

        @keyframes emoji-ziggle {
          0% {
            opacity: 0;
            transform: translate(-50%, -50%) translateX(0) translateY(24px) scale(0.35) rotate(-12deg);
          }
          16% {
            opacity: 1;
            transform: translate(-50%, -50%) translateX(calc(var(--emoji-drift) * -0.18)) translateY(-10px) scale(1.12) rotate(14deg);
          }
          36% {
            opacity: 1;
            transform: translate(-50%, -50%) translateX(calc(var(--emoji-drift) * 0.28)) translateY(6px) scale(0.94) rotate(-10deg);
          }
          58% {
            opacity: 0.95;
            transform: translate(-50%, -50%) translateX(calc(var(--emoji-drift) * -0.46)) translateY(-24px) scale(1.06) rotate(var(--emoji-spin));
          }
          100% {
            opacity: 0;
            transform: translate(-50%, -50%) translateX(var(--emoji-drift)) translateY(-96px) scale(0.72) rotate(calc(var(--emoji-spin) * 1.8));
          }
        }

        @keyframes emoji-pop {
          0% {
            opacity: 0;
            transform: translateY(18px) scale(0.7) rotate(-10deg);
          }
          25% {
            opacity: 1;
            transform: translateY(-12px) scale(1.25) rotate(8deg);
          }
          100% {
            opacity: 0;
            transform: translateY(-58px) scale(0.9) rotate(0deg);
          }
        }
      `}</style>
    </main>
  );
}

export default MovieRoom;
