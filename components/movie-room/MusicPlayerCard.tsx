"use client";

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
  playlistMode: "sequential" | "loop-playlist" | "once";
  onPlaylistModeChange: () => void;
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
  playlistMode,
  onPlaylistModeChange,
}: MusicPlayerCardProps) {
  const displayTitle = hasMedia ? trackTitle : canLoadAndPlay ? "Click play to load & play" : "No track loaded";
  const displaySub = hasMedia ? (playlistName ?? "Now playing") : canLoadAndPlay ? "YouTube link detected" : "Add a link above";
  const accent = getSwatchColor(theme.swatch);

  return (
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
            className={cn("inline-flex h-9 w-9 items-center justify-center rounded-lg border transition disabled:cursor-not-allowed disabled:opacity-40", theme.softButton)}
            onClick={onSkipPrev}
            disabled={!canControl || !hasMedia}
            title="Previous track"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <polygon points="19 20 9 12 19 4 19 20" />
              <line x1={5} y1={19} x2={5} y2={5} />
            </svg>
          </button>

          <button
            type="button"
            className={cn("inline-flex h-10 w-10 items-center justify-center rounded-lg border transition disabled:cursor-not-allowed disabled:opacity-40", theme.softButton)}
            onClick={hasMedia ? onPlayPause : canLoadAndPlay ? onLoadAndPlay : undefined}
            disabled={!hasMedia && !canLoadAndPlay}
            title={hasMedia ? (isPlaying ? "Pause" : "Play") : canLoadAndPlay ? "Load & play" : "No track"}
          >
            {isPlaying && hasMedia ? (
              <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <rect x={6} y={4} width={4} height={16} />
                <rect x={14} y={4} width={4} height={16} />
              </svg>
            ) : (
              <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <polygon points="5 3 19 12 5 21 5 3" />
              </svg>
            )}
          </button>

          <button
            type="button"
            className={cn("inline-flex h-9 w-9 items-center justify-center rounded-lg border transition disabled:cursor-not-allowed disabled:opacity-40", theme.softButton)}
            onClick={onSkipNext}
            disabled={!canControl || !hasMedia}
            title="Next track"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <polygon points="5 4 15 12 5 20 5 4" />
              <line x1={19} y1={5} x2={19} y2={19} />
            </svg>
          </button>

          <button
            type="button"
            className={cn(
              "inline-flex h-9 w-9 items-center justify-center rounded-lg border transition",
              theme.softButton,
              playlistMode === "once" && "opacity-40"
            )}
            style={playlistMode === "loop-playlist" ? { borderColor: accent, color: accent } : undefined}
            onClick={onPlaylistModeChange}
            title={
              playlistMode === "sequential"
                ? "Sequential: advances to next playlist — click to loop"
                : playlistMode === "loop-playlist"
                ? "Looping playlist — click to play once"
                : "Play once — click for sequential"
            }
          >
            {playlistMode === "sequential" && (
              <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 2l4 4-4 4" />
                <path d="M3 11V9a4 4 0 0 1 4-4h14" />
                <path d="M7 22l-4-4 4-4" />
                <path d="M21 13v2a4 4 0 0 1-4 4H3" />
              </svg>
            )}
            {playlistMode === "loop-playlist" && (
              <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 2l4 4-4 4" />
                <path d="M3 11V9a4 4 0 0 1 4-4h14" />
                <path d="M7 22l-4-4 4-4" />
                <path d="M21 13v2a4 4 0 0 1-4 4H3" />
                <path d="M11 17V7l-2 2" />
              </svg>
            )}
            {playlistMode === "once" && (
              <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 2l4 4-4 4" />
                <path d="M3 11V9a4 4 0 0 1 4-4h14" />
                <path d="M7 22l-4-4 4-4" />
                <path d="M21 13v2a4 4 0 0 1-4 4H3" />
                <line x1="2" y1="2" x2="22" y2="22" />
              </svg>
            )}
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
  );
}
