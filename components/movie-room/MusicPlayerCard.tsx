"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { Moon, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { cn, getSwatchColor, type MovieRoomTheme } from "./theme";
import VolumeSlider from "./VolumeSlider";

interface MusicPlayerCardProps {
  isPlaying: boolean;
  trackTitle: string;
  playlistName?: string;
  canControl: boolean;
  hasMedia: boolean;
  canLoadAndPlay: boolean;
  theme: MovieRoomTheme;
  cardClassName?: string;
  localVolume: number;
  onLocalVolumeChange: (value: number) => void;
  onCommitVolume: () => void;
  onPlayPause: () => void;
  onSkipNext: () => void;
  onSkipPrev: () => void;
  onLoadAndPlay: () => void;
}

const VinylSVG = () => (
  <svg viewBox="0 0 128 128" className="h-full w-full rounded-full border-4 border-zinc-400 shadow-md">
    <rect width={128} height={128} fill="black" />
    <circle cx={20} cy={20} r={2} fill="white" />
    <circle cx={40} cy={30} r={2} fill="white" />
    <circle cx={60} cy={10} r={2} fill="white" />
    <circle cx={80} cy={40} r={2} fill="white" />
    <circle cx={100} cy={20} r={2} fill="white" />
    <circle cx={120} cy={50} r={2} fill="white" />
    <circle cx={90} cy={30} r={10} fill="white" fillOpacity="0.5" />
    <circle cx={90} cy={30} r={8} fill="white" />
    <path d="M0 128 Q32 64 64 128 T128 128" fill="purple" stroke="black" strokeWidth={1} />
    <path d="M0 128 Q32 48 64 128 T128 128" fill="mediumpurple" stroke="black" strokeWidth={1} />
    <path d="M0 128 Q32 32 64 128 T128 128" fill="rebeccapurple" stroke="black" strokeWidth={1} />
    <path d="M0 128 Q16 64 32 128 T64 128" fill="purple" stroke="black" strokeWidth={1} />
    <path d="M64 128 Q80 64 96 128 T128 128" fill="mediumpurple" stroke="black" strokeWidth={1} />
  </svg>
);

export function MusicPlayerCard({
  isPlaying,
  trackTitle,
  playlistName,
  canControl,
  hasMedia,
  canLoadAndPlay,
  theme,
  cardClassName,
  localVolume,
  onLocalVolumeChange,
  onCommitVolume,
  onPlayPause,
  onSkipNext,
  onSkipPrev,
  onLoadAndPlay,
}: MusicPlayerCardProps) {
  const [isNightLight, setIsNightLight] = useState(false);

  const handleNightLight = () => {
    setIsNightLight(true);
    const isMobile = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
    if (isMobile && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  };

  const handleWakeUp = () => {
    setIsNightLight(false);
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  };

  const displayTitle = hasMedia ? trackTitle : canLoadAndPlay ? "Click play to load & play" : "No track loaded";
  const displaySub = hasMedia ? (playlistName ?? "Now playing") : canLoadAndPlay ? "YouTube link detected" : "Add a link above";
  const accent = getSwatchColor(theme.swatch);

  return (
    <>
    {isNightLight && typeof document !== "undefined" && createPortal(
      <div
        className="fixed inset-0 z-[9999] bg-black cursor-pointer"
        onClick={handleWakeUp}
      />,
      document.body
    )}
    <div className="w-full select-none">
      <div className={cn("z-30 flex flex-wrap items-center w-full gap-x-2 gap-y-1.5 px-3 py-2.5 sm:h-20 sm:flex-nowrap sm:py-0", cardClassName ?? cn("rounded-2xl border shadow-md shadow-black/20", theme.panelStrong))}>

        {/* Track info — full-width top row on mobile, inline on sm+ */}
        <div className="order-1 w-full min-w-0 sm:order-2 sm:w-auto sm:flex-1">
          <p className="line-clamp-2 text-xs font-bold leading-tight">{displayTitle}</p>
          <p className={cn("truncate text-[10px] leading-tight", theme.textMuted)}>{displaySub}</p>
        </div>

        {/* Vinyl disk */}
        <div className="relative order-2 flex shrink-0 items-center justify-center w-16 h-16 sm:order-1">
          <div className={`h-full w-full ${isPlaying ? "animate-[spin_3s_linear_infinite]" : ""}`}>
            <VinylSVG />
          </div>
          <div className="absolute z-10 w-4 h-4 bg-white border-4 rounded-full shadow-sm border-zinc-400 top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
        </div>

        {/* Playback controls */}
        <div className="order-3 flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            className={cn("inline-flex h-9 w-9 min-h-0 p-0 items-center justify-center rounded-lg border transition disabled:cursor-not-allowed disabled:opacity-40", theme.softButton)}
            onClick={onSkipPrev}
            disabled={!canControl || !hasMedia}
            title="Previous track"
          >
            <SkipBack size={22} />
          </button>

          <button
            type="button"
            className={cn("inline-flex h-10 w-10 min-h-0 p-0 items-center justify-center rounded-lg border transition disabled:cursor-not-allowed disabled:opacity-40", theme.softButton)}
            onClick={hasMedia ? onPlayPause : canLoadAndPlay ? onLoadAndPlay : undefined}
            disabled={!hasMedia && !canLoadAndPlay}
            title={hasMedia ? (isPlaying ? "Pause" : "Play") : canLoadAndPlay ? "Load & play" : "No track"}
          >
            {isPlaying && hasMedia ? <Pause size={24} /> : <Play size={24} />}
          </button>

          <button
            type="button"
            className={cn("inline-flex h-9 w-9 min-h-0 p-0 items-center justify-center rounded-lg border transition disabled:cursor-not-allowed disabled:opacity-40", theme.softButton)}
            onClick={onSkipNext}
            disabled={!canControl || !hasMedia}
            title="Next track"
          >
            <SkipForward size={22} />
          </button>

          <button
            type="button"
            className={cn("inline-flex h-9 w-9 items-center justify-center rounded-lg border transition", theme.softButton, isNightLight && "border-yellow-400 text-yellow-400")}
            onClick={handleNightLight}
            title="Night light — click screen to wake"
          >
            <Moon size={22} />
          </button>
        </div>

        {/* Volume */}
        <div className="order-4 flex w-28 shrink-0 items-center">
          <VolumeSlider
            value={localVolume}
            onChange={onLocalVolumeChange}
            onCommit={onCommitVolume}
            accentColor={accent}
          />
        </div>
      </div>
    </div>
    </>
  );
}
