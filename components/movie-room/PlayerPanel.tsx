"use client";

import { useEffect, useMemo, useRef, type FormEvent, type RefObject } from "react";
import dynamic from "next/dynamic";
import { Link as LinkIcon, Loader2, MonitorUp, Music, Radio, Users, X } from "lucide-react";
import type { DrawingGameProps } from "@/components/game/DrawingGame";
import type { SnakeLadderPanelConfig } from "@/components/game/SnakeLadderPanel";
import type { RoomVoiceChat } from "@/hooks/useRoomVoiceChat";

const DrawingGame = dynamic(
  () => import("@/components/game/DrawingGame").then((m) => m.DrawingGame),
  { ssr: false, loading: () => <div className="flex h-full items-center justify-center text-sm opacity-50">Loading game…</div> }
);
const SnakeLadderPanel = dynamic(
  () => import("@/components/game/SnakeLadderPanel").then((m) => m.SnakeLadderPanel),
  { ssr: false, loading: () => <div className="flex h-full items-center justify-center text-sm opacity-50">Loading game…</div> }
);
import type { RoomDetails } from "@/lib/room-schema";
import { cn, getSwatchColor, type MovieRoomTheme } from "./theme";
import type { PresenceUser } from "./types";

import { MusicPlayerCard } from "./MusicPlayerCard";
import { CapybaraLoader } from "./CapybaraLoader";
import { MediaModeToggle } from "./MediaModeToggle";
import { MediaPresencePanel } from "./MediaPresencePanel";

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
  mediaInputMode: "youtube" | "stream";
  onMediaInputModeChange: (value: "youtube" | "stream") => void;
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
}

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
  mediaInputMode,
  onMediaInputModeChange,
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
}: PlayerPanelProps) {
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const activeScreenStream = remoteScreenStream ?? localScreenStream ?? null;

  useEffect(() => {
    const el = screenVideoRef.current;
    if (!el) return;
    el.srcObject = activeScreenStream;
    if (!activeScreenStream) return;
    const play = () => void el.play().catch(() => undefined);
    play();
    window.addEventListener("pointerdown", play);
    window.addEventListener("keydown", play);
    return () => {
      window.removeEventListener("pointerdown", play);
      window.removeEventListener("keydown", play);
      el.srcObject = null;
    };
  }, [activeScreenStream]);
  const inputLabel = mediaInputMode === "youtube" ? "YouTube link" : "Video URL to stream";
  const hasMedia = Boolean(room.youtubeVideoId) || Boolean(embedUrl) || Boolean(streamVideoUrl) || Boolean(streamExternalUrl) || (room.activePlaylistId !== null && room.activeTrackIndex !== null);
  const canLoadAndPlay = canControl && !hasMedia && Boolean(linkInput.trim());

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
        <MediaModeToggle value={mediaInputMode} onChange={onMediaInputModeChange} accentColor={getSwatchColor(theme.swatch)} />
        <label className="sr-only" htmlFor="youtube-url">{inputLabel}</label>
        <div className="relative flex w-full items-center sm:flex-1">
          <LinkIcon className={cn("pointer-events-none absolute left-3 z-10", theme.textMuted)} size={15} />
          <input
            id="youtube-url"
            className={cn(inputClass, "w-full rounded-xl py-2.5 pl-9 pr-24")}
            value={linkInput}
            onChange={(event) => {
              onLinkInputChange(event.target.value);
              onYoutubeSearchOpenChange(true);
            }}
            onFocus={() => onYoutubeSearchOpenChange(true)}
            placeholder={mediaInputMode === "youtube" ? "Paste YouTube link…" : "Paste video URL to stream…"}
            aria-label={inputLabel}
            autoComplete="off"
          />
          <button
            className={cn("absolute right-1.5 inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-bold transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40", theme.button)}
            type="submit"
            disabled={saving || !linkInput.trim()}
          >
            {saving ? <Loader2 className="animate-spin" size={13} /> : <Radio size={13} />}
            Load
          </button>
          {mediaInputMode === "youtube" && youtubeSearchOpen && (youtubeSearchLoading || youtubeSearchResults.length > 0) ? (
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
        <div id="video-player-container" className="relative flex h-[38svh] min-h-36 overflow-hidden rounded-lg border border-black/20 bg-black shadow-2xl shadow-black/40 sm:h-[46svh] sm:min-h-44 md:h-[52svh] lg:h-auto lg:min-h-0 lg:flex-1">
          <div className="absolute inset-0 z-30 bg-black" style={{ display: activeScreenStream ? undefined : "none" }} aria-hidden={!activeScreenStream}>
            <video
              ref={screenVideoRef}
              className="h-full w-full object-contain"
              autoPlay
              playsInline
              muted={!remoteScreenStream}
            />
            <div className="absolute left-2 top-2 flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-sm">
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
          ) : !room.youtubeVideoId && !embedUrl && !streamVideoUrl && !streamExternalUrl ? (
            <div className="grid w-full place-items-center px-6 text-center text-white">
              {saving ? (
                <CapybaraLoader />
              ) : (
                <div>
                  <Music className="mx-auto" size={42} />
                  <h2 className="mt-4 text-2xl font-bold">Drop a link to watch together</h2>
                  <p className="mt-2 max-w-md text-sm text-white/60">
                    YouTube syncs with controls. Switch to Stream for Vimeo, direct video files, or any video URL.
                  </p>
                </div>
              )}
            </div>
          ) : null}
        </div>

        <div id="music-player-section" className={cn("flex flex-col rounded-2xl border shadow-xl backdrop-blur-xl", theme.panel)}>
          <MusicPlayerCard
            isPlaying={room.isPlaying}
            trackTitle={getTrackTitle(room)}
            playlistName={room.playlists.find((p) => p.id === room.activePlaylistId)?.name}
            canControl={canControl}
            hasMedia={hasMedia}
            canLoadAndPlay={canLoadAndPlay}
            theme={theme}
            cardClassName="rounded-t-2xl"
            iconButtonClass={iconButtonClass}
            currentTime={currentTime}
            duration={duration}
            onPlayPause={onPlayPause}
            onSkipNext={onSkipNext}
            onSkipPrev={onSkipPrev}
            onLoadAndPlay={onLoadAndPlay}
            onSeekTo={onSeekTo}
            onForceSync={onForceSync}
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
