"use client";

import type { FormEvent, RefObject } from "react";
import { Link as LinkIcon, Loader2, Music, Pause, Play, Radio, RefreshCw, SkipBack, SkipForward, Volume2 } from "lucide-react";
import type { RoomDetails } from "@/lib/room-schema";
import { cn, type MovieRoomTheme } from "./theme";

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
  onLinkInputChange: (value: string) => void;
  onLoadLink: (event: FormEvent<HTMLFormElement>) => void;
  onSetPlaying: (value: boolean) => void;
  onSeek: (deltaSeconds: number) => void;
  onSync: () => void;
  onLocalVolumeChange: (value: number) => void;
  onCommitVolume: () => void;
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
  onLinkInputChange,
  onLoadLink,
  onSetPlaying,
  onSeek,
  onSync,
  onLocalVolumeChange,
  onCommitVolume,
}: PlayerPanelProps) {
  return (
    <div className={cn("flex min-w-0 flex-col p-3", strongPanelClass)}>
      <form className="grid grid-cols-[minmax(0,1fr)_auto] gap-2" onSubmit={onLoadLink}>
        <label className="sr-only" htmlFor="youtube-url">
          YouTube link
        </label>
        <div className="relative min-w-0">
          <LinkIcon className={cn("pointer-events-none absolute left-3 top-1/2 -translate-y-1/2", theme.textMuted)} size={17} />
          <input
            id="youtube-url"
            className={cn(inputClass, "w-full pl-10")}
            value={linkInput}
            onChange={(event) => onLinkInputChange(event.target.value)}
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
            <button className={iconButtonClass} title="Back 10 seconds" type="button" onClick={() => onSeek(-10)} disabled={!room.youtubeVideoId}>
              <SkipBack size={18} />
            </button>
            <button
              className={cn("inline-flex h-12 min-w-24 items-center justify-center gap-2 rounded-md px-4 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50", theme.button)}
              type="button"
              onClick={() => onSetPlaying(!room.isPlaying)}
              disabled={!room.youtubeVideoId}
            >
              {room.isPlaying ? <Pause size={18} /> : <Play size={18} />}
              {room.isPlaying ? "Pause" : "Play"}
            </button>
            <button className={iconButtonClass} title="Forward 10 seconds" type="button" onClick={() => onSeek(10)} disabled={!room.youtubeVideoId}>
              <SkipForward size={18} />
            </button>
            <button
              className={cn("inline-flex h-11 items-center justify-center gap-2 rounded-md border px-3 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50", theme.softButton)}
              title="Sync everyone to this position"
              type="button"
              onClick={onSync}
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
              onChange={(event) => onLocalVolumeChange(Number(event.target.value))}
              onPointerUp={onCommitVolume}
              onBlur={onCommitVolume}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

