"use client";

import type { FormEvent, RefObject } from "react";
import { Link as LinkIcon, Loader2, Music, Pause, Play, Radio, RefreshCw, SkipBack, SkipForward, Users, Volume2, X } from "lucide-react";
import type { RoomDetails } from "@/lib/room-schema";
import { cn, type MovieRoomTheme } from "./theme";
import type { PresenceUser } from "./types";

interface PlayerPanelProps {
  room: RoomDetails;
  theme: MovieRoomTheme;
  strongPanelClass: string;
  inputClass: string;
  iconButtonClass: string;
  linkInput: string;
  saving: boolean;
  playerReady: boolean;
  localVolume: number;
  playerMountRef: RefObject<HTMLDivElement | null>;
  embedUrl: string;
  mediaInputMode: "youtube" | "embed";
  onMediaInputModeChange: (value: "youtube" | "embed") => void;
  onLinkInputChange: (value: string) => void;
  onLoadLink: (event: FormEvent<HTMLFormElement>) => void;
  onSetPlaying: (value: boolean) => void;
  onSeek: (deltaSeconds: number) => void;
  onSync: () => void;
  onLocalVolumeChange: (value: number) => void;
  onCommitVolume: () => void;
  activeMediaItem?: { dataUrl: string; mimeType: string } | null;
  onClearActiveMedia?: () => void;
  onlineCount: number;
  onlineUsers: PresenceUser[];
}

function formatTime(seconds: number) {
  const safeSeconds = Math.max(0, Math.floor(seconds || 0));
  const minutes = Math.floor(safeSeconds / 60);
  const remainingSeconds = safeSeconds % 60;
  return `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`;
}

export function PlayerPanel({
  room,
  theme,
  strongPanelClass,
  inputClass,
  iconButtonClass,
  linkInput,
  saving,
  playerReady,
  localVolume,
  playerMountRef,
  embedUrl,
  mediaInputMode,
  onMediaInputModeChange,
  onLinkInputChange,
  onLoadLink,
  onSetPlaying,
  onSeek,
  onSync,
  onLocalVolumeChange,
  onCommitVolume,
  activeMediaItem,
  onClearActiveMedia,
  onlineCount,
  onlineUsers,
}: PlayerPanelProps) {
  const inputLabel = mediaInputMode === "youtube" ? "YouTube link" : "Embed link or iframe";

  return (
    <div className={cn("order-1 flex min-h-0 min-w-0 flex-col p-3 xl:h-full", strongPanelClass)}>
      <form className="grid gap-2" onSubmit={onLoadLink}>
        <div className={cn("grid grid-cols-2 gap-1 rounded-lg border p-1", theme.chip)}>
          {[
            { value: "youtube" as const, label: "YouTube" },
            { value: "embed" as const, label: "Embed" },
          ].map((item) => (
            <button
              key={item.value}
              className={cn(
                "min-h-10 rounded-md px-3 text-sm font-black transition",
                mediaInputMode === item.value ? theme.button : "text-current hover:bg-white/10"
              )}
              type="button"
              onClick={() => onMediaInputModeChange(item.value)}
              aria-pressed={mediaInputMode === item.value}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <label className="sr-only" htmlFor="youtube-url">
          {inputLabel}
        </label>
        <div className="relative min-w-0">
          <LinkIcon className={cn("pointer-events-none absolute left-3 top-1/2 -translate-y-1/2", theme.textMuted)} size={16} />
          <input
            id="youtube-url"
            className={cn(inputClass, "w-full pl-10")}
            value={linkInput}
            onChange={(event) => onLinkInputChange(event.target.value)}
            placeholder={mediaInputMode === "youtube" ? "Paste YouTube link" : "Paste iframe or embed URL"}
            aria-label={inputLabel}
          />
        </div>
        <button className={cn("inline-flex min-h-10 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50 sm:px-4", theme.button)} type="submit" disabled={saving}>
          {saving ? <Loader2 className="animate-spin" size={16} /> : <Radio size={16} />}
          Load
        </button>
        </div>
      </form>

      <div className="mt-3 grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_auto] gap-3">
        <div className="relative flex h-[42svh] min-h-56 overflow-hidden rounded-lg border border-black/20 bg-black shadow-2xl shadow-black/40 lg:h-auto lg:min-h-0">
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
          {embedUrl ? (
            <iframe
              className="absolute inset-0 h-full w-full"
              src={embedUrl}
              title="Embedded media player"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          ) : !room.youtubeVideoId ? (
            <div className="grid w-full place-items-center px-6 text-center text-white">
              <div>
                <Music className="mx-auto" size={42} />
                <h2 className="mt-4 text-2xl font-bold">Drop a YouTube song</h2>
                <p className="mt-2 max-w-md text-sm text-white/60">
                  YouTube links sync with controls. Iframe embeds play directly in the room.
                </p>
              </div>
            </div>
          ) : null}
        </div>

        <div className="grid gap-3 rounded-lg border border-white/10 bg-black/20 p-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center">
          <div className="flex items-center gap-2">
            <button className={iconButtonClass} title="Back 10 seconds" type="button" onClick={() => onSeek(-10)} disabled={!room.youtubeVideoId || Boolean(embedUrl)}>
              <SkipBack size={16} />
            </button>
            <button
              className={cn("inline-flex h-10 min-h-0 min-w-22 items-center justify-center gap-2 rounded-md px-3 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50", theme.button)}
              type="button"
              onClick={() => onSetPlaying(!room.isPlaying)}
              disabled={!room.youtubeVideoId || Boolean(embedUrl)}
            >
              {room.isPlaying ? <Pause size={16} /> : <Play size={16} />}
              {room.isPlaying ? "Pause" : "Play"}
            </button>
            <button className={iconButtonClass} title="Forward 10 seconds" type="button" onClick={() => onSeek(10)} disabled={!room.youtubeVideoId || Boolean(embedUrl)}>
              <SkipForward size={16} />
            </button>
            <button
              className={cn("inline-flex h-10 min-h-0 items-center justify-center gap-2 rounded-md px-3 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50", theme.button)}
              title="Sync everyone to this position"
              type="button"
              onClick={onSync}
              disabled={!room.youtubeVideoId || Boolean(embedUrl)}
            >
              <RefreshCw size={16} />
              Sync
            </button>
          </div>

          <div className="min-w-0">
            <div className="mb-2 flex items-center justify-between gap-2 text-xs font-semibold">
              <span className={theme.textMuted}>Position {formatTime(room.positionSeconds)}</span>
              <span className={theme.textMuted}>{embedUrl ? "Embed loaded" : playerReady ? "Player ready" : room.youtubeVideoId ? "Loading player" : "No track"}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-white/15">
              <div
                className={cn("h-full rounded-full", theme.swatch)}
                style={{ width: `${Math.min(100, (room.positionSeconds % 240) / 2.4)}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Volume2 size={16} />
            <input
              className="h-2 w-full min-w-28 accent-current sm:w-28"
              type="range"
              min={0}
              max={100}
              value={localVolume}
              aria-label="Volume"
              onChange={(event) => onLocalVolumeChange(Number(event.target.value))}
              onPointerUp={onCommitVolume}
              onBlur={onCommitVolume}
            />
          </div>
        </div>
      </div>
      <div className="mt-3">
        <span className={cn("inline-flex h-7 max-w-[min(54vw,360px)] items-center gap-1.5 overflow-hidden rounded-md border px-2 text-xs font-semibold sm:h-8 sm:gap-2 sm:px-3", theme.chip)} title={`${onlineCount} online`}>
          <Users className="shrink-0" size={16} />
          <span className="flex min-w-0 items-center gap-1.5 overflow-hidden">
            {onlineUsers.slice(0, 3).map((user, i) => {
              const colors = [
                { dot: "#6ee7b7", glow: "rgb(110 231 183/0.8)", bg: "rgb(110 231 183/0.15)" },
                { dot: "#93c5fd", glow: "rgb(147 197 253/0.8)", bg: "rgb(147 197 253/0.15)" },
                { dot: "#d8b4fe", glow: "rgb(216 180 254/0.8)", bg: "rgb(216 180 254/0.15)" },
              ];
              const c = colors[i % colors.length];
              const multi = onlineUsers.length > 1;
              return (
                <span
                  key={user.id}
                  className="inline-flex min-w-0 shrink items-center gap-1 rounded-sm px-1"
                  style={multi ? { backgroundColor: c.bg } : undefined}
                >
                  {user.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      className="h-4 w-4 shrink-0 rounded-full object-cover"
                      src={user.avatarUrl}
                      alt={user.name}
                      style={{ display: "block", width: 16, height: 16, objectFit: "cover" }}
                    />
                  ) : (
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: c.dot, boxShadow: `0 0 8px ${c.glow}` }}
                    />
                  )}
                  <span className="max-w-20 truncate">{user.name}</span>
                </span>
              );
            })}
            {onlineUsers.length > 3 ? <span className="shrink-0">+{onlineUsers.length - 3}</span> : null}
          </span>
        </span>
      </div>
    </div>
  );
}
