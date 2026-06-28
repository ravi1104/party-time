"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import dynamic from "next/dynamic";
import { Captions, Link as LinkIcon, Loader2, Minus, MonitorUp, Music, Plus, Radio, Upload, Users, X } from "lucide-react";
import type { DrawingGameProps } from "@/components/game/DrawingGame";
import type { SnakeLadderPanelConfig } from "@/components/game/SnakeLadderPanel";
import type { RoomVoiceChat } from "@/hooks/useRoomVoiceChat";
import type { LocalMediaController } from "@/hooks/useLocalMedia";

const DrawingGame = dynamic(
  () => import("@/components/game/DrawingGame").then((m) => m.DrawingGame),
  { ssr: false, loading: () => <div className="flex h-full items-center justify-center text-sm opacity-50">Loading game…</div> }
);
const SnakeLadderPanel = dynamic(
  () => import("@/components/game/SnakeLadderPanel").then((m) => m.SnakeLadderPanel),
  { ssr: false, loading: () => <div className="flex h-full items-center justify-center text-sm opacity-50">Loading game…</div> }
);
import type { RoomDetails } from "@/lib/room-schema";
import { cn, type MovieRoomTheme } from "./theme";
import type { PresenceUser } from "./types";

import { MusicPlayerCard } from "./MusicPlayerCard";
import { CapybaraLoader } from "./CapybaraLoader";
import { MediaPresencePanel } from "./MediaPresencePanel";
import { getSubtitleForTime, parseSubtitleFile, type SubtitleCue } from "@/lib/subtitles";

export interface SubtitleLibraryItem {
  id: string;
  name: string;
  cues: SubtitleCue[];
  uploadedBy?: string | null;
  createdAt?: string;
}

interface PlayerPanelProps {
  room: RoomDetails;
  theme: MovieRoomTheme;
  strongPanelClass: string;
  inputClass: string;
  iconButtonClass: string;
  linkInput: string;
  saving: boolean;
  localVolume: number;
  playerMountRef: RefObject<HTMLDivElement | null>;
  embedUrl: string;
  streamVideoUrl?: string;
  streamExternalUrl?: string;
  videoRef?: RefObject<HTMLVideoElement | null>;
  onLinkInputChange: (value: string) => void;
  onLoadLink: (event: FormEvent<HTMLFormElement>) => void;
  onLocalVolumeChange: (value: number) => void;
  onCommitVolume: () => void;
  activeMediaItem?: { dataUrl: string; mimeType: string } | null;
  onClearActiveMedia?: () => void;
  autoplayBlocked?: boolean;
  onAutoplayUnblock?: () => void;
  onlineUsers: PresenceUser[];
  currentUserId?: string | null;
  voiceChat: RoomVoiceChat;
  canControl: boolean;
  currentTime: number;
  duration: number;
  onPlayPause: () => void;
  onSkipNext: () => void;
  onSkipPrev: () => void;
  onLoadAndPlay: () => void;
  onSeekTo: (seconds: number) => void;
  onForceSync?: () => void | Promise<void>;
  youtubeSearchResults: YouTubeSearchResult[];
  youtubeSearchOpen: boolean;
  youtubeSearchLoading: boolean;
  onYoutubeSearchOpenChange: (value: boolean) => void;
  onYoutubeSearchSelect: (result: YouTubeSearchResult) => void;
  gameMode?: boolean;
  drawingGameProps?: DrawingGameProps;
  snakeLadderMode?: boolean;
  snakeLadderPanelConfig?: SnakeLadderPanelConfig;
  localScreenStream?: MediaStream | null;
  remoteScreenStream?: MediaStream | null;
  backgroundUrl?: string | null;
  localMediaController?: LocalMediaController | null;
  subtitleLibrary?: SubtitleLibraryItem[];
  onSubtitleLibraryChange?: (items: SubtitleLibraryItem[]) => void;
}

const ACCEPT = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-matroska",
  "audio/mpeg",
  "audio/wav",
  "audio/mp4",
  "audio/aac",
  "audio/ogg",
  ".mp4",
  ".webm",
  ".mov",
  ".mkv",
  ".mp3",
  ".wav",
  ".m4a",
  ".aac",
  ".ogg",
].join(",");

export interface YouTubeSearchResult {
  title: string;
  videoId: string;
  url: string;
  channel?: string;
  thumbnail?: string;
  duration?: string;
}

function getTrackTitle(room: RoomDetails) {
  if (room.activePlaylistId && room.activeTrackIndex !== null) {
    const playlist = room.playlists.find((item) => item.id === room.activePlaylistId);
    const track = playlist?.tracks[room.activeTrackIndex];
    if (track?.title) return track.title;
  }
  return room.youtubeHistory[0]?.title || "the current track";
}

export function PlayerPanel({
  room,
  theme,
  strongPanelClass,
  inputClass,
  iconButtonClass,
  linkInput,
  saving,
  localVolume,
  playerMountRef,
  embedUrl,
  streamVideoUrl,
  streamExternalUrl,
  videoRef,
  onLinkInputChange,
  onLoadLink,
  onLocalVolumeChange,
  onCommitVolume,
  activeMediaItem,
  onClearActiveMedia,
  autoplayBlocked,
  onAutoplayUnblock,
  onlineUsers,
  currentUserId,
  voiceChat,
  canControl,
  currentTime,
  duration,
  onPlayPause,
  onSkipNext,
  onSkipPrev,
  onLoadAndPlay,
  onSeekTo,
  onForceSync,
  youtubeSearchResults,
  youtubeSearchOpen,
  youtubeSearchLoading,
  onYoutubeSearchOpenChange,
  onYoutubeSearchSelect,
  gameMode = false,
  drawingGameProps,
  snakeLadderMode = false,
  snakeLadderPanelConfig,
  localScreenStream,
  remoteScreenStream,
  backgroundUrl,
  localMediaController,
  subtitleLibrary = [],
  onSubtitleLibraryChange,
}: PlayerPanelProps) {
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenAudioRef = useRef<HTMLAudioElement | null>(null);
  const [screenAudioMuted, setScreenAudioMuted] = useState(true);
  const localFileInputRef = useRef<HTMLInputElement | null>(null);
  const subtitleInputRef = useRef<HTMLInputElement | null>(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [showSubtitleModal, setShowSubtitleModal] = useState(false);
  const [subtitleFileName, setSubtitleFileName] = useState<string | null>(null);
  const [subtitleOffsetSeconds, setSubtitleOffsetSeconds] = useState(0);
  const [subtitleError, setSubtitleError] = useState("");
  const [subtitleOverlayPosition, setSubtitleOverlayPosition] = useState({ x: 0, y: 0 });
  const [activeSubtitleId, setActiveSubtitleId] = useState<string | null>(null);
  const [uploadingSubtitle, setUploadingSubtitle] = useState(false);
  const [subtitleUploadProgress, setSubtitleUploadProgress] = useState(0);
  const [isDraggingSubtitleOverlay, setIsDraggingSubtitleOverlay] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const subtitleOverlayRef = useRef<HTMLDivElement | null>(null);
  const subtitleOverlayPositionInitializedRef = useRef(false);
  const subtitleOverlayDragOriginRef = useRef({ x: 0, y: 0, pointerX: 0, pointerY: 0 });
  const playerSurfaceRef = useRef<HTMLDivElement | null>(null);
  const activeScreenStream = remoteScreenStream ?? localScreenStream ?? null;
  const activeSubtitle = useMemo(() => {
    if (!subtitleLibrary.length) return null;
    return subtitleLibrary.find((item) => item.id === activeSubtitleId) ?? subtitleLibrary[0] ?? null;
  }, [activeSubtitleId, subtitleLibrary]);

  useEffect(() => {
    if (subtitleLibrary.length === 0) {
      setSubtitleFileName(null);
      setActiveSubtitleId(null);
      return;
    }
    if (!activeSubtitleId || !subtitleLibrary.some((item) => item.id === activeSubtitleId)) {
      setActiveSubtitleId(subtitleLibrary[0].id);
    }
  }, [activeSubtitleId, subtitleLibrary]);

  useEffect(() => {
    setSubtitleFileName(activeSubtitle?.name ?? null);
  }, [activeSubtitle]);

  const playbackCurrentTime = localMediaController?.active ? localMediaController.currentTime : currentTime;
  const playbackDuration = localMediaController?.active ? localMediaController.duration : duration;
  const playbackIsPlaying = localMediaController?.active ? localMediaController.isPlaying : room.isPlaying;
  const canUsePlaybackControls = canControl && (!localMediaController?.active || localMediaController.isHost);

  const currentSubtitle = useMemo(
    () => getSubtitleForTime(activeSubtitle?.cues ?? [], playbackCurrentTime, subtitleOffsetSeconds),
    [activeSubtitle, playbackCurrentTime, subtitleOffsetSeconds]
  );

  useEffect(() => {
    const videoEl = screenVideoRef.current;
    const audioEl = screenAudioRef.current;
    if (videoEl) {
      videoEl.srcObject = activeScreenStream;
      videoEl.muted = true;
    }
    if (audioEl) {
      audioEl.srcObject = activeScreenStream;
      audioEl.muted = screenAudioMuted;
      audioEl.volume = 1;
    }
    if (!activeScreenStream) return () => {
      if (videoEl) videoEl.srcObject = null;
      if (audioEl) audioEl.srcObject = null;
    };

    const play = () => {
      void videoEl?.play().catch(() => undefined);
      void audioEl?.play().catch(() => undefined);
    };
    play();
    window.addEventListener("pointerdown", play);
    window.addEventListener("keydown", play);
    return () => {
      window.removeEventListener("pointerdown", play);
      window.removeEventListener("keydown", play);
      if (videoEl) videoEl.srcObject = null;
      if (audioEl) audioEl.srcObject = null;
    };
  }, [activeScreenStream, screenAudioMuted]);

  useEffect(() => {
    if (!currentSubtitle) return;
    if (subtitleOverlayPositionInitializedRef.current) return;
    const container = playerSurfaceRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    setSubtitleOverlayPosition({ x: rect.width / 2, y: rect.height - 72 });
    subtitleOverlayPositionInitializedRef.current = true;
  }, [currentSubtitle]);

  useEffect(() => {
    if (!isDraggingSubtitleOverlay) return;
    const handlePointerMove = (event: PointerEvent) => {
      const overlay = subtitleOverlayRef.current;
      const container = playerSurfaceRef.current;
      if (!overlay || !container) return;
      const overlayRect = overlay.getBoundingClientRect();
      const containerRect = container.getBoundingClientRect();
      const nextX = subtitleOverlayDragOriginRef.current.x + event.clientX - subtitleOverlayDragOriginRef.current.pointerX;
      const nextY = subtitleOverlayDragOriginRef.current.y + event.clientY - subtitleOverlayDragOriginRef.current.pointerY;
      const width = overlayRect.width || 220;
      const height = overlayRect.height || 56;
      setSubtitleOverlayPosition({
        x: Math.min(Math.max(width / 2 + 12, nextX), Math.max(width / 2 + 12, containerRect.width - width / 2 - 12)),
        y: Math.min(Math.max(height / 2 + 12, nextY), Math.max(height / 2 + 12, containerRect.height - height / 2 - 12)),
      });
    };
    const handlePointerUp = () => {
      setIsDraggingSubtitleOverlay(false);
      document.body.style.userSelect = "";
    };
    document.body.style.userSelect = "none";
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      document.body.style.userSelect = "";
    };
  }, [isDraggingSubtitleOverlay]);

  useEffect(() => {
    const updateFullscreen = () => {
      const fullscreenElement = document.fullscreenElement;
      setIsFullscreen(Boolean(fullscreenElement));
    };
    document.addEventListener("fullscreenchange", updateFullscreen);
    updateFullscreen();
    return () => {
      document.removeEventListener("fullscreenchange", updateFullscreen);
    };
  }, []);

  const requestElementFullscreen = async (element: HTMLElement) => {
    const request = element.requestFullscreen?.bind(element);
    if (request) {
      await request().catch(() => undefined);
    }
  };

  const exitFullscreen = async () => {
    const exit = document.exitFullscreen?.bind(document);
    if (exit) {
      await exit().catch(() => undefined);
    }
  };

  const handleToggleFullscreen = async () => {
    if (document.fullscreenElement) {
      await exitFullscreen();
      return;
    }
    const container = playerSurfaceRef.current ?? document.documentElement;
    await requestElementFullscreen(container);
  };

  const handleSubtitleOverlayPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    subtitleOverlayDragOriginRef.current = {
      x: subtitleOverlayPosition.x,
      y: subtitleOverlayPosition.y,
      pointerX: event.clientX,
      pointerY: event.clientY,
    };
    setIsDraggingSubtitleOverlay(true);
  };

  useEffect(() => {
    if (isDraggingSubtitleOverlay) {
      subtitleOverlayPositionInitializedRef.current = true;
    }
  }, [isDraggingSubtitleOverlay]);

  const hasMedia = Boolean(room.youtubeVideoId) || Boolean(embedUrl) || Boolean(streamVideoUrl) || Boolean(streamExternalUrl) || Boolean(activeMediaItem) || Boolean(localMediaController?.active) || (room.activePlaylistId !== null && room.activeTrackIndex !== null);
  const canLoadAndPlay = canControl && !hasMedia && Boolean(linkInput.trim());
  const detailTitle = room.youtubeVideoId || embedUrl || streamVideoUrl || streamExternalUrl || activeMediaItem || localMediaController?.active
    ? (room.youtubeHistory[0]?.title || room.playlists.find((p) => p.id === room.activePlaylistId)?.tracks[room.activeTrackIndex ?? -1]?.title || "Current media")
    : "No media loaded";
  const detailSubtitle = embedUrl
    ? "Embedded media"
    : room.youtubeVideoId
    ? "YouTube player"
    : streamVideoUrl
    ? "Direct stream"
    : streamExternalUrl
    ? "External link"
    : activeMediaItem
    ? "Shared chat media"
    : localMediaController?.active
    ? "Local media stream"
    : room.activePlaylistId
    ? "Playlist item"
    : "Waiting for a media source";
  const detailStatus = room.isPlaying ? "Playing" : hasMedia ? "Paused" : "Idle";

  // Deduplicate online users by a canonical key (email if present, otherwise id),
  // preferring entries that have an avatar or a non-empty name. Track count per key
  // so we can show "Ravi(2)" when the same person is on multiple devices.
  const shownUsers = useMemo(() => {
    const map = new Map<string, PresenceUser>();
    const counts = new Map<string, number>();
    for (const u of onlineUsers) {
      const emailKey = u.email ? u.email.trim().toLowerCase() : null;
      const key = emailKey || u.id;
      counts.set(key, (counts.get(key) ?? 0) + 1);
      const existing = map.get(key);
      if (!existing) {
        map.set(key, u);
        continue;
      }
      if ((!existing.avatarUrl && u.avatarUrl) || (u.name && !existing.name)) {
        map.set(key, u);
      }
    }
    return Array.from(map.entries()).map(([key, user]) => ({ user, count: counts.get(key) ?? 1 }));
  }, [onlineUsers]);

  const handleSubtitleUpload = async (file: File) => {
    if (!file) return;
    setSubtitleError("");
    setUploadingSubtitle(true);
    setSubtitleUploadProgress(0);
    const progressTimer = window.setInterval(() => {
      setSubtitleUploadProgress((value) => (value >= 90 ? 90 : value + 10));
    }, 140);

    try {
      const cues = await parseSubtitleFile(file);
      const nextItem: SubtitleLibraryItem = {
        id: `${file.name}-${Date.now()}`,
        name: file.name,
        cues,
        uploadedBy: currentUserId ?? "you",
        createdAt: new Date().toISOString(),
      };
      const nextItems = [nextItem, ...subtitleLibrary.filter((item) => item.id !== nextItem.id)];
      onSubtitleLibraryChange?.(nextItems);
      setActiveSubtitleId(nextItem.id);
      setSubtitleFileName(nextItem.name);
      setSubtitleError(cues.length ? "" : "No subtitle cues were found in that file.");
      setSubtitleUploadProgress(100);
    } catch (caught) {
      setSubtitleFileName(null);
      setSubtitleError(caught instanceof Error ? caught.message : "Could not load subtitles.");
    } finally {
      window.clearInterval(progressTimer);
      window.setTimeout(() => setUploadingSubtitle(false), 400);
      window.setTimeout(() => setSubtitleUploadProgress(0), 700);
    }
  };

  const gamePanel = snakeLadderMode && snakeLadderPanelConfig ? (
    <div className="absolute inset-0 z-20 flex min-h-0 min-w-0 flex-col bg-slate-950 p-2 sm:p-3">
      <SnakeLadderPanel {...snakeLadderPanelConfig} />
    </div>
  ) : gameMode && drawingGameProps ? (
    <div className="absolute inset-0 z-20 flex min-h-0 min-w-0 flex-col p-2 sm:p-3">
      <DrawingGame {...drawingGameProps} />
    </div>
  ) : null;

  return (
    <div id="player-panel" className={cn(
      "relative order-1 flex min-h-0 min-w-0 flex-col p-2 sm:p-3 lg:order-2 lg:h-full",
      (gameMode || snakeLadderMode) && "lg:max-h-none",
      strongPanelClass
    )}>
      {gamePanel}
      <form id="media-input-form" className={cn("flex w-full flex-col gap-2 sm:flex-row sm:items-center", (gameMode || snakeLadderMode) && "pointer-events-none opacity-0")} onSubmit={onLoadLink}>
        <label className="sr-only" htmlFor="media-url">Paste a link</label>
        <div className="relative flex w-full items-center">
          <input
            ref={localFileInputRef}
            className="hidden"
            type="file"
            accept={ACCEPT}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void localMediaController?.selectFile(file);
            }}
          />
          <LinkIcon className={cn("pointer-events-none absolute left-3 z-10", theme.textMuted)} size={15} />
          <input
            ref={subtitleInputRef}
            className="hidden"
            type="file"
            accept=".srt,.vtt,.ass,.ssa,.json,.txt"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              void handleSubtitleUpload(file);
            }}
          />
          <input
            id="media-url"
            className={cn(inputClass, "w-full rounded-xl py-1.5 pl-9 pr-44 text-sm")}
            value={linkInput}
            onChange={(event) => {
              onLinkInputChange(event.target.value);
              onYoutubeSearchOpenChange(true);
            }}
            onFocus={() => onYoutubeSearchOpenChange(true)}
            placeholder="Paste a YouTube, Vimeo, or video link…"
            aria-label="Paste a link"
            autoComplete="off"
          />
          <div className="absolute right-1.5 flex items-center gap-1.5">
            {localMediaController && canControl ? (
              <button
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white backdrop-blur-sm transition hover:bg-white/20 active:scale-95"
                type="button"
                onClick={() => localFileInputRef.current?.click()}
                title="Load local media"
                aria-label="Load local media"
              >
                <Upload size={13} />
              </button>
            ) : null}
            <button
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white backdrop-blur-sm transition hover:bg-white/20 active:scale-95"
              type="button"
              onClick={() => setShowSubtitleModal(true)}
              aria-label="Manage subtitles"
              title="Subtitles"
            >
              <Captions size={13} />
            </button>
            {/* <button
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white backdrop-blur-sm transition hover:bg-white/20 active:scale-95"
              type="button"
              onClick={() => setShowDetailsModal(true)}
              aria-label="Open media details"
              title="Media details"
            >
              <Info size={13} />
            </button> */}
            <button
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 text-[11px] font-black text-white backdrop-blur-sm transition hover:bg-white/20 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
              type="submit"
              disabled={saving || !linkInput.trim()}
            >
              {saving ? <Loader2 className="animate-spin" size={13} /> : <Radio size={13} />}
              Load
            </button>
          </div>
          {youtubeSearchOpen && (youtubeSearchLoading || youtubeSearchResults.length > 0) ? (
            <div id="youtube-search-dropdown" className={cn("absolute left-0 right-0 top-[calc(100%+6px)] z-40 max-h-80 overflow-y-auto rounded-xl border p-1.5 shadow-2xl backdrop-blur-xl", theme.panelStrong)}>
              {youtubeSearchLoading ? (
                <div className={cn("flex items-center gap-2 px-2 py-2 text-xs font-semibold", theme.textMuted)}>
                  <Loader2 className="animate-spin" size={13} />
                  Searching YouTube
                </div>
              ) : null}
              {youtubeSearchResults.map((result) => (
                <button
                  key={result.videoId}
                  className="grid w-full grid-cols-[42px_minmax(0,1fr)] items-center gap-2 rounded-lg px-2 py-1.5 text-left transition hover:bg-white/10"
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => onYoutubeSearchSelect(result)}
                >
                  <div className="relative h-8 overflow-hidden rounded-md bg-black/30">
                    {result.thumbnail ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img className="h-full w-full object-cover" src={result.thumbnail} alt="" loading="lazy" />
                    ) : (
                      <Music className="m-auto h-full py-1.5" size={18} />
                    )}
                    {result.duration ? (
                      <span className="absolute bottom-0.5 right-0.5 rounded bg-black/75 px-1 text-[8px] font-bold text-white">
                        {result.duration}
                      </span>
                    ) : null}
                  </div>
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-bold">{result.title}</span>
                    <span className={cn("block truncate text-[10px] font-semibold", theme.textMuted)}>
                      {result.channel || result.videoId}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </form>

      <div className={cn("mt-2 flex min-h-0 flex-1 flex-col gap-2 sm:mt-3 sm:gap-3", (gameMode || snakeLadderMode) && "pointer-events-none opacity-0")}>
        <div
          ref={playerSurfaceRef}
          id="video-player-container"
          className="relative flex h-[38svh] min-h-36 overflow-hidden rounded-lg border border-black/20 bg-black shadow-2xl shadow-black/40 sm:h-[46svh] sm:min-h-44 md:h-[52svh] lg:h-auto lg:min-h-0 lg:flex-1"
          onDoubleClick={(event) => {
            if (subtitleOverlayRef.current?.contains(event.target as Node)) return;
            void handleToggleFullscreen();
          }}
        >
          <div id="screenshare-overlay" className="absolute inset-0 z-30 bg-black" style={{ display: activeScreenStream ? undefined : "none" }} aria-hidden={!activeScreenStream}>
            <video
              id="screenshare-video"
              ref={screenVideoRef}
              className="h-full w-full object-contain"
              autoPlay
              playsInline
              muted
            />
            <audio ref={screenAudioRef} autoPlay playsInline className="hidden" />
            <div className="absolute right-2 top-2 flex items-center gap-2">
              {activeScreenStream?.getAudioTracks().length ? (
                <button
                  type="button"
                  onClick={() => {
                    setScreenAudioMuted((value) => {
                      const next = !value;
                      if (screenAudioRef.current) screenAudioRef.current.muted = next;
                      void screenAudioRef.current?.play().catch(() => undefined);
                      return next;
                    });
                  }}
                  className="rounded-full bg-black/60 px-3 py-1 text-[10px] font-bold text-white transition hover:bg-black/80"
                >
                  {screenAudioMuted ? "Unmute audio" : "Mute audio"}
                </button>
              ) : null}
            </div>
            <div id="screenshare-badge" className="absolute left-2 top-2 flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-sm">
              <MonitorUp size={11} />
              {remoteScreenStream ? "Screen sharing" : "Your screen"}
            </div>
          </div>
          <div
            ref={playerMountRef}
            className={cn(
              "absolute inset-0 h-full w-full [&>iframe]:h-full [&>iframe]:w-full",
              (!room.youtubeVideoId || embedUrl) && "pointer-events-none opacity-0"
            )}
            aria-hidden={!room.youtubeVideoId || Boolean(embedUrl)}
          />
          {localMediaController?.active && localMediaController.metadata ? (
            localMediaController.metadata.kind === "video" ? (
              <video
                ref={localMediaController.isHost ? (localMediaController.hostMediaRef as RefObject<HTMLVideoElement>) : (localMediaController.remoteMediaRef as RefObject<HTMLVideoElement>)}
                className="absolute inset-0 h-full w-full object-contain bg-black"
                src={localMediaController.isHost ? localMediaController.localUrl ?? undefined : undefined}
                autoPlay={!localMediaController.isHost}
                playsInline
                muted={localMediaController.muted || !localMediaController.isHost}
                loop={localMediaController.loop}
                preload="metadata"
                onLoadedMetadata={localMediaController.isHost ? localMediaController.startCaptureFromHostElement : undefined}
                onTimeUpdate={(event) => localMediaController.noteTimeUpdate(event.currentTarget.currentTime)}
                onWaiting={localMediaController.isHost ? localMediaController.markBuffering : undefined}
                onPlaying={localMediaController.isHost ? localMediaController.markPlaying : undefined}
                onEnded={localMediaController.isHost ? localMediaController.stop : undefined}
              />
            ) : (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-linear-to-br from-slate-950 to-zinc-900 px-4 text-center">
                <audio
                  ref={localMediaController.isHost ? (localMediaController.hostMediaRef as RefObject<HTMLAudioElement>) : (localMediaController.remoteMediaRef as RefObject<HTMLAudioElement>)}
                  src={localMediaController.isHost ? localMediaController.localUrl ?? undefined : undefined}
                  autoPlay={!localMediaController.isHost}
                  muted={localMediaController.muted || !localMediaController.isHost}
                  loop={localMediaController.loop}
                  preload="metadata"
                  onLoadedMetadata={localMediaController.isHost ? localMediaController.startCaptureFromHostElement : undefined}
                  onTimeUpdate={(event) => localMediaController.noteTimeUpdate(event.currentTarget.currentTime)}
                  onWaiting={localMediaController.isHost ? localMediaController.markBuffering : undefined}
                  onPlaying={localMediaController.isHost ? localMediaController.markPlaying : undefined}
                  onEnded={localMediaController.isHost ? localMediaController.stop : undefined}
                />
                <div className="absolute inset-x-0 bottom-3 text-center text-[11px] font-black uppercase tracking-[0.25em] text-white/55">
                  Local audio stream
                </div>
              </div>
            )
          ) : null}
          {currentSubtitle ? (
            <div className="absolute inset-0 z-20">
              <div
                ref={subtitleOverlayRef}
                className="absolute max-w-[92%] cursor-grab rounded-2xl border border-white/10 bg-black/65 px-4 py-3 text-center text-sm font-semibold leading-tight text-white shadow-[0_12px_40px_rgba(0,0,0,0.35)] backdrop-blur-sm sm:text-base"
                style={{ left: subtitleOverlayPosition.x, top: subtitleOverlayPosition.y, transform: "translate(-50%, -50%)", touchAction: "none" }}
                onPointerDown={handleSubtitleOverlayPointerDown}
              >
                <div className="whitespace-pre-wrap wrap-break-word">{currentSubtitle.text}</div>
              </div>
            </div>
          ) : null}
          {activeMediaItem ? (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-black">
              {activeMediaItem.mimeType.startsWith("image/") ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="h-full w-full object-contain" src={activeMediaItem.dataUrl} alt="Chat media" />
              ) : (
                <video className="h-full w-full" src={activeMediaItem.dataUrl} controls autoPlay />
              )}
              <button
                className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-black/80"
                type="button"
                title="Close"
                onClick={onClearActiveMedia}
              >
                <X size={14} />
              </button>
            </div>
          ) : null}
          {streamVideoUrl ? (
            <video
              ref={videoRef}
              className="absolute inset-0 h-full w-full object-contain bg-black"
              src={streamVideoUrl}
              playsInline
            />
          ) : null}
          {streamExternalUrl ? (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-black/90 px-6 text-center text-white">
              <LinkIcon size={32} className="opacity-50" />
              <p className="max-w-sm break-all text-xs font-medium text-white/60">{streamExternalUrl}</p>
              <a
                href={streamExternalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 rounded-xl bg-white px-6 py-2.5 text-sm font-black text-black transition hover:bg-white/90 active:scale-95"
              >
                Open in browser
              </a>
              <p className="text-[11px] text-white/30">This link is shared with everyone in the room</p>
            </div>
          ) : null}
          {autoplayBlocked && (room.youtubeVideoId || streamVideoUrl) && !embedUrl ? (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-black/70 backdrop-blur-sm">
              <p className="text-sm font-semibold text-white/70">Browser blocked autoplay</p>
              <button
                className="flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-black text-black transition hover:bg-white/90 active:scale-95"
                type="button"
                onClick={onAutoplayUnblock}
              >
                ▶ Click to sync &amp; play
              </button>
            </div>
          ) : null}
          {embedUrl ? (
            <iframe
              className="absolute inset-0 h-full w-full"
              src={embedUrl}
              title="Embedded media player"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          ) : !hasMedia ? (
            <div className="grid w-full place-items-center px-6 text-center text-white">
              {saving ? (
                <CapybaraLoader />
              ) : (
                <div>
                  <Music className="mx-auto" size={42} />
                  <h2 className="mt-4 text-2xl font-bold">Drop a link to watch together</h2>
                  <p className="mt-2 max-w-md text-sm text-white/60">
                    Paste a YouTube, Vimeo, Dailymotion, Twitch, or direct video link — it loads automatically.
                  </p>
                </div>
              )}
            </div>
          ) : null}
        </div>


        {showSubtitleModal ? (
          <div className="fixed inset-0 z-9999 flex items-center justify-center bg-black/70 px-3 py-4 backdrop-blur-sm sm:px-4">
            <div
              className="w-full max-w-xl overflow-hidden rounded-[28px] border border-white/15 bg-slate-950/90 shadow-2xl shadow-black/40"
              role="dialog"
              aria-modal="true"
              aria-label="Subtitle controls"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 sm:px-5">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.24em] text-white/45">Captions</p>
                  <p className="text-sm font-semibold text-white">Upload a subtitle file and fine-tune timing</p>
                </div>
                <button
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/10 text-white transition hover:bg-white/20"
                  type="button"
                  onClick={() => setShowSubtitleModal(false)}
                  aria-label="Close subtitle controls"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="grid gap-3 p-4 text-sm text-white/80 sm:p-5">
                <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-[0.24em] text-white/45">Upload subtitle file</p>
                      <p className="mt-1 text-sm font-semibold text-white">Supports SRT, VTT, ASS, SSA, JSON, and TXT</p>
                    </div>
                    <button
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-[11px] font-black text-white transition hover:bg-white/20"
                      type="button"
                      onClick={() => subtitleInputRef.current?.click()}
                    >
                      <Upload size={13} />
                      Load
                    </button>
                  </div>
                  {uploadingSubtitle ? (
                    <div className="mt-3 rounded-xl border border-white/10 bg-black/40 p-3">
                      <div className="mb-2 flex items-center justify-between text-xs font-semibold text-white/70">
                        <span>Uploading subtitle…</span>
                        <span>{subtitleUploadProgress}%</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-white/10">
                        <div className="h-full rounded-full bg-cyan-400 transition-all" style={{ width: `${subtitleUploadProgress}%` }} />
                      </div>
                    </div>
                  ) : null}
                  <div className="mt-3">
                    <label className="mb-1 block text-[10px] font-black uppercase tracking-[0.24em] text-white/45">Choose subtitle for this device</label>
                    <select
                      className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm font-semibold text-white outline-none"
                      value={activeSubtitleId ?? ""}
                      onChange={(event) => setActiveSubtitleId(event.target.value || null)}
                    >
                      {subtitleLibrary.length ? subtitleLibrary.map((item) => (
                        <option key={item.id} value={item.id} className="bg-slate-950">
                          {item.name}
                        </option>
                      )) : <option value="">No subtitles uploaded yet</option>}
                    </select>
                  </div>
                  {subtitleFileName ? (
                    <p className="mt-2 text-xs text-white/60">Active: {subtitleFileName}</p>
                  ) : null}
                  {subtitleError ? <p className="mt-2 text-xs text-rose-300">{subtitleError}</p> : null}
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-black uppercase tracking-[0.24em] text-white/45">Sync timing</p>
                    <div className="flex items-center gap-2">
                      <button
                        className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/10 text-white transition hover:bg-white/20"
                        type="button"
                        onClick={() => setSubtitleOffsetSeconds((value) => value - 0.5)}
                      >
                        <Minus size={14} />
                      </button>
                      <span className="min-w-16 text-center text-sm font-semibold text-white">{subtitleOffsetSeconds.toFixed(1)}s</span>
                      <button
                        className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/10 text-white transition hover:bg-white/20"
                        type="button"
                        onClick={() => setSubtitleOffsetSeconds((value) => value + 0.5)}
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                  <p className="text-[10px] font-black uppercase tracking-[0.24em] text-white/45">Preview</p>
                  <div className="mt-2 rounded-2xl border border-white/10 bg-black/55 px-3 py-3 text-center text-sm font-semibold text-white">
                    {currentSubtitle ? currentSubtitle.text : "Loaded subtitles will appear here while the video plays."}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {showDetailsModal ? (
          <div className="fixed inset-0 z-9999 flex items-center justify-center bg-black/80 px-3 py-4 backdrop-blur-sm sm:px-4">
            <div
              className="w-full max-w-xl overflow-hidden rounded-[28px] border border-white/15 bg-slate-950/95 shadow-2xl shadow-black/40"
              role="dialog"
              aria-modal="true"
              aria-label="Media details"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 sm:px-5">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.24em] text-white/45">Media details</p>
                  <p className="text-sm font-semibold text-white">{detailTitle}</p>
                </div>
                <button
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/10 text-white transition hover:bg-white/20"
                  type="button"
                  onClick={() => setShowDetailsModal(false)}
                  aria-label="Close details"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="grid gap-3 p-4 text-sm text-white/80 sm:p-5">
                <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                  <p className="text-[10px] font-black uppercase tracking-[0.24em] text-white/45">Source</p>
                  <p className="mt-1 text-sm font-semibold text-white">{detailSubtitle}</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                    <p className="text-[10px] font-black uppercase tracking-[0.24em] text-white/45">Status</p>
                    <p className="mt-1 text-sm font-semibold text-white">{detailStatus}</p>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                    <p className="text-[10px] font-black uppercase tracking-[0.24em] text-white/45">Time</p>
                    <p className="mt-1 text-sm font-semibold text-white">{Math.floor(currentTime)}s / {Math.max(1, Math.floor(duration))}s</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        <div id="music-player-section" className={cn("flex flex-col rounded-2xl border shadow-xl backdrop-blur-xl", theme.panel)}>
          <MusicPlayerCard
            isPlaying={playbackIsPlaying}
            trackTitle={localMediaController?.active ? localMediaController.metadata?.name ?? getTrackTitle(room) : getTrackTitle(room)}
            playlistName={room.playlists.find((p) => p.id === room.activePlaylistId)?.name}
            canControl={canControl}
            hasMedia={hasMedia}
            hasPlaylists={room.playlists.some((p) => p.tracks.length > 0)}
            canLoadAndPlay={canLoadAndPlay}
            theme={theme}
            cardClassName="rounded-t-2xl"
            iconButtonClass={iconButtonClass}
            currentTime={playbackCurrentTime}
            duration={playbackDuration}
            onPlayPause={localMediaController?.active ? (localMediaController.isPlaying ? localMediaController.pause : localMediaController.play) : onPlayPause}
            onSkipNext={onSkipNext}
            onSkipPrev={onSkipPrev}
            onLoadAndPlay={onLoadAndPlay}
            onSeekTo={localMediaController?.active ? localMediaController.seek : onSeekTo}
            onForceSync={onForceSync}
            backgroundUrl={backgroundUrl}
            canUsePlaybackControls={canUsePlaybackControls}
            isFullscreen={isFullscreen}
            onToggleFullscreen={handleToggleFullscreen}
          />

          <div className="mx-3 h-px bg-white/10" />

          <MediaPresencePanel
            users={shownUsers.map(({ user }) => user)}
            currentUserId={currentUserId}
            theme={theme}
            voice={voiceChat}
            localVolume={localVolume}
            onLocalVolumeChange={onLocalVolumeChange}
            onCommitVolume={onCommitVolume}
          />

          {/* Online Users */}
          <div id="online-users-bar" className="hidden items-center gap-2 overflow-x-auto no-scrollbar px-3 py-2">
            <div className="flex shrink-0 flex-col items-center gap-0.5">
              <p className={cn("text-[10px] font-semibold uppercase tracking-wide", theme.textMuted)}>Online</p>
              <div className={cn("flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold", theme.chip)}>
                <Users size={11} />
                <span>{shownUsers.length}</span>
              </div>
            </div>
            {shownUsers.map(({ user, count }, i) => {
              const dotColors = ["#6ee7b7", "#93c5fd", "#d8b4fe"];
              const dot = dotColors[i % dotColors.length];
              const tooltip = count > 1
                ? `${user.name} — active on ${count} devices`
                : user.name;
              return (
                <div
                  key={user.id}
                  className={cn("group flex shrink-0 items-center gap-1.5 rounded-xl border px-2 py-1", theme.chip)}
                  title={tooltip}
                >
                  <div className="relative shrink-0">
                    {user.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={user.avatarUrl}
                        alt={user.name}
                        className="h-7 w-7 rounded-full border-2 object-cover"
                        style={{ borderColor: dot, boxShadow: `0 0 8px ${dot}55` }}
                      />
                    ) : (
                      <div
                        className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white"
                        style={{ backgroundColor: dot, boxShadow: `0 0 8px ${dot}55` }}
                      >
                        {user.name?.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <span className="absolute bottom-0 right-0 flex h-2.5 w-2.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-70" />
                      <span className="relative inline-flex h-2.5 w-2.5 rounded-full border border-black bg-green-400" />
                    </span>
                  </div>
                  <p className="max-w-20 truncate text-xs font-semibold">
                    {user.name}
                    {count > 1 && (
                      <span className="ml-0.5 opacity-60">({count})</span>
                    )}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
