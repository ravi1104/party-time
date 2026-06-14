"use client";

import { useState, useEffect, useRef, type CSSProperties } from "react";
import { useLocalStorage } from "@/lib/use-local-storage";
import { createPortal } from "react-dom";
import { Moon, Pause, Play, RefreshCw, SkipBack, SkipForward } from "lucide-react";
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
  iconButtonClass?: string;
  localVolume: number;
  currentTime: number;
  duration: number;
  onLocalVolumeChange: (value: number) => void;
  onCommitVolume: () => void;
  onPlayPause: () => void;
  onSkipNext: () => void;
  onSkipPrev: () => void;
  onLoadAndPlay: () => void;
  onSeekTo: (seconds: number) => void;
  onForceSync?: () => void;
}

const VinylSVG = () => (
  <svg viewBox="0 0 128 128" className="h-full w-full rounded-full">
    <defs>
      <radialGradient id="vg" cx="50%" cy="50%" r="50%">
        <stop offset="0%"  stopColor="#2d1a4a" />
        <stop offset="35%" stopColor="#1a0f30" />
        <stop offset="100%" stopColor="#0d0820" />
      </radialGradient>
    </defs>
    <rect width={128} height={128} fill="url(#vg)" rx="64" />
    {/* Groove rings */}
    {[50, 42, 34, 26, 18].map((r) => (
      <circle key={r} cx={64} cy={64} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={1} />
    ))}
    {/* Label area */}
    <circle cx={64} cy={64} r={16} fill="#9333ea" fillOpacity="0.85" />
    <circle cx={64} cy={64} r={10} fill="#7c22cc" />
    {/* Highlight lines */}
    <path d="M0 128 Q32 64 64 128 T128 128" fill="rgba(147,51,234,0.18)" />
    <path d="M0 128 Q48 48 64 128 T128 128" fill="rgba(168,85,247,0.12)" />
    {/* Shine */}
    <ellipse cx={48} cy={38} rx={18} ry={8} fill="white" fillOpacity="0.06" transform="rotate(-30 48 38)" />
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
  iconButtonClass: iconBtnCls,
  localVolume,
  currentTime,
  duration,
  onLocalVolumeChange,
  onCommitVolume,
  onPlayPause,
  onSkipNext,
  onSkipPrev,
  onLoadAndPlay,
  onSeekTo,
  onForceSync,
}: MusicPlayerCardProps) {
  const [isNightLight, setIsNightLight] = useLocalStorage("party-time:night-light", false);
  const [isSyncing, setIsSyncing] = useState(false);

  // Smooth vinyl rotation that doesn't snap on play/pause
  const vinylRef = useRef<HTMLDivElement>(null);
  const rotRef = useRef(0);
  const rafRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!isPlaying) return;

    // ~8 RPM (one rotation every ~7.5s) — visually pleasing speed
    const DEGREES_PER_MS = (8 * 360) / 60_000;
    let lastTs: number | undefined;

    const animate = (ts: number) => {
      if (lastTs !== undefined) {
        rotRef.current = (rotRef.current + (ts - lastTs) * DEGREES_PER_MS) % 360;
        if (vinylRef.current) {
          vinylRef.current.style.transform = `rotate(${rotRef.current}deg)`;
        }
      }
      lastTs = ts;
      rafRef.current = requestAnimationFrame(animate);
    };

    rafRef.current = requestAnimationFrame(animate);
    return () => {
      if (rafRef.current !== undefined) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying]);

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

  const fallback = cn(
    "inline-flex h-10 w-10 min-h-0 shrink-0 items-center justify-center rounded-md border p-0 transition-all duration-150 ease-out disabled:cursor-not-allowed disabled:opacity-50",
    theme.softButton
  );
  const ctrlBtn = iconBtnCls ?? fallback;
  const ctrlBtnPlay = cn(ctrlBtn, "h-12! w-12! relative overflow-visible");

  return (
    <>
      {isNightLight && typeof document !== "undefined" && createPortal(
        <div
          className="fixed inset-0 z-[9999] bg-black cursor-pointer"
          onClick={handleWakeUp}
        />,
        document.body
      )}

      <div id="music-player" className="w-full select-none">
        <div className={cn(
          "z-30 flex flex-wrap items-center w-full gap-x-2 gap-y-1.5 px-3 py-2.5 sm:h-20 sm:flex-nowrap sm:py-0 max-sm:justify-center",
          cardClassName ?? cn("rounded-2xl border shadow-md shadow-black/20", theme.panelStrong)
        )}>

          {/* Track info */}
          <div className="hidden sm:flex sm:order-2 min-w-0 flex-1 items-center gap-2">
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 text-xs font-bold leading-tight">{displayTitle}</p>
            </div>
          </div>

          {/* Vinyl disk — smooth RAF rotation */}
          <div id="vinyl-disk" className="relative order-2 flex shrink-0 items-center justify-center w-16 h-16 sm:order-1">
            <div
              ref={vinylRef}
              className={cn(
                "h-full w-full rounded-full border-4 border-zinc-600/60 shadow-md transition-shadow duration-700",
                isPlaying && hasMedia && "vinyl-playing"
              )}
              style={
                isPlaying && hasMedia
                  ? ({ "--vinyl-glow": `${accent}88` } as CSSProperties)
                  : undefined
              }
            >
              <VinylSVG />
            </div>
            {/* Center spindle */}
            <div className="absolute z-10 w-3 h-3 bg-white border-2 rounded-full shadow-sm border-zinc-400 top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
          </div>

          {/* Playback controls */}
          <div id="playback-controls" className="order-3 flex shrink-0 items-center gap-2">
            <button
              type="button"
              className={ctrlBtn}
              onClick={onSkipPrev}
              disabled={!canControl || !hasMedia}
              title="Previous track"
            >
              <SkipBack size={16} />
            </button>

            {/* Play/pause with pulse ring when playing */}
            <div className="relative flex items-center justify-center">
              {isPlaying && hasMedia && (
                <span
                  className="play-pulse-ring pointer-events-none absolute inset-0 rounded-md border-2"
                  style={{ borderColor: accent }}
                />
              )}
              <button
                type="button"
                className={ctrlBtnPlay}
                onClick={hasMedia ? onPlayPause : canLoadAndPlay ? onLoadAndPlay : undefined}
                disabled={!hasMedia && !canLoadAndPlay}
                title={hasMedia ? (isPlaying ? "Pause" : "Play") : canLoadAndPlay ? "Load & play" : "No track"}
                style={isPlaying && hasMedia ? { boxShadow: `0 0 0 2px ${accent}55` } : undefined}
              >
                {isPlaying && hasMedia ? <Pause size={20} /> : <Play size={20} />}
              </button>
            </div>

            <button
              type="button"
              className={ctrlBtn}
              onClick={onSkipNext}
              disabled={!canControl || !hasMedia}
              title="Next track"
            >
              <SkipForward size={16} />
            </button>

            <button
              type="button"
              className={cn(ctrlBtn, isNightLight && "border-yellow-400 text-yellow-400")}
              onClick={handleNightLight}
              title="Night light — click screen to wake"
            >
              <Moon size={16} />
            </button>

            <button
              type="button"
              className={ctrlBtn}
              disabled={isSyncing || !hasMedia}
              title="Sync to server time"
              onClick={async () => {
                if (!onForceSync) return;
                setIsSyncing(true);
                try { await Promise.resolve(onForceSync()); } finally { setIsSyncing(false); }
              }}
            >
              <RefreshCw size={16} className={isSyncing ? "animate-spin" : undefined} />
            </button>
          </div>

          {/* Volume */}
          <div id="volume-control" className="order-4 flex w-28 shrink-0 items-center">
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
