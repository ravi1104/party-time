"use client";

import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { ChatPanel } from "@/components/movie-room/ChatPanel";
import { PlayerPanel } from "@/components/movie-room/PlayerPanel";
import { PlaylistSidebar } from "@/components/movie-room/PlaylistSidebar";
import { RoomHeader } from "@/components/movie-room/RoomHeader";
import { ScreenEmojiLayer } from "@/components/movie-room/ScreenEmojiLayer";
import { cn, roomThemes } from "@/components/movie-room/theme";
import type { PresenceUser, ScreenEmoji } from "@/components/movie-room/types";
import type { RoomDetails, RoomHistoryItem, RoomMessage, RoomPlaylist, RoomPlaylistTrack } from "@/lib/room-schema";
import { extractYouTubeVideoId, getYouTubeWatchUrl } from "@/lib/youtube";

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

  function commitVolume(nextVolume = localVolume) {
    void patchRoom({ volume: nextVolume }, "volume");
  }

  return (
    <main className={cn("min-h-screen px-3 py-3 sm:px-5 lg:px-6", theme.page)}>
      <ScreenEmojiLayer emojis={screenEmojis} />

      <div className="mx-auto flex min-h-[calc(100vh-24px)] max-w-[1520px] flex-col gap-3">
        <RoomHeader
          room={room}
          theme={theme}
          strongPanelClass={strongPanelClass}
          inputClass={inputClass}
          iconButtonClass={iconButtonClass}
          roomNameDraft={roomNameDraft}
          settingsOpen={settingsOpen}
          saving={saving}
          connection={connection}
          onlineCount={onlineCount}
          onlineUsers={onlineUsers}
          onRoomNameDraftChange={setRoomNameDraft}
          onSettingsOpenChange={setSettingsOpen}
          onRoomNameSubmit={handleRoomNameSubmit}
          onThemeChange={(nextTheme) => void patchRoom({ theme: nextTheme }, "theme")}
        />

        {error ? (
          <div className="rounded-md border border-red-300/40 bg-red-500/15 px-4 py-3 text-sm font-semibold text-red-50">
            {error}
          </div>
        ) : null}

        <div className="grid flex-1 gap-3 lg:grid-cols-[340px_minmax(0,1fr)]">
          <PlaylistSidebar
            room={room}
            theme={theme}
            panelClass={panelClass}
            inputClass={inputClass}
            saving={saving}
            newPlaylistName={newPlaylistName}
            expandedPlaylistId={expandedPlaylistId}
            playlistTrackInput={playlistTrackInput}
            currentPlayableUrl={currentPlayableUrl}
            onNewPlaylistNameChange={setNewPlaylistName}
            onExpandedPlaylistIdChange={setExpandedPlaylistId}
            onSelectedPlaylistIdChange={setSelectedPlaylistId}
            onPlaylistTrackInputChange={setPlaylistTrackInput}
            onCreatePlaylist={handleCreatePlaylist}
            onAddPlaylistTrack={handleAddPlaylistTrack}
            onPlayPlaylistFromStart={playPlaylistFromStart}
            onPlayPlaylistTrack={playPlaylistTrack}
            onDeletePlaylist={deletePlaylist}
            onDeletePlaylistTrack={deletePlaylistTrack}
            onPlayHistoryItem={playHistoryItem}
          />

          <section className="order-1 grid gap-3 lg:order-2 xl:grid-cols-[minmax(0,1fr)_320px]">
            <PlayerPanel
              room={room}
              theme={theme}
              strongPanelClass={strongPanelClass}
              inputClass={inputClass}
              iconButtonClass={iconButtonClass}
              linkInput={linkInput}
              saving={saving}
              playerReady={playerReady}
              localVolume={localVolume}
              playerMountRef={playerMountRef}
              onLinkInputChange={setLinkInput}
              onLoadLink={handleLoadLink}
              onSetPlaying={handleSetPlaying}
              onSeek={handleSeek}
              onSync={() => void patchRoom({ positionSeconds: safePlayerTime(playerRef.current, room.positionSeconds) }, "sync")}
              onLocalVolumeChange={(nextVolume) => {
                setLocalVolume(nextVolume);

                try {
                  playerRef.current?.setVolume(nextVolume);
                } catch {
                  // Volume state is committed on release/blur.
                }
              }}
              onCommitVolume={() => commitVolume()}
            />

            <ChatPanel
              viewer={viewer}
              theme={theme}
              panelClass={panelClass}
              inputClass={inputClass}
              iconButtonClass={iconButtonClass}
              messages={visibleMessages}
              chatInput={chatInput}
              chatSaving={chatSaving}
              chatSavesToDb={chatSavesToDb}
              emojiOpen={emojiOpen}
              emojiBursts={emojiBursts}
              quickEmojiPack={quickEmojiPack}
              hasMoreMessages={hasMoreMessages}
              loadingOlderMessages={loadingOlderMessages}
              chatScrollRef={chatScrollRef}
              chatEndRef={chatEndRef}
              onChatInputChange={setChatInput}
              onChatSavesToDbChange={setChatSavesToDb}
              onEmojiOpenChange={setEmojiOpen}
              onEmojiClick={addEmojiToMessage}
              onQuickEmojiClick={handleQuickEmojiClick}
              onSendMessage={handleSendMessage}
              onClearChat={() => void clearChatMessages()}
              onLoadOlderMessages={() => void loadOlderMessages()}
              onChatScroll={handleChatScroll}
            />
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
