"use client";

import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocalStorage } from "@/lib/use-local-storage";
import dynamic from "next/dynamic";
import { useRealtimeServer } from "@/hooks/useRealtimeServer";
import { useRoomVoiceChat } from "@/hooks/useRoomVoiceChat";
import { useDrawingGame } from "@/hooks/useDrawingGame";
import { useSnakeLadderGame } from "@/hooks/useSnakeLadderGame";
import { useLocalMedia } from "@/hooks/useLocalMedia";
import { PlayerPanel, type SubtitleLibraryItem } from "@/components/movie-room/PlayerPanel";
import type { YouTubeSearchResult } from "@/components/movie-room/PlayerPanel";
import { RoomHeader } from "@/components/movie-room/RoomHeader";
import { ScreenEmojiLayer } from "@/components/movie-room/ScreenEmojiLayer";
import { LottieBurstLayer, type LottieBurst } from "@/components/movie-room/LottieBurstLayer";

function SectionLoader({ className }: { className: string }) {
  return (
    <div className={className}>
      <div className="loading-wave" role="img" aria-label="Loading">
        <div className="loading-bar" />
        <div className="loading-bar" />
        <div className="loading-bar" />
        <div className="loading-bar" />
      </div>
    </div>
  );
}

const ChatPanel = dynamic(
  () => import("@/components/movie-room/ChatPanel").then((m) => ({ default: m.ChatPanel })),
  { ssr: false, loading: () => <SectionLoader className="order-2 flex min-h-0 items-center justify-center rounded-2xl border border-white/10 backdrop-blur-xl lg:order-3 lg:h-full" /> }
);
const PlaylistSidebar = dynamic(
  () => import("@/components/movie-room/PlaylistSidebar").then((m) => ({ default: m.PlaylistSidebar })),
  { ssr: false, loading: () => <SectionLoader className="order-3 flex min-h-0 items-center justify-center rounded-2xl border border-white/10 backdrop-blur-xl lg:order-1 lg:h-full" /> }
);
import { cn, getTheme, resolveAccentColor } from "@/components/movie-room/theme";
import { DropdownMenu } from "@/components/movie-room/DropdownMenu";
import { Dices, Paintbrush, Trash2, X as XIcon } from "lucide-react";
import { createPortal } from "react-dom";
import type { EphemeralMediaMessage, PendingRoomMessage, PresenceUser, ScreenEmoji } from "@/components/movie-room/types";
import type { RoomButtonColor, RoomDetails, RoomHistoryItem, RoomMessage, RoomPlaylist, RoomPlaylistTrack, RoomTemporaryItem } from "@/lib/room-schema";
import { extractYouTubeVideoId, getStoredEmbedUrl, getStoredStreamUrl, getYouTubeWatchUrl, normalizeEmbedUrl, resolveStreamUrl, toStoredEmbedUrl, toStoredStreamUrl } from "@/lib/youtube";
import { compressImage } from "@/lib/compress-image";
import { getCachedBgUrl, revokeCachedBgUrl } from "@/lib/bg-cache";

type RoomPatch = Partial<
  Pick<
    RoomDetails,
    | "name"
    | "theme"
    | "buttonColor"
    | "youtubeUrl"
    | "isPlaying"
    | "positionSeconds"
    | "volume"
    | "playlists"
    | "youtubeHistory"
    | "activePlaylistId"
    | "activeTrackIndex"
    | "activeBackgroundUrl"
    | "activeChatBackgroundUrl"
    | "customColor"
    | "customThemeColor"
  >
>;

type PlayerVideoOptions = string | { videoId: string; startSeconds?: number };

interface YouTubePlayer {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setVolume: (volume: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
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
    id?: string | null;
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

// YouTube player states: -1=unstarted, 0=ended, 1=playing, 2=paused, 3=buffering, 5=cued
function safeGetPlayerState(player: YouTubePlayer | null): number {
  try {
    return player?.getPlayerState() ?? -1;
  } catch {
    return -1;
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

function getEmojiProfile() {
  if (typeof window === "undefined") {
    return { compact: false, fragmentCount: 96, projectileScale: 1, fragmentScale: 1, burstCount: 10 };
  }

  const compact = window.matchMedia("(max-width: 640px), (pointer: coarse)").matches;

  return compact
    ? { compact, fragmentCount: 42, projectileScale: 0.68, fragmentScale: 0.78, burstCount: 5 }
    : { compact, fragmentCount: 96, projectileScale: 1, fragmentScale: 1, burstCount: 10 };
}

function mergeMessages(currentMessages: RoomMessage[], nextMessages: RoomMessage[]) {
  const messagesById = new Map<string, RoomMessage>();

  for (const message of [...currentMessages, ...nextMessages]) {
    messagesById.set(message.id, message);
  }

  return Array.from(messagesById.values()).sort((left, right) => left.createdAt.localeCompare(right.createdAt));
}

const quickEmojiPack = [
  "\u{1FA75}",
  "\u2764\uFE0F",
  "\u{1F49B}",
  "\u{1F496}",
  "\u{1F62D}",
  "\u{1F614}",
  "\u{1F498}",
  "\u{1F49E}",
  "\u{1F497}",
  "\u{1F49D}",
  "\u{1F495}",
  "\u{1F60D}",
  "\u{1F970}",
  "\u{1F618}",
  "\u{1F60A}",
  "\u{1F604}",
  "\u{1F601}",
  "\u{1F602}",
  "\u{1F929}",
  "\u2728",
  "\u{1F389}",
  "\u{1F973}",
  "\u{1F31F}",
  "\u{1F60E}",
  "\u{1F60B}",
  "\u{1F60C}",
  "\u{1F917}",
  "\u{1F632}",
  "\u{1F622}",
  "\u{1F972}",
];
const emojiPartyAnimations = ["explode", "zigzag", "fountain", "spiral", "meteor", "rain", "sides", "nova"] as const;
const maxEphemeralMediaBytes = 100 * 1024 * 1024;
const lottieBurstSrcs: string[] = [
  "https://lottie.host/53718bde-7b10-4ccc-b0d7-db30825738cf/r4eQy0NPCf.lottie",
];

type EmojiPartyAnimation = (typeof emojiPartyAnimations)[number];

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
  const initialEmbedUrl = getStoredEmbedUrl(initialRoom.youtubeUrl);
  const initialStreamUrl = getStoredStreamUrl(initialRoom.youtubeUrl);
  // Socket is the sole source of truth for play state. Stale DB isPlaying won't auto-play.
  const [room, setRoom] = useState(() => ({ ...initialRoom, isPlaying: false }));
  const [resolvedBgUrl, setResolvedBgUrl] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<{ displayName: string | null; decoratorEmoji: string | null; avatarUrl: string | null } | null>(null);
  const [roomNameDraft, setRoomNameDraft] = useState(initialRoom.name);
  const [linkInput, setLinkInput] = useState(
    initialEmbedUrl || initialStreamUrl || initialRoom.youtubeUrl || getYouTubeWatchUrl(initialRoom.youtubeVideoId)
  );
  const [youtubeSearchResults, setYoutubeSearchResults] = useState<YouTubeSearchResult[]>([]);
  const [youtubeSearchOpen, setYoutubeSearchOpen] = useState(false);
  const [youtubeSearchLoading, setYoutubeSearchLoading] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [syncLatency, setSyncLatency] = useState<{ ms: number; action: string } | null>(null);
  useEffect(() => {
    if (!syncLatency) return;
    const t = setTimeout(() => setSyncLatency(null), 3000);
    return () => clearTimeout(t);
  }, [syncLatency]);
  const [chatCollapsed, setChatCollapsed] = useLocalStorage("party-time:chat-collapsed", false);
  const [playlistCollapsed, setPlaylistCollapsed] = useLocalStorage("party-time:playlist-collapsed", false);
  const [nightModeType] = useLocalStorage<"dark" | "background" | null>("party-time:night-light", null);
  const [gameMode, setGameMode] = useState(false);
  const [gameJoined, setGameJoined] = useState(false);
  const [gameBannerDismissed, setGameBannerDismissed] = useState(false);
  const [snakeLadderMode, setSnakeLadderMode] = useState(false);
  const gameStartNotifiedRef = useRef(false);
  const gameViewerName = userProfile?.displayName ?? viewer?.name ?? viewer?.email?.split("@")[0] ?? "Player";
  // Only connect the game socket when there are 2+ people in the room (eligible to play).
  // This avoids loading game server resources when a user is alone.
  const [gameSocketReady, setGameSocketReady] = useState(false);
  const game = useDrawingGame({ roomId: room.id, viewerName: gameViewerName, viewerAvatar: userProfile?.avatarUrl, enabled: gameSocketReady || gameMode || gameJoined, joined: gameJoined });
  const snakeLadder = useSnakeLadderGame({
    roomId: room.id,
    viewerName: gameViewerName,
    viewerAvatar: userProfile?.avatarUrl,
    viewerId: viewer?.id,
    enabled: gameSocketReady || snakeLadderMode,
    joined: snakeLadderMode,
  });
  const [, setPlayerReady] = useState(false);
  const [localVolume, setLocalVolume] = useState(() => {
    try {
      const stored = localStorage.getItem("party-time:volume");
      if (stored !== null) {
        const parsed = Number(stored);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) return parsed;
      }
    } catch { }
    return initialRoom.volume;
  });
  const localVolumeRef = useRef(localVolume);
  localVolumeRef.current = localVolume;
  const [playerCurrentTime, setPlayerCurrentTime] = useState(0);
  const [playerDuration, setPlayerDuration] = useState(0);
  const [activeMediaItem, setActiveMediaItem] = useState<{ dataUrl: string; mimeType: string } | null>(null);
  const [error, setError] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const pendingThemePatchRef = useRef<RoomPatch | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{ message: string; onConfirm: () => void; pos: { top: number; left: number } } | null>(null);

  function showConfirm(message: string, onConfirm: () => void) {
    setPendingConfirm({
      message,
      onConfirm,
      pos: { top: Math.round(window.innerHeight * 0.3), left: Math.max(8, Math.round(window.innerWidth / 2 - 128)) },
    });
  }
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [selectedPlaylistId, setSelectedPlaylistId] = useState(initialRoom.playlists[0]?.id ?? "");
  const [expandedPlaylistId, setExpandedPlaylistId] = useLocalStorage("party-time:expanded-playlist", initialRoom.playlists[0]?.id ?? "");
  const [playlistTrackInput, setPlaylistTrackInput] = useState("");
  const [chatMessages, setChatMessages] = useState<RoomMessage[]>(initialRoom.messages.slice(-30));
  const [pendingChatMessages, setPendingChatMessages] = useState<PendingRoomMessage[]>([]);
  const [localNotices, setLocalNotices] = useState<PendingRoomMessage[]>([]);
  const [hiddenNoticesBefore, setHiddenNoticesBefore] = useState<string | null>(null);
  const [pendingMediaMessages, setPendingMediaMessages] = useState<EphemeralMediaMessage[]>([]);
  // If the server returned a full page of 40 messages, there are likely more in the DB.
  // Server fetches 31; if length > 30 there are older messages in the DB.
  const [hasMoreMessages, setHasMoreMessages] = useState(initialRoom.messages.length > 30);
  const [loadingOlderMessages, setLoadingOlderMessages] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [emojiBursts, setEmojiBursts] = useState<Array<{ id: string; emoji: string; left: number; top: number }>>([]);
  const [screenEmojis, setScreenEmojis] = useState<ScreenEmoji[]>([]);
  const [lottieBursts, setLottieBursts] = useState<LottieBurst[]>([]);
  const [cookiePromptOpen, setCookiePromptOpen] = useState(false);
  const [clearingMedia, setClearingMedia] = useState(false);
  const playerMountRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YouTubePlayer | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const loadedVideoIdRef = useRef("");
  const suppressPlayerEventsRef = useRef(false);
  const pendingPlayRef = useRef(false);
  const lastYTStateRef = useRef(-1); // tracks previous YouTube player state to detect buffering-induced PAUSED
  const ytSeekDetectRef = useRef<{ time: number; ts: number } | null>(null); // for polling-based YouTube UI seek detection
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [subtitleLibrary, setSubtitleLibrary] = useState<SubtitleLibraryItem[]>([]);
  const roomRef = useRef(initialRoom);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const autoAdvanceRef = useRef("");
  const [playlistMode] = useLocalStorage<"sequential" | "loop-playlist" | "once">("party-time:playlist-mode", "sequential");
  const playlistModeRef = useRef(playlistMode);
  playlistModeRef.current = playlistMode;
  const chatShouldStickRef = useRef(true);
  const initialChatScrollRef = useRef(false);
  const chatSendQueueRef = useRef(Promise.resolve());
  const canceledMediaIdsRef = useRef(new Set<string>());
  const seenTemporaryItemIdsRef = useRef(new Set(initialRoom.temporaryItems.map((item) => item.id)));
  const latestTemporaryItemTimeRef = useRef(
    initialRoom.temporaryItems.reduce((latest, item) => (item.createdAt > latest ? item.createdAt : latest), "")
  );
  const temporaryItemsRevisionRef = useRef(initialRoom.temporaryItemsRevision);
  const typingThrottleRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevOnlineCountRef = useRef<number | null>(null);
  const botRefillFiredRef = useRef(false);
  // Ref so handleRoomSync (defined before launchEmojiParty) can call it without a forward reference
  const launchEmojiPartyRef = useRef<(emoji: string) => void>(() => {});
  // After a local seek/play/pause, SSE room updates may carry a stale positionSeconds
  // (because another Firebase write raced in before the seek was persisted). Suppress
  // position overrides from SSE for 3 seconds after any local playback action.
  const seekSuppressUntilRef = useRef(0);
  const voiceSignalHandlerRef = useRef<(payload: Record<string, unknown>) => void>(() => {});
  const localMediaSignalHandlerRef = useRef<(payload: Record<string, unknown>) => void>(() => {});
  const localMediaSyncHandlerRef = useRef<(syncType: string, payload: Record<string, unknown>) => void>(() => {});
  // Forward ref so handleRoomSync (defined before sendRoomSync) can respond to sync-request
  const sendRoomSyncRef = useRef<(syncType: string, payload: Record<string, unknown>) => void>(() => {});

  const handleRoomSync = useCallback((syncType: string, payload: Record<string, unknown>) => {
    if (syncType.startsWith("media:")) {
      localMediaSyncHandlerRef.current(syncType, payload);
      return;
    }
    if (syncType === "subtitle-library" && Array.isArray(payload.items)) {
      const nextItems = (payload.items as SubtitleLibraryItem[]).filter(
        (item): item is SubtitleLibraryItem => Boolean(item && typeof item === "object" && typeof item.id === "string" && typeof item.name === "string" && Array.isArray(item.cues))
      );
      setSubtitleLibrary(nextItems);
      return;
    }
    // Chat message from another client — show instantly.
    // The sender broadcasts twice: first with a local:xxx id (instant), then with the real DB id
    // (+ replacesId hint) after the POST confirms. We swap the local copy for the real one.
    if (syncType === "chat-message") {
      const id = typeof payload.id === "string" ? payload.id : "";
      const text = typeof payload.text === "string" ? payload.text : "";
      const authorName = typeof payload.authorName === "string" ? payload.authorName : "";
      const authorEmail = typeof payload.authorEmail === "string" ? payload.authorEmail : null;
      const createdAt = typeof payload.createdAt === "string" ? payload.createdAt : new Date().toISOString();
      const replacesId = typeof payload.replacesId === "string" ? payload.replacesId : null;
      if (id && text) {
        setChatMessages(prev => {
          const base = replacesId ? prev.filter(m => m.id !== replacesId) : prev;
          return mergeMessages(base, [{ id, authorName, authorEmail, text, createdAt, reactions: [] }]);
        });
      }
      return;
    }
    // Emoji burst from another client
    if (syncType === "emoji-burst" && typeof payload.emoji === "string") {
      if (payload.authorEmail !== viewer?.email) launchEmojiPartyRef.current(payload.emoji);
      return;
    }
    // Message reaction from another client â€" optimistic update
    if (syncType === "chat-reaction") {
      const messageId = typeof payload.messageId === "string" ? payload.messageId : "";
      const emoji = typeof payload.emoji === "string" ? payload.emoji : "";
      const remove = payload.remove === true;
      const authorName = typeof payload.authorName === "string" ? payload.authorName : "";
      const authorEmail = typeof payload.authorEmail === "string" ? payload.authorEmail : null;
      if (messageId && emoji) {
        setChatMessages(prev => prev.map(msg => {
          if (msg.id !== messageId) return msg;
          let reactions = [...msg.reactions];
          if (remove) {
            reactions = reactions.filter(r => !(r.emoji === emoji && r.authorEmail === authorEmail));
          } else if (!reactions.some(r => r.emoji === emoji && r.authorEmail === authorEmail)) {
            reactions = [...reactions, { id: makeLocalId("r"), emoji, authorName, authorEmail, createdAt: new Date().toISOString() }];
          }
          return { ...msg, reactions };
        }));
      }
      return;
    }
    // Temporary-item reaction from another client â€" optimistic update
    if (syncType === "temp-reaction") {
      const itemId = typeof payload.itemId === "string" ? payload.itemId : "";
      const emoji = typeof payload.emoji === "string" ? payload.emoji : "";
      const remove = payload.remove === true;
      const authorName = typeof payload.authorName === "string" ? payload.authorName : "";
      const authorEmail = typeof payload.authorEmail === "string" ? payload.authorEmail : null;
      if (itemId && emoji) {
        setRoom(prev => ({
          ...prev,
          temporaryItems: prev.temporaryItems.map(item => {
            if (item.id !== itemId || item.kind !== "media") return item;
            let reactions = [...item.reactions];
            if (remove) {
              reactions = reactions.filter(r => !(r.emoji === emoji && r.authorEmail === authorEmail));
            } else if (!reactions.some(r => r.emoji === emoji && r.authorEmail === authorEmail)) {
              reactions = [...reactions, { id: makeLocalId("r"), emoji, authorName, authorEmail, createdAt: new Date().toISOString() }];
            }
            return { ...item, reactions };
          }),
        }));
      }
      return;
    }
    // Non-admin requesting sync from admin — admin reads position and broadcasts admin-sync-push
    if (syncType === "sync-request") {
      if (viewer?.id && viewer.id === roomRef.current.ownerId) {
        const positionSeconds = safePlayerTime(playerRef.current, roomRef.current.positionSeconds);
        sendRoomSyncRef.current("admin-sync-push", {
          positionSeconds,
          isPlaying: roomRef.current.isPlaying,
          sentAtMs: Date.now(),
        });
      }
      return;
    }
    // Admin's authoritative position pushed to all — seekTo with latency compensation, no play/pause
    if (syncType === "admin-sync-push" && typeof payload.positionSeconds === "number") {
      const sentAtMs = typeof payload.sentAtMs === "number" ? payload.sentAtMs : Date.now();
      const compensatedPos = payload.positionSeconds + (Date.now() - sentAtMs) / 1000;
      seekSuppressUntilRef.current = Date.now() + 3000;
      suppressPlayerEventsRef.current = true;
      try { playerRef.current?.seekTo(compensatedPos, true); } catch {}
      if (videoRef.current) videoRef.current.currentTime = compensatedPos;
      window.setTimeout(() => { suppressPlayerEventsRef.current = false; }, 800);
      setPlayerCurrentTime(compensatedPos);
      setRoom(prev => ({ ...prev, positionSeconds: compensatedPos, updatedAt: new Date().toISOString() }));
      return;
    }
    // Playback sync — suppress SSE position overrides for 3s after any position change
    // so a stale Firebase snapshot can't snap back a position we just set.
    if (syncType === "play" || syncType === "pause" || syncType === "seek" || syncType === "join-state") {
      seekSuppressUntilRef.current = Date.now() + 3000;
    }
    // Seek: bypass drift-gated applyRoomToPlayer — apply directly to player/video instantly.
    // Skip the player seek if suppressPlayerEventsRef is already true — that means our own local
    // seek is still in flight and the server is just echoing it back; re-seeking would cause a
    // redundant buffer cycle. Still update the displayed time either way.
    if (syncType === "seek" && typeof payload.positionSeconds === "number") {
      const pos = payload.positionSeconds;
      if (!suppressPlayerEventsRef.current) {
        suppressPlayerEventsRef.current = true;
        // Do NOT reset lastYTStateRef here — we need it to track BUFFERING(3) during the
        // suppress window so the post-buffering PAUSED(2) is correctly ignored and does not
        // broadcast a false pause to all clients.
        try { playerRef.current?.seekTo(pos, true); } catch {}
        if (videoRef.current) videoRef.current.currentTime = pos;
        window.setTimeout(() => { suppressPlayerEventsRef.current = false; }, 800);
      }
      setPlayerCurrentTime(pos);
    }
    setRoom(prev => {
      const pos = typeof payload.positionSeconds === "number" ? payload.positionSeconds : prev.positionSeconds;
      const now = new Date().toISOString();
      if (syncType === "play") return { ...prev, isPlaying: true, positionSeconds: pos, updatedAt: now };
      if (syncType === "pause") return { ...prev, isPlaying: false, positionSeconds: pos };
      if (syncType === "seek") return { ...prev, positionSeconds: pos, updatedAt: now };
      if (syncType === "join-state") {
        const isPlaying = typeof payload.isPlaying === "boolean" ? payload.isPlaying : prev.isPlaying;
        const posAtUpdate = typeof payload.positionAtUpdate === "number" ? payload.positionAtUpdate : prev.positionSeconds;
        const updatedAtMs = typeof payload.updatedAtMs === "number" ? payload.updatedAtMs : Date.now();
        const elapsed = isPlaying ? (Date.now() - updatedAtMs) / 1000 : 0;
        return { ...prev, isPlaying, positionSeconds: Math.max(0, posAtUpdate + elapsed), updatedAt: now };
      }
      if (syncType === "stream-navigate" && typeof payload.youtubeUrl === "string") {
        return { ...prev, youtubeUrl: payload.youtubeUrl, youtubeVideoId: "", isPlaying: false, positionSeconds: 0 };
      }
      return prev;
    });
  }, [viewer?.email, viewer?.id]);

  const handleRoomJoinState = useCallback((state: { isPlaying: boolean; positionAtUpdate: number; updatedAtMs: number }) => {
    const elapsedSec = state.isPlaying ? (Date.now() - state.updatedAtMs) / 1000 : 0;
    const livePos = Math.max(0, state.positionAtUpdate + elapsedSec);
    setRoom(prev => ({ ...prev, isPlaying: state.isPlaying, positionSeconds: livePos, updatedAt: new Date().toISOString() }));
  }, []);

  const { onlineUsers: wsOnlineUsers, typingUsers, sendTyping, sendStopTyping, sendRoomSync, sendVoiceSignal, sendLocalMediaSignal } = useRealtimeServer({
    roomId,
    userId: viewer?.id ?? null,
    name: userProfile?.displayName ?? viewer?.name ?? null,
    email: viewer?.email ?? null,
    avatarUrl: userProfile?.avatarUrl ?? null,
    onRoomSync: handleRoomSync,
    onRoomJoinState: handleRoomJoinState,
    onVoiceSignal: (payload) => voiceSignalHandlerRef.current(payload),
    onLocalMediaSignal: (payload) => localMediaSignalHandlerRef.current(payload),
  });
  sendRoomSyncRef.current = sendRoomSync;

  const handleSubtitleLibraryChange = useCallback(
    (items: SubtitleLibraryItem[]) => {
      setSubtitleLibrary(items);
      sendRoomSync("subtitle-library", { items });
    },
    [sendRoomSync]
  );

  const effectiveOnlineUsers: PresenceUser[] = useMemo(() => {
    const mapped = wsOnlineUsers.map((u) => {
      if (viewer?.id && u.userId === viewer.id) {
        return {
          id: u.userId,
          name: userProfile?.displayName ?? viewer.name ?? u.name,
          email: u.email,
          avatarUrl: userProfile?.avatarUrl ?? u.avatarUrl,
        };
      }
      return { id: u.userId, name: u.name, email: u.email, avatarUrl: u.avatarUrl };
    });

    // While WS is still connecting, show the current user so the presence bar isn't empty
    if (viewer?.id && !mapped.some((u) => u.id === viewer.id)) {
      return [
        {
          id: viewer.id,
          name: userProfile?.displayName ?? viewer.name ?? "Guest",
          email: viewer.email ?? null,
          avatarUrl: userProfile?.avatarUrl ?? null,
        },
        ...mapped,
      ];
    }

    return mapped;
  }, [wsOnlineUsers, viewer?.id, viewer?.name, viewer?.email, userProfile]);
  const avatarsByEmail = useMemo(
    () =>
      Object.fromEntries(
        effectiveOnlineUsers
          .filter((u) => u.email && u.avatarUrl)
          .map((u) => [u.email!, u.avatarUrl!])
      ),
    [effectiveOnlineUsers]
  );
  const onlineCount = effectiveOnlineUsers.length;
  const isRoomOwner = !!viewer?.id && room.ownerId === viewer.id;
  const voiceChat = useRoomVoiceChat({
    roomId,
    currentUserId: viewer?.id ?? null,
    users: effectiveOnlineUsers,
    sendVoiceSignal,
  });
  useEffect(() => {
    voiceSignalHandlerRef.current = voiceChat.handleVoiceSignal;
  }, [voiceChat.handleVoiceSignal]);

  const localMedia = useLocalMedia({
    currentUserId: viewer?.id ?? null,
    currentUserName: userProfile?.displayName ?? viewer?.name ?? viewer?.email?.split("@")[0] ?? "Host",
    users: effectiveOnlineUsers,
    canHost: isRoomOwner,
    sendSignal: sendLocalMediaSignal,
    sendSync: sendRoomSync,
  });
  useEffect(() => {
    localMediaSignalHandlerRef.current = localMedia.handleSignal;
  }, [localMedia.handleSignal]);
  useEffect(() => {
    localMediaSyncHandlerRef.current = localMedia.handleSync;
  }, [localMedia.handleSync]);

  // Enable game socket only once a second player joins — avoids loading game
  // server resources when the user is alone in the room.
  useEffect(() => {
    if (effectiveOnlineUsers.length < 2) return;
    const t = setTimeout(() => setGameSocketReady(true), 1000);
    return () => clearTimeout(t);
  }, [effectiveOnlineUsers.length]);

  const knownUsersRef = useRef<Map<string, string> | null>(null); // userId -> name
  useEffect(() => {
    if (effectiveOnlineUsers.length === 0) return;

    const currentMap = new Map(effectiveOnlineUsers.map((u) => [u.id, u.name]));

    if (knownUsersRef.current === null) {
      knownUsersRef.current = currentMap;
      return;
    }

    const notices: PendingRoomMessage[] = [];
    const ts = new Date().toISOString();

    for (const u of effectiveOnlineUsers) {
      if (!knownUsersRef.current.has(u.id) && u.id !== viewer?.id) {
        const name = u.name || "Someone";
        notices.push({
          id: makeLocalId(`local-notice-join-${u.id}`),
          authorName: "Room",
          authorEmail: null,
          text: `${name} joined the room`,
          createdAt: ts,
          reactions: [],
          deliveryStatus: "sending",
        });
      }
    }

    for (const [prevId, prevName] of knownUsersRef.current) {
      if (!currentMap.has(prevId) && prevId !== viewer?.id) {
        notices.push({
          id: makeLocalId(`local-notice-leave-${prevId}`),
          authorName: "Room",
          authorEmail: null,
          text: `${prevName || "Someone"} left the room`,
          createdAt: ts,
          reactions: [],
          deliveryStatus: "sending",
        });
      }
    }

    if (notices.length > 0) setLocalNotices((prev) => [...prev, ...notices]);

    knownUsersRef.current = currentMap;
  }, [effectiveOnlineUsers, viewer?.id, room.name]);

  useEffect(() => {
    if (!game.gameStarted) {
      gameStartNotifiedRef.current = false;
      setGameBannerDismissed(false);
      return;
    }
    if (gameStartNotifiedRef.current || gameJoined) return;
    gameStartNotifiedRef.current = true;
    setGameBannerDismissed(false);
    setLocalNotices((prev) => [
      ...prev,
      {
        id: makeLocalId("local-notice-game-start"),
        authorName: "Room",
        authorEmail: null,
        text: "A drawing game has started! Tap \"Join game\" to play.",
        createdAt: new Date().toISOString(),
        reactions: [] as [],
        deliveryStatus: "sending" as const,
      },
    ]);
  }, [game.gameStarted, gameJoined]);

  useEffect(() => {
    if (game.gameInvite) setGameBannerDismissed(false);
  }, [game.gameInvite]);

  // Resolve activeBackgroundUrl to a cached blob URL so it loads instantly on revisit.
  useEffect(() => {
    const url = room.activeBackgroundUrl;
    if (!url) { setResolvedBgUrl(null); return; }
    let cancelled = false;
    getCachedBgUrl(url).then((resolved) => {
      if (!cancelled) setResolvedBgUrl(resolved);
    });
    return () => { cancelled = true; };
  }, [room.activeBackgroundUrl]);

  // Revoke object URLs on unmount to free memory.
  useEffect(() => () => {
    if (room.activeBackgroundUrl) revokeCachedBgUrl(room.activeBackgroundUrl);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTypingStart = useCallback(() => {
    if (typingThrottleRef.current) return;
    sendTyping();
    typingThrottleRef.current = setTimeout(() => { typingThrottleRef.current = null; }, 3000);
  }, [sendTyping]);

  const handleTypingStop = useCallback(() => {
    if (typingThrottleRef.current) {
      clearTimeout(typingThrottleRef.current);
      typingThrottleRef.current = null;
    }
    sendStopTyping();
  }, [sendStopTyping]);

  const theme = useMemo(() => getTheme(room.theme, room.buttonColor), [room.theme, room.buttonColor]);
  const accentColor = resolveAccentColor(theme, room.buttonColor, room.customColor);

  const panelClass = cn("rounded-2xl border", theme.panel);
  const strongPanelClass = cn("rounded-2xl border", theme.panelStrong);
  const inputClass = cn(
    "min-h-10 rounded-xl border px-3 py-1.5 text-sm outline-none transition focus:ring-2",
    theme.input,
    theme.focus
  );
  // Button-size preference — start with "md" to match SSR, hydrate from localStorage after mount
  const [buttonSize, setButtonSize] = useState<"sm" | "md" | "lg">("md");
  useEffect(() => {
    try {
      const stored = localStorage.getItem("party-time:btn-size") as "sm" | "md" | "lg" | null;
      if (stored === "sm" || stored === "lg") setButtonSize(stored);
    } catch {}
  }, []);
  const handleButtonSizeChange = (s: "sm" | "md" | "lg") => {
    setButtonSize(s);
    try { localStorage.setItem("party-time:btn-size", s); } catch {}
  };

  const btnDims: Record<"sm" | "md" | "lg", string> = {
    sm: "h-7 w-7 rounded-lg [&>svg]:h-3.5 [&>svg]:w-3.5",
    md: "h-9 w-9 rounded-xl [&>svg]:h-4 [&>svg]:w-4",
    lg: "h-11 w-11 rounded-2xl [&>svg]:h-5 [&>svg]:w-5",
  };

  const iconButtonClass = cn(
    "inline-flex min-h-0 shrink-0 items-center justify-center border p-0",
    "transition-all duration-150 ease-out",
    "hover:-translate-y-px hover:shadow-sm",
    "disabled:cursor-not-allowed disabled:opacity-50 [&>svg]:shrink-0",
    btnDims[buttonSize],
    theme.softButton
  );

  const visibleMessages = useMemo(
    () =>
      [...chatMessages, ...pendingChatMessages, ...localNotices]
        .filter((m) => {
          if (!hiddenNoticesBefore) return true;
          const isNotice = m.authorName === "Room" && m.authorEmail === null;
          return !(isNotice && m.createdAt <= hiddenNoticesBefore);
        })
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [chatMessages, pendingChatMessages, localNotices, hiddenNoticesBefore]
  );
  const mediaMessages = useMemo(
    () => room.temporaryItems.filter((item): item is Extract<RoomTemporaryItem, { kind: "media" }> => item.kind === "media"),
    [room.temporaryItems]
  );
  const selectedPlaylist = useMemo(
    () => room.playlists.find((playlist) => playlist.id === selectedPlaylistId) ?? room.playlists[0] ?? null,
    [room.playlists, selectedPlaylistId]
  );
  const expandedPlaylist = useMemo(
    () => room.playlists.find((playlist) => playlist.id === expandedPlaylistId) ?? null,
    [expandedPlaylistId, room.playlists]
  );
  const embedUrl = getStoredEmbedUrl(room.youtubeUrl);
  const streamRawUrl = getStoredStreamUrl(room.youtubeUrl);
  const streamInfo = streamRawUrl ? resolveStreamUrl(streamRawUrl) : null;
  const streamEmbedUrl = streamInfo && ["vimeo", "dailymotion", "twitch"].includes(streamInfo.type) ? streamInfo.resolvedUrl : "";
  const streamVideoUrl = streamInfo?.type === "direct-video" ? streamInfo.resolvedUrl : "";
  const streamExternalUrl = streamInfo?.type === "iframe" ? streamRawUrl : "";
  const activeEmbedUrl = embedUrl || streamEmbedUrl;
  const currentPlayableUrl = activeEmbedUrl || streamRawUrl || room.youtubeUrl || getYouTubeWatchUrl(room.youtubeVideoId);

  useEffect(() => {
    const query = linkInput.trim();

    if (query.length < 2 || extractYouTubeVideoId(query)) {
      setYoutubeSearchResults([]);
      setYoutubeSearchLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setYoutubeSearchLoading(true);
      try {
        const params = new URLSearchParams({ q: query, limit: "6" });
        const response = await fetch(`/api/youtube-search?${params.toString()}`, { signal: controller.signal });
        const data = (await response.json().catch(() => ({}))) as { results?: YouTubeSearchResult[] };

        if (!controller.signal.aborted) {
          setYoutubeSearchResults(data.results ?? []);
          setYoutubeSearchOpen(true);
        }
      } catch {
        if (!controller.signal.aborted) setYoutubeSearchResults([]);
      } finally {
        if (!controller.signal.aborted) setYoutubeSearchLoading(false);
      }
    }, 350);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [linkInput]);

  const destroyYouTubePlayer = useCallback(() => {
    try {
      playerRef.current?.destroy();
    } catch {
      // The YouTube iframe API can throw during rapid mount swaps.
    }

    playerRef.current = null;
    loadedVideoIdRef.current = "";
    setPlayerReady(false);
  }, []);

  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  useEffect(() => {
    setRoomNameDraft(room.name);
  }, [room.name]);

  useEffect(() => {
    fetch("/api/profile")
      .then((r) => r.json())
      .then((data: { profile?: { displayName: string | null; decoratorEmoji: string | null; avatarUrl: string | null } }) => {
        if (data.profile) setUserProfile(data.profile);
      })
      .catch(() => { });
  }, []);

  useEffect(() => {
    const streamRawUrl = getStoredStreamUrl(room.youtubeUrl);
    setLinkInput(embedUrl || streamRawUrl || room.youtubeUrl || getYouTubeWatchUrl(room.youtubeVideoId));
  }, [embedUrl, room.youtubeUrl, room.youtubeVideoId]);

  useEffect(() => {
    if ((activeEmbedUrl || streamVideoUrl) && playerRef.current) {
      destroyYouTubePlayer();
    }
  }, [destroyYouTubePlayer, activeEmbedUrl, streamVideoUrl]);

  useEffect(() => {
    setPlaylistTrackInput((currentValue) => (currentValue.trim() || !currentPlayableUrl ? currentValue : currentPlayableUrl));
  }, [currentPlayableUrl]);


  useEffect(() => {
    const val = document.cookie.match(/(?:^|;\s*)party-time-alerts=([^;]*)/)?.[1];
    if (!val) setCookiePromptOpen(true);
  }, []);

  useEffect(() => {
    if (!error) return;
    const id = setTimeout(() => setError(""), 3000);
    return () => clearTimeout(id);
  }, [error]);

  useEffect(() => {
    const scrollElement = chatScrollRef.current;

    if (!scrollElement) {
      return;
    }

    if (!initialChatScrollRef.current) {
      scrollElement.scrollTop = scrollElement.scrollHeight;
      initialChatScrollRef.current = true;
    } else if (chatShouldStickRef.current) {
      scrollElement.scrollTop = scrollElement.scrollHeight;
    }
  }, [chatMessages.length, pendingChatMessages.length, localNotices.length, pendingMediaMessages.length]);

  useEffect(() => {
    if (!room.playlists.length) {
      setSelectedPlaylistId("");
      setExpandedPlaylistId("");
      return;
    }

    if (!room.playlists.some((playlist) => playlist.id === selectedPlaylistId)) {
      setSelectedPlaylistId(room.playlists[0].id);
    }

    if (expandedPlaylistId && !room.playlists.some((playlist) => playlist.id === expandedPlaylistId)) {
      setExpandedPlaylistId(room.playlists[0].id);
    }
  }, [expandedPlaylistId, room.playlists, selectedPlaylistId, setExpandedPlaylistId]);

  const launchEmojiParty = useCallback((emoji: string) => {
    const partyId = makeLocalId("party");
    const animation: EmojiPartyAnimation = emojiPartyAnimations[Math.floor(Math.random() * emojiPartyAnimations.length)];
    const emojiProfile = getEmojiProfile();
    const burstCenterLeft = animation === "meteor" ? 52 : 50;
    const burstCenterTop = animation === "meteor" ? 18 : animation === "fountain" ? 76 : animation === "rain" ? 12 : 50;

    // Lottie burst at the projectile launch origin
    if (lottieBurstSrcs.length > 0) {
      const src = lottieBurstSrcs[Math.floor(Math.random() * lottieBurstSrcs.length)];
      const burstId = `${partyId}-lottie`;
      const originTop = animation === "explode" ? 78 : burstCenterTop;
      setLottieBursts((prev) => [...prev.slice(-8), { id: burstId, src, left: burstCenterLeft, top: originTop, size: 220 }]);
      window.setTimeout(() => {
        setLottieBursts((prev) => prev.filter((b) => b.id !== burstId));
      }, 2000);
    }
    const projectile = {
      id: `${partyId}-projectile`,
      emoji,
      left: burstCenterLeft,
      top: animation === "explode" ? 18 : animation === "rain" ? 12 : burstCenterTop,
      startLeft: burstCenterLeft,
      startTop: animation === "explode" ? 78 : animation === "rain" ? -6 : burstCenterTop,
      variant: "projectile" as const,
      animation,
      delay: 0,
      duration: animation === "explode" ? 1.15 : animation === "rain" ? 1.9 : 1.35,
      size: (animation === "meteor" ? 76 : animation === "nova" ? 108 : 92) * emojiProfile.projectileScale,
      drift: 0,
      spin: 0,
    };
    const buildFragment = (index: number): ScreenEmoji => {
      const isHero = index % 8 === 0;
      const angle = (index / 96) * Math.PI * 2;
      const ring = index % 3;
      const wave = index % 2 === 0 ? 1 : -1;
      const baseSize = (isHero ? 34 + Math.random() * 26 : 17 + Math.random() * 18) * emojiProfile.fragmentScale;

      if (animation === "explode") {
        return {
          id: `${partyId}-${index}`,
          emoji,
          left: Math.max(4, Math.min(96, 50 + Math.cos(angle) * (20 + Math.random() * 44))),
          top: Math.max(4, Math.min(76, 24 + Math.sin(angle) * (16 + Math.random() * 36))),
          startLeft: burstCenterLeft,
          startTop: 18,
          variant: "fragment",
          animation,
          delay: 0.82 + Math.random() * 0.18,
          duration: 2.4 + Math.random() * 1.1,
          size: baseSize,
          drift: Math.cos(angle) * (80 + Math.random() * 140),
          spin: -180 + Math.random() * 360,
        };
      }

      if (animation === "fountain") {
        return {
          id: `${partyId}-${index}`,
          emoji,
          left: 8 + Math.random() * 84,
          top: 6 + Math.random() * 54,
          startLeft: 50 + (Math.random() - 0.5) * 10,
          startTop: 82,
          variant: "fragment",
          animation,
          delay: 0.2 + Math.random() * 0.42,
          duration: 2.9 + Math.random() * 1.2,
          size: baseSize,
          drift: -120 + Math.random() * 240,
          spin: -180 + Math.random() * 360,
        };
      }

      if (animation === "spiral") {
        return {
          id: `${partyId}-${index}`,
          emoji,
          left: 50 + Math.cos(angle) * (8 + ring * 12 + Math.random() * 16),
          top: 48 + Math.sin(angle) * (8 + ring * 10 + Math.random() * 14),
          startLeft: burstCenterLeft,
          startTop: burstCenterTop,
          variant: "fragment",
          animation,
          delay: 0.44 + index * 0.006,
          duration: 2.7 + Math.random() * 1.1,
          size: baseSize,
          drift: 72 + ring * 34,
          spin: 220 + Math.random() * 320,
        };
      }

      if (animation === "meteor") {
        return {
          id: `${partyId}-${index}`,
          emoji,
          left: 2 + Math.random() * 96,
          top: 20 + Math.random() * 76,
          startLeft: 82 + Math.random() * 22,
          startTop: -10 - Math.random() * 24,
          variant: "fragment",
          animation,
          delay: 0.22 + Math.random() * 0.72,
          duration: 1.9 + Math.random() * 0.95,
          size: baseSize,
          drift: -90 + Math.random() * 180,
          spin: -130 + Math.random() * 260,
        };
      }

      // Rain: emojis drop from above the screen across the full width
      if (animation === "rain") {
        return {
          id: `${partyId}-${index}`,
          emoji,
          left: 2 + Math.random() * 96,
          top: 15 + Math.random() * 50,
          startLeft: 2 + Math.random() * 96,
          startTop: -10 - Math.random() * 18,
          variant: "fragment",
          animation,
          delay: Math.random() * 1.9,
          duration: 1.6 + Math.random() * 1.4,
          size: baseSize * 0.9,
          drift: -40 + Math.random() * 80,
          spin: -150 + Math.random() * 300,
        };
      }

      // Sides: each emoji shoots in from a random screen edge
      if (animation === "sides") {
        const edge = index % 4; // cycle through all 4 edges evenly
        let sl: number, st: number, el: number, et: number;
        if (edge === 0) {        // from left
          sl = -10; st = 5 + Math.random() * 90;
          el = 12 + Math.random() * 52; et = Math.max(3, Math.min(94, st + (-28 + Math.random() * 56)));
        } else if (edge === 1) { // from right
          sl = 110; st = 5 + Math.random() * 90;
          el = 36 + Math.random() * 52; et = Math.max(3, Math.min(94, st + (-28 + Math.random() * 56)));
        } else if (edge === 2) { // from top
          st = -10; sl = 5 + Math.random() * 90;
          et = 12 + Math.random() * 50; el = Math.max(3, Math.min(96, sl + (-28 + Math.random() * 56)));
        } else {                 // from bottom
          st = 110; sl = 5 + Math.random() * 90;
          et = 38 + Math.random() * 50; el = Math.max(3, Math.min(96, sl + (-28 + Math.random() * 56)));
        }
        return {
          id: `${partyId}-${index}`,
          emoji,
          left: el,
          top: et,
          startLeft: sl,
          startTop: st,
          variant: "fragment",
          animation,
          delay: 0.04 + Math.random() * 0.55,
          duration: 2.3 + Math.random() * 1.2,
          size: baseSize,
          drift: -80 + Math.random() * 160,
          spin: -250 + Math.random() * 500,
        };
      }

      // Nova: concentric rings radiate outward from dead center
      if (animation === "nova") {
        const ring = Math.floor(index / 12) % 3;
        const angleShift = ring * (Math.PI / 12);
        const rx = 26 + ring * 17 + Math.random() * 10;
        const ry = 22 + ring * 14 + Math.random() * 8;
        return {
          id: `${partyId}-${index}`,
          emoji,
          left: Math.max(3, Math.min(95, 50 + Math.cos(angle + angleShift) * rx)),
          top: Math.max(3, Math.min(93, 50 + Math.sin(angle + angleShift) * ry)),
          startLeft: 50,
          startTop: 50,
          variant: "fragment",
          animation,
          delay: ring * 0.11 + Math.random() * 0.08,
          duration: 2.4 + Math.random() * 1.1,
          size: baseSize * (ring === 0 ? 1.2 : ring === 1 ? 1.0 : 0.78),
          drift: Math.cos(angle + angleShift) * (28 + Math.random() * 52),
          spin: -220 + Math.random() * 440,
        };
      }

      return {
        id: `${partyId}-${index}`,
        emoji,
        left: 3 + Math.random() * 94,
        top: 4 + Math.random() * 88,
        startLeft: burstCenterLeft,
        startTop: burstCenterTop,
        variant: "fragment",
        animation,
        delay: 1.04 + Math.random() * 0.24,
        duration: 2.7 + Math.random() * 1.5,
        size: baseSize,
        drift: wave * (48 + Math.random() * 132),
        spin: -120 + Math.random() * 240,
      };
    };
    const fragmentCount =
      animation === "meteor" ? Math.max(36, Math.round(emojiProfile.fragmentCount * 0.86)) :
      animation === "rain"   ? Math.round(emojiProfile.fragmentCount * 1.4) :  // dense rain needs more
      animation === "sides"  ? Math.round(emojiProfile.fragmentCount * 0.92) :
      emojiProfile.fragmentCount;
    const icons = Array.from({ length: fragmentCount }, (_, index) => buildFragment(index));

    // Add a few quick pop bursts to amplify the effect
    const burstIds = Array.from({ length: emojiProfile.burstCount }, () => ({
      id: makeLocalId("emoji"),
      emoji,
      left: 8 + Math.random() * 84,
      top: 10 + Math.random() * 75,
    }));
    setEmojiBursts((currentBursts) => [...currentBursts.slice(-12), ...burstIds]);
    window.setTimeout(() => {
      setEmojiBursts((currentBursts) => currentBursts.filter((b) => !burstIds.find((bb) => bb.id === b.id)));
    }, 1400);

    setScreenEmojis((currentIcons) => [...currentIcons.slice(-160), projectile, ...icons]);
    const cleanupMs = (animation === "rain" || animation === "sides") ? 6200 : 4800;
    window.setTimeout(() => {
      setScreenEmojis((currentIcons) => currentIcons.filter((item) => !item.id.startsWith(partyId)));
    }, cleanupMs);
  }, []);
  launchEmojiPartyRef.current = launchEmojiParty;

  const acceptRoom = useCallback((nextRoom: RoomDetails) => {
    if (nextRoom.messages.length) {
      setChatMessages((currentMessages) => mergeMessages(currentMessages, nextRoom.messages));
    }

    for (const item of nextRoom.temporaryItems) {
      if (!seenTemporaryItemIdsRef.current.has(item.id)) {
        seenTemporaryItemIdsRef.current.add(item.id);

        if (item.kind === "emoji" && item.authorEmail !== viewer?.email) {
          launchEmojiParty(item.emoji);
        }
      }
    }

    setRoom((currentRoom) => {
      if (nextRoom.revision < currentRoom.revision) return currentRoom;
      // Socket is the sole source of truth for isPlaying/positionSeconds/updatedAt.
      // SSE room snapshots carry stale values — always keep local socket-managed state.
      return {
        ...nextRoom,
        temporaryItems: nextRoom.temporaryItems.length ? nextRoom.temporaryItems : currentRoom.temporaryItems,
        temporaryItemsRevision: Math.max(nextRoom.temporaryItemsRevision, currentRoom.temporaryItemsRevision),
        isPlaying: currentRoom.isPlaying,
        positionSeconds: currentRoom.positionSeconds,
        updatedAt: currentRoom.updatedAt,
      };
    });
  }, [launchEmojiParty, viewer?.email]);

  const mergeTemporaryItems = useCallback(
    (temporaryItems: RoomTemporaryItem[]) => {
      if (!temporaryItems.length) {
        return;
      }

      setRoom((currentRoom) => {
        const currentItems = new Map(currentRoom.temporaryItems.map((item) => [item.id, item]));

        for (const item of temporaryItems) {
          currentItems.set(item.id, item);
          latestTemporaryItemTimeRef.current =
            item.createdAt > latestTemporaryItemTimeRef.current ? item.createdAt : latestTemporaryItemTimeRef.current;

          if (!seenTemporaryItemIdsRef.current.has(item.id)) {
            seenTemporaryItemIdsRef.current.add(item.id);

            if (item.kind === "emoji" && item.authorEmail !== viewer?.email) {
              launchEmojiParty(item.emoji);
            }
          }
        }

        return {
          ...currentRoom,
          temporaryItems: Array.from(currentItems.values()).sort((left, right) =>
            left.createdAt.localeCompare(right.createdAt)
          ),
        };
      });
    },
    [launchEmojiParty, viewer?.email]
  );

  const acceptCookies = useCallback(() => {
    document.cookie = "party-time-alerts=on; max-age=31536000; path=/; SameSite=Lax";
    setCookiePromptOpen(false);
  }, []);

  const dismissCookies = useCallback(() => {
    document.cookie = "party-time-alerts=off; max-age=2592000; path=/; SameSite=Lax";
    setCookiePromptOpen(false);
  }, []);

  const patchRoom = useCallback(
    async (patch: RoomPatch, action = "update") => {
      setSaving(true);
      setError("");
      const t0 = performance.now();

      try {
        const response = await fetch(`/api/rooms/${encodeURIComponent(roomId)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ patch, action }),
        });
        const ms = Math.round(performance.now() - t0);
        const data = (await response.json().catch(() => ({}))) as {
          room?: RoomDetails;
          error?: string;
        };

        if (!response.ok || !data.room) {
          throw new Error(data.error ?? "Room update failed.");
        }

        setSyncLatency({ ms, action });
        const confirmedRoom = data.room;
        // Preserve socket-managed play state — DB response may carry stale isPlaying/positionSeconds
        setRoom(prev => ({ ...confirmedRoom, isPlaying: prev.isPlaying, positionSeconds: prev.positionSeconds }));
        return confirmedRoom;
      } catch (caughtError) {
        setError(caughtError instanceof Error ? caughtError.message : "Room update failed.");
        return null;
      } finally {
        setSaving(false);
      }
    },
    [roomId]
  );

  // Auto-pause when everyone else leaves and the room empties to just the viewer
  useEffect(() => {
    if (prevOnlineCountRef.current === null) {
      prevOnlineCountRef.current = onlineCount;
      return;
    }
    const prev = prevOnlineCountRef.current;
    prevOnlineCountRef.current = onlineCount;
    if (prev >= 2 && onlineCount <= 1 && roomRef.current.isPlaying) {
      const positionSeconds = safePlayerTime(playerRef.current, roomRef.current.positionSeconds);
      seekSuppressUntilRef.current = Date.now() + 3000;
      roomRef.current = { ...roomRef.current, isPlaying: false, positionSeconds };
      setRoom(prev => ({ ...prev, isPlaying: false, positionSeconds }));
      suppressPlayerEventsRef.current = true;
      try { playerRef.current?.pauseVideo(); } catch {}
      window.setTimeout(() => { suppressPlayerEventsRef.current = false; }, 800);
      sendRoomSync("pause", { isPlaying: false, positionSeconds });
    }
  }, [onlineCount, sendRoomSync]);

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
        limit: "30",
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
      setChatMessages((currentMessages) => mergeMessages(data.messages ?? [], currentMessages));
      setHasMoreMessages(Boolean(data.hasMore));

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

    try {
      const startSeconds = Math.max(0, Math.round(getLivePositionSeconds(nextRoom)));

      if (loadedVideoIdRef.current !== nextRoom.youtubeVideoId) {
        suppressPlayerEventsRef.current = true;
        loadedVideoIdRef.current = nextRoom.youtubeVideoId;

        if (nextRoom.isPlaying) {
          pendingPlayRef.current = true;
          player.loadVideoById({ videoId: nextRoom.youtubeVideoId, startSeconds });
        } else {
          player.cueVideoById({ videoId: nextRoom.youtubeVideoId, startSeconds });
        }
      } else {
        const currentSeconds = safePlayerTime(player, startSeconds);
        const currentState = safeGetPlayerState(player);
        // 1=playing, 2=paused, 3=buffering
        const isAlreadyPlaying = currentState === 1 || currentState === 3;
        const needsPlayStateChange =
          (nextRoom.isPlaying && !isAlreadyPlaying) || (!nextRoom.isPlaying && isAlreadyPlaying);

        const drift = Math.abs(currentSeconds - startSeconds);

        // Skip if already within 1.5s and play state is correct.
        // 1.5s tolerance absorbs rounding error + network/clock jitter from non-playback
        // Firestore writes (theme changes, etc.) so they don't trigger spurious backward seeks.
        // Genuine seeks (e.g. jump to 200s) always exceed this and still sync correctly.
        if (drift < 1.5 && !needsPlayStateChange) {
          return;
        }

        suppressPlayerEventsRef.current = true;

        if (drift >= 1.5) {
          player.seekTo(startSeconds, true);
        }

        // Only issue play/pause commands when the state actually needs to change.
        // Calling playVideo() on an already-playing player causes a brief re-buffer.
        if (nextRoom.isPlaying && !isAlreadyPlaying) {
          pendingPlayRef.current = true;
          player.playVideo();
        } else if (!nextRoom.isPlaying && isAlreadyPlaying) {
          pendingPlayRef.current = false;
          player.pauseVideo();
        }
      }

      player.setVolume(Math.round(localVolumeRef.current));
    } catch {
      // The iframe can reject commands while it is still initializing.
    }

    window.setTimeout(() => {
      suppressPlayerEventsRef.current = false;
    }, 800);
  }, []);

  const applyRoomToVideo = useCallback((nextRoom: RoomDetails) => {
    const video = videoRef.current;
    if (!video) return;
    try {
      const startSeconds = Math.max(0, getLivePositionSeconds(nextRoom));
      const drift = Math.abs(video.currentTime - startSeconds);
      if (drift >= 1.5) video.currentTime = startSeconds;
      const isVideoPlaying = !video.paused && !video.ended;
      if (nextRoom.isPlaying && !isVideoPlaying) {
        void video.play().catch(() => setAutoplayBlocked(true));
      } else if (!nextRoom.isPlaying && isVideoPlaying) {
        video.pause();
      }
    } catch { /* best-effort */ }
  }, []);

  const handleSetPlaying = useCallback(
    (nextIsPlaying: boolean) => {
      seekSuppressUntilRef.current = Date.now() + 3000;
      const video = videoRef.current;
      const positionSeconds = video
        ? (video.currentTime || roomRef.current.positionSeconds)
        : safePlayerTime(playerRef.current, roomRef.current.positionSeconds);

      // 1. Update local state immediately â€" socket is source of truth.
      setRoom(prev => ({ ...prev, isPlaying: nextIsPlaying, positionSeconds, updatedAt: new Date().toISOString() }));

      // 2. Drive local player (YouTube IFrame API or <video> element).
      suppressPlayerEventsRef.current = true;
      try {
        if (nextIsPlaying) {
          pendingPlayRef.current = true;
          playerRef.current?.playVideo();
          void video?.play().catch(() => {});
        } else {
          pendingPlayRef.current = false;
          playerRef.current?.pauseVideo();
          video?.pause();
        }
      } catch { /* best-effort */ }
      window.setTimeout(() => { suppressPlayerEventsRef.current = false; }, 800);

      // 3. Broadcast to all other clients via socket — instant, no Firebase.
      sendRoomSync(nextIsPlaying ? "play" : "pause", { isPlaying: nextIsPlaying, positionSeconds });
    },
    [sendRoomSync]
  );

  // Poll playback position every second while playing so the progress bar stays current.
  useEffect(() => {
    const tick = () => {
      const video = videoRef.current;
      if (video) {
        if (isFinite(video.currentTime)) setPlayerCurrentTime(video.currentTime);
        if (isFinite(video.duration) && video.duration > 0) setPlayerDuration(video.duration);
        return;
      }
      try {
        const t = playerRef.current?.getCurrentTime();
        const d = playerRef.current?.getDuration?.();
        if (typeof t === "number" && isFinite(t)) setPlayerCurrentTime(t);
        if (typeof d === "number" && isFinite(d) && d > 0) setPlayerDuration(d);
      } catch { /* player may not be ready */ }
    };
    if (!room.isPlaying) return;
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [room.isPlaying]);

  const handleSeekTo = useCallback(
    (positionSeconds: number) => {
      seekSuppressUntilRef.current = Date.now() + 3000;
      setRoom(prev => ({ ...prev, positionSeconds, updatedAt: new Date().toISOString() }));
      suppressPlayerEventsRef.current = true;
      try { playerRef.current?.seekTo(positionSeconds, true); } catch { /* best-effort */ }
      if (videoRef.current) videoRef.current.currentTime = positionSeconds;
      window.setTimeout(() => { suppressPlayerEventsRef.current = false; }, 800);
      setPlayerCurrentTime(positionSeconds);
      sendRoomSync("seek", { positionSeconds });
      // Follow up with play state so receivers definitely apply the new position to their player.
      // The seek event alone can be ignored on receiver if their suppress window is active.
      const isPlaying = roomRef.current.isPlaying;
      if (isPlaying) {
        sendRoomSync("play", { isPlaying: true, positionSeconds });
      } else {
        sendRoomSync("pause", { isPlaying: false, positionSeconds });
      }
    },
    [sendRoomSync]
  );

  // !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
  // DO NOT TOUCH THIS BLOCK — NOT YOU, NOT AI, NOT ANYONE.
  // This is the ONLY reliable way to detect seeks made via YouTube's built-in
  // progress bar. The YouTube IFrame API has NO onSeek event. We poll
  // getCurrentTime() every 500ms and detect position jumps > 2.5s as user seeks.
  // suppressPlayerEventsRef prevents false positives from our own programmatic seeks.
  // This took a long time to get right. If you change anything here, seek sync WILL break.
  // !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
  useEffect(() => {
    const id = setInterval(() => {
      if (videoRef.current || !playerRef.current) { ytSeekDetectRef.current = null; return; }
      if (suppressPlayerEventsRef.current) { ytSeekDetectRef.current = null; return; }

      let currentTime: number;
      try {
        const t = playerRef.current.getCurrentTime();
        if (typeof t !== "number" || !isFinite(t) || t < 0) return;
        currentTime = t;
      } catch { return; }

      const prev = ytSeekDetectRef.current;
      const now = Date.now();

      if (prev !== null) {
        const elapsed = (now - prev.ts) / 1000;
        const expectedTime = prev.time + (roomRef.current.isPlaying ? elapsed : 0);
        if (Math.abs(currentTime - expectedTime) > 2.5) {
          handleSeekTo(Math.round(currentTime));
          ytSeekDetectRef.current = null;
          return;
        }
      }

      ytSeekDetectRef.current = { time: currentTime, ts: now };
    }, 500);

    return () => clearInterval(id);
  }, [handleSeekTo]);

  const handleForceSync = useCallback(() => {
    if (viewer?.id && viewer.id === roomRef.current.ownerId) {
      // Admin: push current position to all other players — admin's own player untouched
      const positionSeconds = safePlayerTime(playerRef.current, roomRef.current.positionSeconds);
      sendRoomSync("admin-sync-push", {
        positionSeconds,
        isPlaying: roomRef.current.isPlaying,
        sentAtMs: Date.now(),
      });
    } else {
      // Non-admin: ask admin to broadcast their current position
      sendRoomSync("sync-request", { requestedAtMs: Date.now() });
    }
  }, [sendRoomSync, viewer?.id]);

  const handleSeek = useCallback(
    (deltaSeconds: number) => {
      seekSuppressUntilRef.current = Date.now() + 3000;
      const video = videoRef.current;
      const currentSeconds = video ? video.currentTime : safePlayerTime(playerRef.current, roomRef.current.positionSeconds);
      const positionSeconds = Math.max(0, currentSeconds + deltaSeconds);
      setRoom(prev => ({ ...prev, positionSeconds, updatedAt: new Date().toISOString() }));
      suppressPlayerEventsRef.current = true;
      try { playerRef.current?.seekTo(positionSeconds, true); } catch { /* best-effort */ }
      if (video) video.currentTime = positionSeconds;
      window.setTimeout(() => { suppressPlayerEventsRef.current = false; }, 800);
      sendRoomSync("seek", { positionSeconds });
      const isPlaying = roomRef.current.isPlaying;
      if (isPlaying) {
        sendRoomSync("play", { isPlaying: true, positionSeconds });
      } else {
        sendRoomSync("pause", { isPlaying: false, positionSeconds });
      }
    },
    [sendRoomSync]
  );

  const playPlaylistTrack = useCallback(
    (playlist: RoomPlaylist, track: RoomPlaylistTrack, trackIndex: number) => {
      setActiveMediaItem(null);

      // Optimistically update local state and broadcast via socket — no DB round-trip needed for play state.
      setRoom(prev => ({
        ...prev,
        youtubeUrl: track.url,
        youtubeVideoId: track.videoId,
        isPlaying: true,
        positionSeconds: 0,
        activePlaylistId: playlist.id,
        activeTrackIndex: trackIndex,
      }));
      sendRoomSync("stream-navigate", { youtubeUrl: track.url });
      sendRoomSync("play", { isPlaying: true, positionSeconds: 0 });

      // Optimistically load the player locally.
      if (playerRef.current && track.videoId) {
        suppressPlayerEventsRef.current = true;
        loadedVideoIdRef.current = track.videoId;
        pendingPlayRef.current = true;
        try { playerRef.current.loadVideoById({ videoId: track.videoId, startSeconds: 0 }); } catch {}
        window.setTimeout(() => { suppressPlayerEventsRef.current = false; }, 800);
      }

      // Persist URL + playlist metadata to DB (background — no play state written).
      void patchRoom(
        {
          youtubeUrl: track.url,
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
    [patchRoom, sendRoomSync]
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
    [playPlaylistTrack, setExpandedPlaylistId, setSelectedPlaylistId]
  );

  const playNextPlaylistTrack = useCallback(
    (latestRoom: RoomDetails) => {
      // No active playlist — start the first available one
      if (!latestRoom.activePlaylistId || latestRoom.activeTrackIndex === null) {
        const firstPlaylist = latestRoom.playlists[0];
        if (!firstPlaylist?.tracks.length) return false;
        const firstTrack = firstPlaylist.tracks[0];
        const advanceKey = `start:${firstPlaylist.id}:${firstTrack.videoId}:${latestRoom.revision}`;
        if (autoAdvanceRef.current === advanceKey) return true;
        autoAdvanceRef.current = advanceKey;
        setSelectedPlaylistId(firstPlaylist.id);
        setExpandedPlaylistId(firstPlaylist.id);
        playPlaylistTrack(firstPlaylist, firstTrack, 0);
        return true;
      }

      const playlistIndex = latestRoom.playlists.findIndex((item) => item.id === latestRoom.activePlaylistId);
      const playlist = latestRoom.playlists[playlistIndex];
      if (!playlist) return false;

      const nextTrackIndex = latestRoom.activeTrackIndex + 1;
      const nextTrack = playlist.tracks[nextTrackIndex];

      if (nextTrack) {
        const advanceKey = `${playlist.id}:${nextTrackIndex}:${nextTrack.videoId}:${latestRoom.revision}`;
        if (autoAdvanceRef.current === advanceKey) return true;
        autoAdvanceRef.current = advanceKey;
        playPlaylistTrack(playlist, nextTrack, nextTrackIndex);
        return true;
      }

      const mode = playlistModeRef.current;

      if (mode === "loop-playlist") {
        const firstTrack = playlist.tracks[0];
        if (!firstTrack) return false;
        const advanceKey = `${playlist.id}:0:${firstTrack.videoId}:${latestRoom.revision}:loop`;
        if (autoAdvanceRef.current === advanceKey) return true;
        autoAdvanceRef.current = advanceKey;
        playPlaylistTrack(playlist, firstTrack, 0);
        return true;
      }

      if (mode === "sequential" && playlistIndex >= 0) {
        const nextPlaylist = latestRoom.playlists[playlistIndex + 1];
        if (nextPlaylist?.tracks.length) {
          const firstTrack = nextPlaylist.tracks[0];
          const advanceKey = `${nextPlaylist.id}:0:${firstTrack.videoId}:${latestRoom.revision}`;
          if (autoAdvanceRef.current === advanceKey) return true;
          autoAdvanceRef.current = advanceKey;
          setSelectedPlaylistId(nextPlaylist.id);
          setExpandedPlaylistId(nextPlaylist.id);
          playPlaylistTrack(nextPlaylist, firstTrack, 0);
          return true;
        }
      }

      return false;
    },
    [playPlaylistTrack, setExpandedPlaylistId, setSelectedPlaylistId]
  );

  const playPrevPlaylistTrack = useCallback(
    (latestRoom: RoomDetails) => {
      if (!latestRoom.activePlaylistId || latestRoom.activeTrackIndex === null) {
        const firstPlaylist = latestRoom.playlists[0];
        if (!firstPlaylist?.tracks.length) return;
        playPlaylistTrack(firstPlaylist, firstPlaylist.tracks[0], 0);
        return;
      }
      const playlistIndex = latestRoom.playlists.findIndex((item) => item.id === latestRoom.activePlaylistId);
      const playlist = latestRoom.playlists[playlistIndex];
      if (!playlist) return;

      const prevTrackIndex = latestRoom.activeTrackIndex - 1;
      const prevTrack = playlist.tracks[prevTrackIndex];

      if (prevTrack) {
        playPlaylistTrack(playlist, prevTrack, prevTrackIndex);
      } else if (playlistIndex > 0) {
        const prevPlaylist = latestRoom.playlists[playlistIndex - 1];
        if (prevPlaylist?.tracks.length) {
          const lastTrackIndex = prevPlaylist.tracks.length - 1;
          const lastTrack = prevPlaylist.tracks[lastTrackIndex];
          setSelectedPlaylistId(prevPlaylist.id);
          setExpandedPlaylistId(prevPlaylist.id);
          playPlaylistTrack(prevPlaylist, lastTrack, lastTrackIndex);
        }
      }
    },
    [playPlaylistTrack, setExpandedPlaylistId, setSelectedPlaylistId]
  );

  const handlePlayerStateChange = useCallback(
    (event: YouTubePlayerEvent) => {
      const playerState = window.YT?.PlayerState;
      const prevYTState = lastYTStateRef.current;
      lastYTStateRef.current = event.data;

      // Detect autoplay block even inside the suppress window:
      // PAUSED immediately after our own playVideo() call = browser rejected it.
      if (suppressPlayerEventsRef.current) {
        if (event.data === playerState?.PLAYING) {
          // Our playVideo() succeeded — clear the pending flag so a later PAUSED
          // event isn't misread as an autoplay block.
          pendingPlayRef.current = false;
        } else if (event.data === playerState?.PAUSED && pendingPlayRef.current) {
          // Browser blocked our autoplay attempt during the suppress window.
          pendingPlayRef.current = false;
          setAutoplayBlocked(true);
        }
        return;
      }

      const latestRoom = roomRef.current;
      const positionSeconds = safePlayerTime(event.target, latestRoom.positionSeconds);
      const now = new Date().toISOString();

      // Handle PAUSED first so roomRef is updated before PLAYING fires (native seek case)
      if (event.data === playerState?.PAUSED && latestRoom.isPlaying) {
        if (pendingPlayRef.current) {
          pendingPlayRef.current = false;
          setAutoplayBlocked(true);
        } else if (prevYTState === 3 /* BUFFERING */) {
          // YouTube fires PAUSED after BUFFERING when rebuffering after a seek — this is
          // not a user-initiated pause. The player will self-resume to PLAYING momentarily.
          // Ignore this event to prevent spurious pause broadcasts to all clients.
        } else {
          seekSuppressUntilRef.current = Date.now() + 3000;
          roomRef.current = { ...latestRoom, isPlaying: false, positionSeconds };
          setRoom(prev => ({ ...prev, isPlaying: false, positionSeconds }));
          sendRoomSync("pause", { isPlaying: false, positionSeconds });
        }
      }

      if (event.data === playerState?.PLAYING) {
        pendingPlayRef.current = false;
        setAutoplayBlocked(false);
        // Re-read roomRef — PAUSED may have just updated it (YouTube native seek)
        const currentRoom = roomRef.current;
        if (!currentRoom.isPlaying) {
          seekSuppressUntilRef.current = Date.now() + 3000;
          roomRef.current = { ...currentRoom, isPlaying: true, positionSeconds, updatedAt: now };
          setRoom(prev => ({ ...prev, isPlaying: true, positionSeconds, updatedAt: now }));
          sendRoomSync("play", { isPlaying: true, positionSeconds });
        }
      }

      if (event.data === playerState?.ENDED && latestRoom.isPlaying) {
        pendingPlayRef.current = false;
        if (!playNextPlaylistTrack(latestRoom)) {
          roomRef.current = { ...latestRoom, isPlaying: false, positionSeconds };
          setRoom(prev => ({ ...prev, isPlaying: false, positionSeconds }));
          sendRoomSync("pause", { isPlaying: false, positionSeconds });
        }
      }
    },
    [playNextPlaylistTrack, sendRoomSync]
  );

  useEffect(() => {
    const source = new EventSource(`/api/rooms/${encodeURIComponent(roomId)}/stream`);

    source.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data as string) as {
          type: string;
          room?: RoomDetails;
          item?: RoomTemporaryItem;
          message?: RoomMessage;
        };

        switch (data.type) {
          case "init":
          case "room":
            if (data.room) acceptRoom(data.room);
            break;
          case "temporaryItem":
            if (data.item) mergeTemporaryItems([data.item]);
            break;
          case "temporaryItemsCleared":
            latestTemporaryItemTimeRef.current = "";
            seenTemporaryItemIdsRef.current.clear();
            setRoom((currentRoom) => ({ ...currentRoom, temporaryItems: [] }));
            break;
          case "message":
            // Ignored — new messages arrive via socket "chat-message" sync (instant delivery +
            // real-id replacement after DB confirm). SSE fired here both for initial-snapshot
            // messages and new ones, causing race-condition duplicates with the socket path.
            break;
          case "notice":
            if (data.message) {
              setLocalNotices((prev) => [
                ...prev,
                {
                  id: data.message!.id,
                  authorName: data.message!.authorName,
                  authorEmail: data.message!.authorEmail,
                  text: data.message!.text,
                  createdAt: data.message!.createdAt,
                  reactions: [] as [],
                  deliveryStatus: "sending" as const,
                },
              ]);
            }
            break;
        }
      } catch { /* skip parse errors */ }
    };

    return () => {
      source.close();
    };
  }, [roomId, acceptRoom, mergeTemporaryItems]);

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

  // Auto-refill Bot Mix when only 2 songs are left
  useEffect(() => {
    const BOT_PLAYLIST_ID = "partybot-mix";
    if (room.activePlaylistId !== BOT_PLAYLIST_ID || room.activeTrackIndex === null) {
      botRefillFiredRef.current = false;
      return;
    }
    const botPlaylist = room.playlists.find((p) => p.id === BOT_PLAYLIST_ID);
    if (!botPlaylist) return;

    const remaining = botPlaylist.tracks.length - (room.activeTrackIndex + 1);

    // Reset guard once the playlist grew (refill succeeded)
    if (remaining > 3) { botRefillFiredRef.current = false; return; }
    if (remaining > 2 || botRefillFiredRef.current) return;

    const savedQuery = (() => { try { return localStorage.getItem("party-time:bot-query"); } catch { return null; } })();
    if (!savedQuery) return;

    botRefillFiredRef.current = true;
    fetch(`/api/rooms/${encodeURIComponent(roomId)}/bot`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: `@bot add ${savedQuery}` }),
    }).catch(() => { botRefillFiredRef.current = false; });
  }, [room.activePlaylistId, room.activeTrackIndex, room.playlists, roomId]);


  useEffect(() => {
    if (playerRef.current && room.youtubeVideoId) {
      applyRoomToPlayer(roomRef.current);
    }
    // Only sync the player when playback-relevant fields change â€" not on every room update
    // (e.g. name, theme, background changes should never re-invoke the YouTube API).
  }, [applyRoomToPlayer, room.youtubeVideoId, room.isPlaying, room.positionSeconds, room.volume]);

  useEffect(() => {
    if (videoRef.current) {
      applyRoomToVideo(roomRef.current);
    }
  }, [applyRoomToVideo, room.isPlaying, room.positionSeconds, room.youtubeUrl]);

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
    if (!("mediaSession" in navigator)) return;

    try {
      if ("MediaMetadata" in window) {
        // Resolve the best available track title
        const activeTrack =
          room.activePlaylistId !== null && room.activeTrackIndex !== null
            ? room.playlists
                .find((p) => p.id === room.activePlaylistId)
                ?.tracks[room.activeTrackIndex] ?? null
            : null;
        const title =
          activeTrack?.title ??
          room.youtubeHistory[room.youtubeHistory.length - 1]?.title ??
          room.name;

        // Use YouTube thumbnail for rich lock-screen art; fall back to app icon
        const artwork: MediaImage[] = room.youtubeVideoId
          ? [
              { src: `https://img.youtube.com/vi/${room.youtubeVideoId}/mqdefault.jpg`, sizes: "320x180", type: "image/jpeg" },
              { src: `https://img.youtube.com/vi/${room.youtubeVideoId}/hqdefault.jpg`, sizes: "480x360", type: "image/jpeg" },
            ]
          : [{ src: "/icon-512.png", sizes: "512x512", type: "image/png" }];

        navigator.mediaSession.metadata = new MediaMetadata({
          title,
          artist: room.name,
          album: viewer?.name ? `with ${viewer.name}` : "party-time",
          artwork,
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
  }, [handleSeek, handleSetPlaying, room.activePlaylistId, room.activeTrackIndex, room.isPlaying, room.name, room.playlists, room.youtubeHistory, room.youtubeVideoId, viewer?.name]);

  // Keep the lock-screen seek bar in sync â€" runs on every time tick, separate from handler setup
  useEffect(() => {
    if (!("mediaSession" in navigator) || !("setPositionState" in navigator.mediaSession)) return;
    if (playerDuration <= 0) return;
    try {
      navigator.mediaSession.setPositionState({
        duration: playerDuration,
        playbackRate: 1,
        position: Math.min(playerCurrentTime, playerDuration),
      });
    } catch {
      // Live streams return Infinity duration â€" setPositionState throws, ignore it
    }
  }, [playerCurrentTime, playerDuration, room.isPlaying]);

  function handleSettingsOpenChange(open: boolean) {
    if (!open && pendingThemePatchRef.current && Object.keys(pendingThemePatchRef.current).length > 0) {
      void patchRoom(pendingThemePatchRef.current, "theme");
      pendingThemePatchRef.current = null;
    }
    setSettingsOpen(open);
  }

  async function handleRoomNameSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextName = roomNameDraft.trim();

    if (nextName && nextName !== room.name) {
      const nextRoom = await patchRoom({ name: nextName }, "rename");

      if (nextRoom) {
        handleSettingsOpenChange(false);
      }
      return;
    }

    handleSettingsOpenChange(false);
  }

  const resolveYouTubeSearchInput = useCallback(async (value: string) => {
    const trimmed = value.trim();
    const directVideoId = extractYouTubeVideoId(trimmed);

    if (directVideoId) {
      return { url: trimmed, videoId: directVideoId, title: await fetchYouTubeTitle(trimmed, directVideoId) };
    }

    if (trimmed.length < 2) {
      return null;
    }

    const localMatch = youtubeSearchResults.find((result) => result.title.toLowerCase() === trimmed.toLowerCase());

    if (localMatch) {
      return { url: localMatch.url, videoId: localMatch.videoId, title: localMatch.title };
    }

    try {
      const params = new URLSearchParams({ q: trimmed, limit: "1" });
      const response = await fetch(`/api/youtube-search?${params.toString()}`);
      const data = (await response.json().catch(() => ({}))) as { results?: YouTubeSearchResult[] };
      const result = data.results?.[0];

      if (response.ok && result?.videoId) {
        return { url: result.url, videoId: result.videoId, title: result.title };
      }
    } catch {
      // Search is a convenience; the caller will show the normal validation error.
    }

    return null;
  }, [youtubeSearchResults]);

  async function handleLoadLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setActiveMediaItem(null);

    // 1. YouTube URL — use the YouTube IFrame player
    const ytId = extractYouTubeVideoId(linkInput.trim());
    if (ytId) {
      const url = linkInput.trim();
      const title = await fetchYouTubeTitle(url, ytId);
      await patchRoom({ youtubeUrl: url, youtubeHistory: buildYoutubeHistory(room.youtubeHistory, { title, url, videoId: ytId }), activePlaylistId: null, activeTrackIndex: null }, "load");
      setRoom(prev => ({ ...prev, isPlaying: false, positionSeconds: 0 }));
      sendRoomSync("stream-navigate", { youtubeUrl: url });
      setLinkInput(url);
      setYoutubeSearchOpen(false);
      return;
    }

    // 2. Stream URL (Vimeo, Dailymotion, Twitch, direct .mp4, etc.)
    const streamInfo = resolveStreamUrl(linkInput.trim());
    if (streamInfo) {
      destroyYouTubePlayer();
      const stored = toStoredStreamUrl(linkInput.trim());
      await patchRoom({ youtubeUrl: stored, activePlaylistId: null, activeTrackIndex: null }, "load");
      setRoom(prev => ({ ...prev, isPlaying: false, positionSeconds: 0 }));
      sendRoomSync("stream-navigate", { youtubeUrl: stored });
      return;
    }

    // 3. Text query → search YouTube
    const resolvedVideo = await resolveYouTubeSearchInput(linkInput);
    if (!resolvedVideo) {
      setError("Paste a video link or search a song name.");
      return;
    }

    const { url, videoId, title } = resolvedVideo;
    await patchRoom({ youtubeUrl: url, youtubeHistory: buildYoutubeHistory(room.youtubeHistory, { title, url, videoId }), activePlaylistId: null, activeTrackIndex: null }, "load");
    setRoom(prev => ({ ...prev, isPlaying: false, positionSeconds: 0 }));
    sendRoomSync("stream-navigate", { youtubeUrl: url });
    setLinkInput(url);
    setYoutubeSearchOpen(false);
  }

  const handleLoadAndPlay = useCallback(async () => {
    // 1. YouTube URL
    const ytId = extractYouTubeVideoId(linkInput.trim());
    if (ytId) {
      const url = linkInput.trim();
      const title = await fetchYouTubeTitle(url, ytId);
      await patchRoom({ youtubeUrl: url, youtubeHistory: buildYoutubeHistory(roomRef.current.youtubeHistory, { title, url, videoId: ytId }), activePlaylistId: null, activeTrackIndex: null }, "load");
      setRoom(prev => ({ ...prev, isPlaying: true, positionSeconds: 0 }));
      sendRoomSync("stream-navigate", { youtubeUrl: url });
      sendRoomSync("play", { isPlaying: true, positionSeconds: 0 });
      setLinkInput(url);
      setYoutubeSearchOpen(false);
      return;
    }
    // 2. Stream URL
    const streamInfo = resolveStreamUrl(linkInput.trim());
    if (streamInfo) {
      destroyYouTubePlayer();
      const stored = toStoredStreamUrl(linkInput.trim());
      await patchRoom({ youtubeUrl: stored, activePlaylistId: null, activeTrackIndex: null }, "load");
      setRoom(prev => ({ ...prev, isPlaying: true, positionSeconds: 0 }));
      sendRoomSync("stream-navigate", { youtubeUrl: stored });
      sendRoomSync("play", { isPlaying: true, positionSeconds: 0 });
      return;
    }
    // 3. Text query
    const resolvedVideo = await resolveYouTubeSearchInput(linkInput);
    if (!resolvedVideo) return;
    const { url, videoId, title } = resolvedVideo;
    await patchRoom({ youtubeUrl: url, youtubeHistory: buildYoutubeHistory(roomRef.current.youtubeHistory, { title, url, videoId }), activePlaylistId: null, activeTrackIndex: null }, "load");
    setRoom(prev => ({ ...prev, isPlaying: true, positionSeconds: 0 }));
    sendRoomSync("stream-navigate", { youtubeUrl: url });
    sendRoomSync("play", { isPlaying: true, positionSeconds: 0 });
    setLinkInput(url);
    setYoutubeSearchOpen(false);
  }, [linkInput, destroyYouTubePlayer, patchRoom, resolveYouTubeSearchInput, sendRoomSync]);

  async function handleLoadUrlInPlayer(url: string) {
    setActiveMediaItem(null);
    const videoId = extractYouTubeVideoId(url);

    if (videoId) {
      const title = await fetchYouTubeTitle(url, videoId);
      await patchRoom(
        {
          youtubeUrl: url,
          youtubeHistory: buildYoutubeHistory(room.youtubeHistory, { title, url, videoId }),
          activePlaylistId: null,
          activeTrackIndex: null,
        },
        "load"
      );
      setRoom(prev => ({ ...prev, isPlaying: false, positionSeconds: 0 }));
      sendRoomSync("stream-navigate", { youtubeUrl: url });
      return;
    }

    const embedInputUrl = normalizeEmbedUrl(url);

    if (embedInputUrl) {
      destroyYouTubePlayer();
      const stored = toStoredEmbedUrl(embedInputUrl);
      await patchRoom(
        {
          youtubeUrl: stored,
          activePlaylistId: null,
          activeTrackIndex: null,
        },
        "load"
      );
      setRoom(prev => ({ ...prev, isPlaying: false, positionSeconds: 0 }));
      sendRoomSync("stream-navigate", { youtubeUrl: stored });
    }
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

    if (url.length > 500) {
      setError("Please use a shorter YouTube link for the playlist (500 characters max).");
      return;
    }

    const videoId = extractYouTubeVideoId(url);

    if (!videoId) {
      setError("Please paste a valid YouTube link for the playlist.");
      return;
    }

    if (targetPlaylist.tracks.some((t) => t.videoId === videoId)) {
      setError("This song is already in the playlist.");
      return;
    }

    const trackNumber = targetPlaylist.tracks.length + 1;
    const fetchedTitle = await fetchYouTubeTitle(url, videoId);
    const title = fetchedTitle ? fetchedTitle.slice(0, 80) : `Song ${trackNumber}`;
    const nextTrack: RoomPlaylistTrack = {
      id: makeLocalId("track"),
      title,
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
    setActiveMediaItem(null);
    setRoom(prev => ({ ...prev, youtubeUrl: item.url, youtubeVideoId: item.videoId ?? "", isPlaying: true, positionSeconds: 0, activePlaylistId: null, activeTrackIndex: null }));
    sendRoomSync("stream-navigate", { youtubeUrl: item.url });
    sendRoomSync("play", { isPlaying: true, positionSeconds: 0 });
    void patchRoom(
      {
        youtubeUrl: item.url,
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

  function addEmojiToMessage(emoji: string, animated = false) {
    setChatInput((currentValue) => `${currentValue}${currentValue ? " " : ""}${emoji}`);

    if (animated) {
      launchEmojiParty(emoji);
      const burst = { id: makeLocalId("emoji"), emoji, left: 8 + Math.random() * 84, top: 10 + Math.random() * 75 };
      setEmojiBursts((currentBursts) => [...currentBursts.slice(-5), burst]);
      window.setTimeout(() => {
        setEmojiBursts((currentBursts) => currentBursts.filter((item) => item.id !== burst.id));
      }, 1100);
    }
  }

  function broadcastEmojiParty(emoji: string) {
    // Socket-first: other clients get the burst instantly; DB persist is background
    sendRoomSync("emoji-burst", {
      emoji,
      authorName: userProfile?.displayName ?? viewer?.name ?? "Guest",
      authorEmail: viewer?.email ?? null,
    });
    void createTemporaryItem({ kind: "emoji", emoji });
  }

  async function createTemporaryItem(payload: { kind: "emoji"; emoji: string } | { kind: "media"; fileName: string; mimeType: string; size: number; dataUrl: string }) {
    const response = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/temporary`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await response.json().catch(() => ({}))) as { room?: RoomDetails; error?: string };

    if (!response.ok || !data.room) {
      throw new Error(data.error ?? "Temporary item failed.");
    }

    acceptRoom(data.room);
    temporaryItemsRevisionRef.current = data.room.temporaryItemsRevision;
  }

  async function handleReactEmoji(messageId: string, emoji: string, remove = false) {
    if (!remove) launchEmojiParty(emoji);

    const isMediaItem = room.temporaryItems.some((item) => item.id === messageId && item.kind === "media");
    const authorName = userProfile?.displayName ?? viewer?.name ?? "Guest";
    const authorEmail = viewer?.email ?? null;

    // Socket-first: optimistic local update + instant broadcast to others
    if (isMediaItem) {
      setRoom(prev => ({
        ...prev,
        temporaryItems: prev.temporaryItems.map(item => {
          if (item.id !== messageId || item.kind !== "media") return item;
          let reactions = [...item.reactions];
          if (remove) {
            reactions = reactions.filter(r => !(r.emoji === emoji && r.authorEmail === authorEmail));
          } else if (!reactions.some(r => r.emoji === emoji && r.authorEmail === authorEmail)) {
            reactions = [...reactions, { id: makeLocalId("r"), emoji, authorName, authorEmail, createdAt: new Date().toISOString() }];
          }
          return { ...item, reactions };
        }),
      }));
      sendRoomSync("temp-reaction", { itemId: messageId, emoji, remove, authorName, authorEmail });
    } else {
      setChatMessages(prev => prev.map(msg => {
        if (msg.id !== messageId) return msg;
        let reactions = [...msg.reactions];
        if (remove) {
          reactions = reactions.filter(r => !(r.emoji === emoji && r.authorEmail === authorEmail));
        } else if (!reactions.some(r => r.emoji === emoji && r.authorEmail === authorEmail)) {
          reactions = [...reactions, { id: makeLocalId("r"), emoji, authorName, authorEmail, createdAt: new Date().toISOString() }];
        }
        return { ...msg, reactions };
      }));
      sendRoomSync("chat-reaction", { messageId, emoji, remove, authorName, authorEmail });
    }

    // Background DB persist â€" overwrites optimistic state with authoritative data on success
    if (isMediaItem) {
      fetch(`/api/rooms/${encodeURIComponent(roomId)}/temporary`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId: messageId, emoji, remove }),
      })
        .then(r => r.json().catch(() => ({})))
        .then((data: { room?: RoomDetails }) => {
          if (data.room?.temporaryItems.length) mergeTemporaryItems(data.room.temporaryItems);
        })
        .catch(() => {});
    } else {
      fetch(`/api/rooms/${encodeURIComponent(roomId)}/messages`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId, emoji, remove }),
      })
        .then(r => r.json().catch(() => ({})))
        .then((data: { room?: RoomDetails }) => {
          if (data.room?.messages) setChatMessages(prev => mergeMessages(prev, data.room!.messages));
        })
        .catch(() => {});
    }
  }

  const BOT_NOW_PLAYING_RE = /^@bot\s+(?:what(?:'s|\s+is)\s+(?:playing|on)|now\s+playing|current(?:\s+song)?)/i;

  async function sendChatText(nextText: string) {
    const text = nextText.trim();
    if (!text) return;

    const authorName = userProfile?.displayName ?? viewer?.name ?? "Guest";
    const authorEmail = viewer?.email ?? null;
    const createdAt = new Date().toISOString();

    const pendingMessage: PendingRoomMessage = {
      id: makeLocalId("pending-message"),
      authorName,
      authorEmail,
      text,
      createdAt,
      reactions: [],
      deliveryStatus: "sending",
    };

    setChatInput("");
    setEmojiOpen(false);
    setPendingChatMessages((currentMessages) => [...currentMessages, pendingMessage]);
    setError("");

    // Socket-first: other clients see the message instantly (same localId so they can dedup later)
    sendRoomSync("chat-message", { id: pendingMessage.id, authorName, authorEmail, text, createdAt });

    // Background DB persist
    chatSendQueueRef.current = chatSendQueueRef.current.then(async () => {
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

        const confirmedRoom = data.room;

        setPendingChatMessages((currentMessages) => currentMessages.filter((message) => message.id !== pendingMessage.id));

        // Find the confirmed message in the DB response and add it to chatMessages
        // (with the real DB id). Also broadcast the real id to other clients so they
        // can swap out their local:xxx optimistic copy.
        const confirmedMsg = confirmedRoom.messages.find(
          (m) => m.text === text && m.authorEmail === authorEmail && !m.id.startsWith("local:")
        );
        if (confirmedMsg) {
          setChatMessages((prev) => mergeMessages(prev, [confirmedMsg]));
          sendRoomSync("chat-message", {
            id: confirmedMsg.id,
            authorName: confirmedMsg.authorName,
            authorEmail: confirmedMsg.authorEmail,
            text: confirmedMsg.text,
            createdAt: confirmedMsg.createdAt,
            replacesId: pendingMessage.id,
          });
        }

        setRoom((prevRoom) => ({
          ...confirmedRoom,
          isPlaying: prevRoom.isPlaying,
          positionSeconds: prevRoom.positionSeconds,
          updatedAt: prevRoom.updatedAt,
        }));

        if (/^@bot\b/i.test(text)) {
          const playCmd = /^@bot\s+(?:play|queue|start|put\s+on|load)\s+(.+)/i.exec(text);
          if (playCmd) {
            try { localStorage.setItem("party-time:bot-query", playCmd[1].trim()); } catch {}
            botRefillFiredRef.current = false;
          }

          const isNowPlayingQuery = BOT_NOW_PLAYING_RE.test(text);
          const botRequestBody: Record<string, unknown> = { text };
          if (isNowPlayingQuery) {
            botRequestBody.roomState = {
              activePlaylistId: room.activePlaylistId,
              activeTrackIndex: room.activeTrackIndex,
              playlists: room.playlists,
              youtubeHistory: room.youtubeHistory,
              youtubeUrl: room.youtubeUrl,
              youtubeVideoId: room.youtubeVideoId,
              isPlaying: room.isPlaying,
              positionSeconds: room.positionSeconds,
              updatedAt: room.updatedAt,
              name: room.name,
            };
          }

          fetch(`/api/rooms/${encodeURIComponent(roomId)}/bot`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(botRequestBody),
          })
          .then(r => r.json().catch(() => ({})))
          .then((data: { room?: RoomDetails }) => {
            if (!data.room) return;
            // Merge bot reply + playlist changes into local state
            acceptRoom(data.room);
            // Broadcast bot message so all other clients see it instantly
            const botMsg = data.room.messages[data.room.messages.length - 1];
            if (botMsg && botMsg.authorName === "PartyBot") {
              sendRoomSync("chat-message", {
                id: botMsg.id,
                authorName: botMsg.authorName,
                authorEmail: botMsg.authorEmail,
                text: botMsg.text,
                createdAt: botMsg.createdAt,
              });
            }
          })
          .catch(() => {});
        }
      } catch (caughtError) {
        setPendingChatMessages((currentMessages) =>
          currentMessages.map((message) =>
            message.id === pendingMessage.id ? { ...message, deliveryStatus: "failed" } : message
          )
        );
        setError(caughtError instanceof Error ? caughtError.message : "Message failed.");
      }
    });
  }

  async function handleSendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await sendChatText(chatInput);
  }

  async function handleSendMedia(file: File) {
    if (file.size > maxEphemeralMediaBytes) {
      setError("Media must be 100 MB or smaller.");
      return;
    }

    if (!file.size) {
      setError("That file is empty.");
      return;
    }

    setError("");

    const mediaId = makeLocalId("media");
    const pendingMedia: EphemeralMediaMessage = {
      id: mediaId,
      authorName: userProfile?.displayName ?? viewer?.name ?? "Guest",
      authorEmail: viewer?.email ?? null,
      fileName: file.name || "attachment",
      mimeType: file.type || "application/octet-stream",
      size: file.size,
      dataUrl: "",
      createdAt: new Date().toISOString(),
      deliveryStatus: "preparing",
    };

    setPendingMediaMessages((currentMessages) => [...currentMessages, pendingMedia]);

    // Upload file to Cloudinary via server-side API route
    const uploadForm = new FormData();
    uploadForm.append("file", file);
    const uploadResponse = await fetch("/api/upload", {
      method: "POST",
      body: uploadForm,
    }).catch(() => null);

    if (!uploadResponse?.ok) {
      const errData = uploadResponse
        ? ((await uploadResponse.json().catch(() => ({}))) as { error?: string })
        : {};
      setError(errData.error ?? "Media upload failed.");
      setPendingMediaMessages((currentMessages) => currentMessages.filter((m) => m.id !== mediaId));
      return;
    }

    const { url } = (await uploadResponse.json()) as { url: string };

    if (canceledMediaIdsRef.current.has(mediaId)) {
      canceledMediaIdsRef.current.delete(mediaId);
      return;
    }

    const media: EphemeralMediaMessage = {
      ...pendingMedia,
      dataUrl: url,
      deliveryStatus: "sending",
    };

    setPendingMediaMessages((currentMessages) =>
      currentMessages.map((message) => (message.id === media.id ? media : message))
    );
    try {
      await createTemporaryItem({
        kind: "media",
        fileName: media.fileName,
        mimeType: media.mimeType,
        size: media.size,
        dataUrl: media.dataUrl,
      });
      setPendingMediaMessages((currentMessages) => currentMessages.filter((message) => message.id !== media.id));
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Media failed to send.");
    }
  }

  async function handleSendGif(gif: { url: string; title?: string | null }) {
    setError("");

    const fileName = `${gif.title?.trim().slice(0, 60) || "gif"}.gif`;
    const mediaId = makeLocalId("media");
    const pendingMedia: EphemeralMediaMessage = {
      id: mediaId,
      authorName: userProfile?.displayName ?? viewer?.name ?? "Guest",
      authorEmail: viewer?.email ?? null,
      fileName,
      mimeType: "image/gif",
      size: 1,
      dataUrl: gif.url,
      createdAt: new Date().toISOString(),
      deliveryStatus: "sending",
    };

    setPendingMediaMessages((currentMessages) => [...currentMessages, pendingMedia]);

    try {
      await createTemporaryItem({
        kind: "media",
        fileName,
        mimeType: "image/gif",
        size: 1,
        dataUrl: gif.url,
      });
      setPendingMediaMessages((currentMessages) => currentMessages.filter((m) => m.id !== mediaId));
    } catch (caughtError) {
      setPendingMediaMessages((currentMessages) => currentMessages.filter((m) => m.id !== mediaId));
      setError(caughtError instanceof Error ? caughtError.message : "GIF failed to send.");
    }
  }

  function handleCancelMedia(mediaId: string) {
    canceledMediaIdsRef.current.add(mediaId);
    setPendingMediaMessages((currentMessages) => currentMessages.filter((message) => message.id !== mediaId));
  }

  function handleClearTemporaryItems() {
    showConfirm(
      "Delete shared media files from this chat? Your text messages will be kept.",
      () => void (async () => {
        setClearingMedia(true);
        try {
          const response = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/temporary`, { method: "DELETE" });
          const data = (await response.json().catch(() => ({}))) as { room?: RoomDetails; error?: string };
          if (!response.ok || !data.room) throw new Error(data.error ?? "Clear failed.");
          setRoom((r) => ({ ...r, temporaryItems: [] }));
          setPendingMediaMessages([]);
          temporaryItemsRevisionRef.current = data.room.temporaryItemsRevision;
          latestTemporaryItemTimeRef.current = "";
          seenTemporaryItemIdsRef.current.clear();
        } catch (caughtError) {
          setError(caughtError instanceof Error ? caughtError.message : "Clear failed.");
        } finally {
          setClearingMedia(false);
        }
      })()
    );
  }

  function handleClearMessages() {
    showConfirm(
      "Delete all chat messages from this room? This cannot be undone.",
      () => void (async () => {
        try {
          const response = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/messages`, { method: "DELETE" });
          const data = (await response.json().catch(() => ({}))) as { room?: RoomDetails; error?: string };
          if (!response.ok || !data.room) throw new Error(data.error ?? "Delete messages failed.");
          setRoom(data.room);
          setChatMessages([]);
          setPendingChatMessages([]);
        } catch (caughtError) {
          setError(caughtError instanceof Error ? caughtError.message : "Delete messages failed.");
        }
      })()
    );
  }

  function handleClearNotifications() {
    setLocalNotices([]);
    setHiddenNoticesBefore(new Date().toISOString());
  }

  function handleQuickEmojiClick(emoji: string) {
    launchEmojiParty(emoji);
    broadcastEmojiParty(emoji);
  }

  function commitVolume() {
    // Volume is local-only; not synced to the room.
  }

  async function handleBackgroundUpload(file: File) {
    const compressed = await compressImage(file, 1);
    const formData = new FormData();
    formData.append("image", compressed);
    const response = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/background`, {
      method: "POST",
      body: formData,
    });
    const data = (await response.json().catch(() => ({}))) as { room?: RoomDetails; error?: string };
    if (!response.ok) {
      throw new Error(data.error ?? "Upload failed.");
    }
    if (data.room) setRoom(data.room);
  }

  function handleBackgroundSelect(url: string | null) {
    void patchRoom({ activeBackgroundUrl: url });
  }

  async function handleBackgroundRemove(url: string) {
    const response = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/background`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
    const data = (await response.json().catch(() => ({}))) as { room?: RoomDetails; error?: string };
    if (!response.ok) setError(data.error ?? "Remove failed.");
    else if (data.room) setRoom(data.room);
  }

  async function handleProfileSave(displayName: string | null, decoratorEmoji: string | null) {
    const response = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName, decoratorEmoji }),
    });
    const data = (await response.json().catch(() => ({}))) as { profile?: typeof userProfile; error?: string };
    if (!response.ok) throw new Error(data.error ?? "Save failed.");
    if (data.profile) setUserProfile(data.profile);
  }

  async function handleAvatarUpload(file: File) {
    const formData = new FormData();
    formData.append("image", file);
    const response = await fetch("/api/profile/avatar", { method: "POST", body: formData });
    const data = (await response.json().catch(() => ({}))) as { profile?: typeof userProfile; error?: string };
    if (!response.ok) throw new Error(data.error ?? "Upload failed.");
    if (data.profile) setUserProfile(data.profile);
  }

  async function handleChatBackgroundUpload(file: File) {
    const formData = new FormData();
    formData.append("image", file);
    const response = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/chat-background`, { method: "POST", body: formData });
    const data = (await response.json().catch(() => ({}))) as { room?: RoomDetails; error?: string };
    if (!response.ok) throw new Error(data.error ?? "Upload failed.");
    if (data.room) setRoom(data.room);
  }

  function handleChatBackgroundSelect(url: string | null) {
    void patchRoom({ activeChatBackgroundUrl: url });
  }

  async function handleChatBackgroundRemove(url: string) {
    const response = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/chat-background`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
    const data = (await response.json().catch(() => ({}))) as { room?: RoomDetails; error?: string };
    if (!response.ok) setError(data.error ?? "Remove failed.");
    else if (data.room) setRoom(data.room);
  }

  async function handleApproveRequest(requestId: string) {
    const response = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/join`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requestId, action: "approve" }),
    });
    const data = (await response.json().catch(() => ({}))) as { room?: RoomDetails; error?: string };
    if (!response.ok) setError(data.error ?? "Failed to approve request.");
    else if (data.room) setRoom(data.room);
  }

  async function handleRejectRequest(requestId: string) {
    const response = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/join`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requestId, action: "reject" }),
    });
    const data = (await response.json().catch(() => ({}))) as { room?: RoomDetails; error?: string };
    if (!response.ok) setError(data.error ?? "Failed to reject request.");
    else if (data.room) setRoom(data.room);
  }

  return (
    <main
      data-room-theme={room.theme}
      className={cn("relative min-h-screen px-2 py-1.5 sm:px-4 sm:py-2 lg:h-screen lg:overflow-clip lg:px-6 text-white")}
      style={(() => {
        const s: Record<string, string> = {
          "--wave-color": accentColor,
          "--custom-btn": room.customColor ?? "#f9a8d4",
        };
        if (resolvedBgUrl ?? room.activeBackgroundUrl) {
          const bgSrc = resolvedBgUrl ?? room.activeBackgroundUrl!;
          s.backgroundImage = `url("${bgSrc.replaceAll('"', '%22')}")`;
          s.backgroundSize = "cover";
          s.backgroundPosition = "center";
        } else if (room.theme === "custom" && room.customThemeColor) {
          const tc = room.customThemeColor;
          if (tc.startsWith("linear-gradient") || tc.startsWith("radial-gradient")) {
            s.background = tc;
          } else {
            const hex6 = tc.slice(0, 7);
            s.background = `linear-gradient(135deg, color-mix(in srgb, ${hex6} 35%, #020617) 0%, color-mix(in srgb, ${hex6} 15%, #0f172a) 50%, color-mix(in srgb, ${hex6} 25%, #020617) 100%)`;
          }
        }
        return s as React.CSSProperties;
      })()}
    >
      <div className="pointer-events-none absolute inset-0 z-0 bg-black/40" />
      {!room.activeBackgroundUrl && room.theme !== "custom" && (
        <div aria-hidden className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
          <div className="room-orb-a absolute" />
          <div className="room-orb-b absolute" />
        </div>
      )}
      <ScreenEmojiLayer emojis={screenEmojis} />
      <LottieBurstLayer bursts={lottieBursts} />
      {emojiBursts.length > 0 && (
        <div className="pointer-events-none fixed inset-0 z-99998 overflow-clip" aria-hidden="true">
          {emojiBursts.map((burst) => (
            <span
              key={burst.id}
              className="emoji-burst absolute text-4xl"
              style={{ left: `${burst.left}%`, top: `${burst.top}%`, transform: "translate(-50%, -50%)" }}
            >
              {burst.emoji}
            </span>
          ))}
        </div>
      )}

      <div
        className="mx-auto flex min-h-[calc(100vh-18px)] w-full max-w-none flex-col gap-1.5 sm:gap-2 lg:h-[calc(100vh-24px)] lg:min-h-0"
        style={{
          transition: "transform 0.5s ease-in-out, opacity 0.4s ease-in-out",
          transform: nightModeType === "background" ? "scale(0.92)" : "scale(1)",
          opacity: nightModeType === "background" ? 0 : 1,
          pointerEvents: nightModeType === "background" ? "none" : undefined,
        }}
      >
        <RoomHeader
          room={room}
          theme={theme}
          strongPanelClass={strongPanelClass}
          inputClass={inputClass}
          iconButtonClass={iconButtonClass}
          roomNameDraft={roomNameDraft}
          settingsOpen={settingsOpen}
          saving={saving}
          isOwner={isRoomOwner}
          onRoomNameDraftChange={setRoomNameDraft}
          onSettingsOpenChange={handleSettingsOpenChange}
          onRoomNameSubmit={handleRoomNameSubmit}
          onThemeChange={(nextTheme) => {
            setRoom(prev => ({ ...prev, theme: nextTheme }));
            pendingThemePatchRef.current = { ...(pendingThemePatchRef.current ?? {}), theme: nextTheme };
          }}
          onButtonColorChange={(color: RoomButtonColor) => {
            setRoom(prev => ({ ...prev, buttonColor: color }));
            pendingThemePatchRef.current = { ...(pendingThemePatchRef.current ?? {}), buttonColor: color };
          }}
          onCustomColorChange={(color) => {
            setRoom(prev => ({ ...prev, customColor: color }));
            pendingThemePatchRef.current = { ...(pendingThemePatchRef.current ?? {}), customColor: color };
          }}
          onCustomThemeColorChange={(color) => {
            setRoom(prev => ({ ...prev, customThemeColor: color }));
            pendingThemePatchRef.current = { ...(pendingThemePatchRef.current ?? {}), customThemeColor: color };
          }}
          onBackgroundUpload={handleBackgroundUpload}
          onBackgroundSelect={handleBackgroundSelect}
          onBackgroundRemove={handleBackgroundRemove}
          onApproveRequest={handleApproveRequest}
          onRejectRequest={handleRejectRequest}
          buttonSize={buttonSize}
          onButtonSizeChange={handleButtonSizeChange}
          onGameClick={() => {
            setGameJoined(true);
            setGameMode((g) => !g);
            if (!gameMode) setSnakeLadderMode(false);
            game.dismissInvite();
          }}
          onSnakeLadderClick={() => {
            setSnakeLadderMode((m) => !m);
            if (!snakeLadderMode) setGameMode(false);
            snakeLadder.dismissInvite();
          }}
        />

        {syncLatency && (
          <div
            className="pointer-events-none absolute bottom-4 right-4 z-50 flex items-center gap-1.5 rounded-full border border-white/10 bg-black/50 px-2.5 py-0.5 text-xs font-mono backdrop-blur-sm"
            title={`Last "${syncLatency.action}" action round-trip`}
          >
            <span className={syncLatency.ms < 300 ? "text-emerald-400" : syncLatency.ms < 700 ? "text-amber-400" : "text-rose-400"}>
              â—
            </span>
            <span className="text-white/70">{syncLatency.action}</span>
            <span className="font-semibold text-white">{syncLatency.ms}ms</span>
          </div>
        )}

        {cookiePromptOpen ? (
          <div className="rounded-3xl border border-white/10 bg-slate-950/90 p-3 shadow-2xl shadow-black/20 backdrop-blur-xl sm:p-4 animate-slide-down">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-semibold text-slate-100">Save your preferences</p>
                <p className="mt-1 text-sm text-slate-400">
                  We use a small cookie to remember your room settings between visits.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  className={cn("rounded-full px-4 py-2 text-sm font-semibold", theme.softButton)}
                  type="button"
                  onClick={acceptCookies}
                >
                  Got it
                </button>
                <button
                  className="text-sm text-slate-300 underline transition hover:text-white"
                  type="button"
                  onClick={dismissCookies}
                >
                  Not now
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {error ? (
          <div className="rounded-xl border border-red-300/40 bg-red-500/15 px-4 py-3 text-sm font-semibold text-red-50 animate-slide-down">
            {error}
          </div>
        ) : null}

        {/* Snake & Ladder invite — phone-call-style full-screen overlay */}
        {snakeLadder.gameInvite && !snakeLadderMode && typeof document !== "undefined" && createPortal(
          <div className="fixed inset-0 z-99997 flex items-center justify-center">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
            <div className="relative flex flex-col items-center gap-5 rounded-2xl border border-white/10 bg-slate-900/95 px-10 py-8 shadow-2xl">
              <div className="relative flex h-20 w-20 items-center justify-center">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-500 opacity-20" />
                <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-amber-500/20">
                  <Dices size={28} className="text-amber-300" />
                </span>
              </div>
              <div className="text-center">
                <p className="text-[10px] font-bold uppercase tracking-widest text-white/50">Game Invite</p>
                <p className="mt-1 text-2xl font-black text-white">{snakeLadder.gameInvite.requestedByName}</p>
                <p className="mt-0.5 text-sm text-white/50">wants to play Snake &amp; Ladder</p>
              </div>
              <div className="flex gap-6">
                <button
                  type="button"
                  className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-500/40 transition hover:bg-emerald-400 active:scale-95"
                  onClick={() => { setSnakeLadderMode(true); setGameMode(false); snakeLadder.dismissInvite(); }}
                  title="Join game"
                >
                  <Dices size={22} />
                </button>
                <button
                  type="button"
                  className="flex h-14 w-14 items-center justify-center rounded-full bg-red-500 text-white shadow-lg shadow-red-500/40 transition hover:bg-red-400 active:scale-95"
                  onClick={snakeLadder.dismissInvite}
                  title="Decline"
                >
                  <XIcon size={22} />
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

        {/* Drawing game invite — phone-call-style full-screen overlay */}
        {game.gameInvite && !gameMode && typeof document !== "undefined" && createPortal(
          <div className="fixed inset-0 z-99997 flex items-center justify-center">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
            <div className="relative flex flex-col items-center gap-5 rounded-2xl border border-white/10 bg-slate-900/95 px-10 py-8 shadow-2xl">
              <div className="relative flex h-20 w-20 items-center justify-center">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet-500 opacity-20" />
                <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-violet-500/20">
                  <Paintbrush size={28} className="text-violet-400" />
                </span>
              </div>
              <div className="text-center">
                <p className="text-[10px] font-bold uppercase tracking-widest text-white/50">Game Invite</p>
                <p className="mt-1 text-2xl font-black text-white">{game.gameInvite.requestedByName}</p>
                <p className="mt-0.5 text-sm text-white/50">wants to play the drawing game</p>
              </div>
              <div className="flex gap-6">
                <button
                  type="button"
                  className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-500/40 transition hover:bg-emerald-400 active:scale-95"
                  onClick={() => { setGameJoined(true); setGameMode(true); game.dismissInvite(); setGameBannerDismissed(false); }}
                  title="Join game"
                >
                  <Paintbrush size={22} />
                </button>
                <button
                  type="button"
                  className="flex h-14 w-14 items-center justify-center rounded-full bg-red-500 text-white shadow-lg shadow-red-500/40 transition hover:bg-red-400 active:scale-95"
                  onClick={() => { game.dismissInvite(); setGameBannerDismissed(true); }}
                  title="Decline"
                >
                  <XIcon size={22} />
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

        {/* Game-in-progress banner (not an invite — shown when game is running but user isn't in it) */}
        {!game.gameInvite && (game.gameStarted && !gameBannerDismissed) && !gameMode ? (
          <div className={cn("flex flex-col gap-1 rounded-2xl border px-3 py-1.5 text-xs font-semibold sm:flex-row sm:items-center sm:justify-between", theme.panelStrong)}>
            <span>
              {gameJoined ? "Drawing game is still running in the background." : "A drawing game is in progress!"}
            </span>
            <div className="flex gap-2">
              <button
                className={cn("rounded-md px-2.5 py-1 text-[11px] font-bold transition active:scale-95", theme.button)}
                type="button"
                onClick={() => { setGameJoined(true); setGameMode(true); setGameBannerDismissed(false); }}
              >
                {gameJoined ? "Resume game" : "Join game"}
              </button>
              {!gameJoined && (
                <button
                  className={cn("rounded-xl border px-2.5 py-1 text-[11px] font-bold transition hover:bg-white/10", theme.softButton)}
                  type="button"
                  onClick={() => setGameBannerDismissed(true)}
                >
                  Not now
                </button>
              )}
            </div>
          </div>
        ) : null}

        <div className={cn(
          "grid min-h-0 flex-1 gap-2 sm:gap-3",
          playlistCollapsed && chatCollapsed ? "lg:grid-cols-[40px_1fr_40px]" :
            playlistCollapsed ? "lg:grid-cols-[40px_1fr_25%]" :
              chatCollapsed ? "lg:grid-cols-[25%_1fr_40px]" :
                "lg:grid-cols-[1.5fr_3fr_1.5fr]"
        )}>
          <PlaylistSidebar
            room={room}
            theme={theme}
            panelClass={panelClass}
            inputClass={inputClass}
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
            collapsed={playlistCollapsed}
            onToggleCollapse={() => setPlaylistCollapsed(c => !c)}
          />

          <PlayerPanel
            room={room}
            theme={theme}
            strongPanelClass={strongPanelClass}
            inputClass={inputClass}
            iconButtonClass={iconButtonClass}
            linkInput={linkInput}
            saving={saving}
            localVolume={localVolume}
            playerMountRef={playerMountRef}
            embedUrl={activeEmbedUrl}
            streamVideoUrl={streamVideoUrl}
            streamExternalUrl={streamExternalUrl}
            videoRef={videoRef}
            onLinkInputChange={setLinkInput}
            onLoadLink={handleLoadLink}
            onLocalVolumeChange={(nextVolume) => {
              setLocalVolume(nextVolume);
              try { localStorage.setItem("party-time:volume", String(nextVolume)); } catch { }

              try {
                playerRef.current?.setVolume(nextVolume);
              } catch {
                // Volume state is committed on release/blur.
              }
            }}
            onCommitVolume={() => commitVolume()}
            activeMediaItem={activeMediaItem}
            onClearActiveMedia={() => setActiveMediaItem(null)}
            autoplayBlocked={autoplayBlocked}
            onAutoplayUnblock={() => {
              setAutoplayBlocked(false);
              try { playerRef.current?.playVideo(); } catch { }
              void videoRef.current?.play().catch(() => {});
            }}
            onlineUsers={effectiveOnlineUsers}
            currentUserId={viewer?.id ?? null}
            voiceChat={voiceChat}
            canControl={isRoomOwner}
            currentTime={playerCurrentTime}
            duration={playerDuration}
            onPlayPause={() => handleSetPlaying(!room.isPlaying)}
            onSkipNext={() => playNextPlaylistTrack(roomRef.current)}
            onSkipPrev={() => playPrevPlaylistTrack(roomRef.current)}
            onLoadAndPlay={handleLoadAndPlay}
            onSeekTo={handleSeekTo}
            onForceSync={handleForceSync}
            backgroundUrl={resolvedBgUrl ?? room.activeBackgroundUrl ?? undefined}
            youtubeSearchResults={youtubeSearchResults}
            youtubeSearchOpen={youtubeSearchOpen}
            youtubeSearchLoading={youtubeSearchLoading}
            onYoutubeSearchOpenChange={setYoutubeSearchOpen}
            onYoutubeSearchSelect={(result) => {
              setLinkInput(result.url);
              setYoutubeSearchOpen(false);
            }}
            gameMode={gameMode}
            snakeLadderMode={snakeLadderMode}
            snakeLadderPanelConfig={{
              theme,
              game: snakeLadder,
              onExit: () => setSnakeLadderMode(false),
            }}
            drawingGameProps={{
              theme,
              connected: game.connected,
              players: game.players,
              gameStarted: game.gameStarted,
              gameEnded: game.gameEnded,
              finalPlayers: game.finalPlayers,
              currentRound: game.currentRound,
              totalRounds: game.totalRounds,
              turnDuration: game.turnDuration,
              currentUserDrawing: game.currentUserDrawing,
              playerDrawing: game.playerDrawing,
              showWords: game.showWords,
              wordChoices: game.wordChoices,
              selectedWord: game.selectedWord,
              wordLen: game.wordLen,
              timeLeft: game.timeLeft,
              showClock: game.showClock,
              clearCanvasSignal: game.clearCanvasSignal,
              waitingForPlayers: game.waitingForPlayers,
              setReceiveHandler: game.setReceiveHandler,
              onEmitDraw: game.emitDraw,
              onWordSelect: game.handleWordSelect,
              onSkipTurn: game.handleSkipTurn,
              onRequestStart: game.requestStart,
              onStopGame: game.stopGame,
              onPlayAgain: game.playAgain,
              onExit: () => setGameMode(false),
              celebrateBursts: game.celebrateBursts,
              onCelebrate: game.emitCelebrate,
              onCelebrateBurstDone: game.removeCelebrateBurst,
            }}
            localScreenStream={voiceChat.localScreenStream}
            remoteScreenStream={voiceChat.remoteScreenStream}
            localMediaController={localMedia}
            subtitleLibrary={subtitleLibrary}
            onSubtitleLibraryChange={handleSubtitleLibraryChange}
          />

          <ChatPanel
            viewer={viewer}
            theme={theme}
            panelClass={panelClass}
            inputClass={inputClass}
            iconButtonClass={iconButtonClass}
            messages={visibleMessages}
            mediaMessages={[...mediaMessages, ...pendingMediaMessages]}
            chatInput={chatInput}
            emojiOpen={emojiOpen}
            quickEmojiPack={quickEmojiPack}
            hasMoreMessages={hasMoreMessages}
            loadingOlderMessages={loadingOlderMessages}
            chatScrollRef={chatScrollRef}
            chatEndRef={chatEndRef}
            onChatInputChange={setChatInput}
            onEmojiOpenChange={setEmojiOpen}
            onEmojiClick={addEmojiToMessage}
            onQuickEmojiClick={handleQuickEmojiClick}
            onReactEmoji={handleReactEmoji}
            onSendMessage={handleSendMessage}
            onSendMedia={handleSendMedia}
            onSendGif={handleSendGif}
            onCancelMedia={handleCancelMedia}
            onClearTemporaryItems={handleClearTemporaryItems}
            onClearMessages={handleClearMessages}
            onClearNotifications={handleClearNotifications}
            clearingMedia={clearingMedia}
            onPlayInPlayer={(dataUrl, mimeType) => setActiveMediaItem({ dataUrl, mimeType })}
            onLoadUrlInPlayer={handleLoadUrlInPlayer}
            onLoadOlderMessages={() => void loadOlderMessages()}
            onChatScroll={handleChatScroll}
            userProfile={userProfile}
            room={room}
            onChatBackgroundUpload={handleChatBackgroundUpload}
            onChatBackgroundSelect={handleChatBackgroundSelect}
            onChatBackgroundRemove={handleChatBackgroundRemove}
            avatarsByEmail={avatarsByEmail}
            onProfileSave={handleProfileSave}
            onAvatarUpload={handleAvatarUpload}
            typingUsers={typingUsers}
            onTypingStart={handleTypingStart}
            onTypingStop={handleTypingStop}
            collapsed={chatCollapsed}
            onToggleCollapse={() => setChatCollapsed(c => !c)}
            gameMode={gameMode}
            gameChatMessages={game.gameChatMessages}
            onSendGameGuess={game.sendGuess}
            isDrawingInGame={game.currentUserDrawing}
            guessedWordInGame={game.guessedWord}
            isGameStarted={game.gameStarted}
            showWordsInGame={game.showWords}
          />
        </div>
      </div>

      <DropdownMenu
        id="modal-confirm-action"
        open={!!pendingConfirm}
        onClose={() => setPendingConfirm(null)}
        position={pendingConfirm?.pos ?? { top: 200, left: 100 }}
        panelClass={theme.modalTranslucent}
        className="w-64"
        label="Confirm"
        labelClass={theme.textMuted}
      >
        <div className="p-3">
          <div className="mb-2.5 flex items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-500/15 ring-1 ring-red-500/20">
              <Trash2 className="h-4 w-4 text-red-400" />
            </div>
            <p className="text-sm font-bold">Are you sure?</p>
          </div>
          <p className={cn("mb-3 text-xs leading-relaxed", theme.textMuted)}>{pendingConfirm?.message}</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              className={cn("inline-flex h-8 items-center justify-center rounded-lg border px-3 text-xs font-bold transition", theme.softButton)}
              type="button"
              onClick={() => setPendingConfirm(null)}
            >
              Cancel
            </button>
            <button
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-red-500 px-3 text-xs font-bold text-white transition hover:bg-red-400 active:scale-95 active:bg-red-600"
              type="button"
              onClick={() => { pendingConfirm?.onConfirm(); setPendingConfirm(null); }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          </div>
        </div>
      </DropdownMenu>
    </main>
  );
}

export default MovieRoom;
