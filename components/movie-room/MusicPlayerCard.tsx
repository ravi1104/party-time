"use client";

import { useState, useEffect, useRef, type CSSProperties } from "react";
import { useLocalStorage } from "@/lib/use-local-storage";
import { createPortal } from "react-dom";
import { Moon, Pause, Play, RefreshCw, SkipBack, SkipForward } from "lucide-react";
import { cn, getSwatchColor, type MovieRoomTheme } from "./theme";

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
  currentTime: number;
  duration: number;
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
    {[50, 42, 34, 26, 18].map((r) => (
      <circle key={r} cx={64} cy={64} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={1} />
    ))}
    <circle cx={64} cy={64} r={16} fill="#9333ea" fillOpacity="0.85" />
    <circle cx={64} cy={64} r={10} fill="#7c22cc" />
    <path d="M0 128 Q32 64 64 128 T128 128" fill="rgba(147,51,234,0.18)" />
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
  currentTime,
  duration,
  onPlayPause,
  onSkipNext,
  onSkipPrev,
  onLoadAndPlay,
  onSeekTo,
  onForceSync,
}: MusicPlayerCardProps) {
  const [isNightLight, setIsNightLight] = useLocalStorage("party-time:night-light", false);
  const [isSyncing, setIsSyncing] = useState(false);

  const vinylRef = useRef<HTMLDivElement>(null);
  const rotRef = useRef(0);
  const rafRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!isPlaying) return;
    const DEGREES_PER_MS = (8 * 360) / 60_000;
    let lastTs: number | undefined;
    const animate = (ts: number) => {
      if (lastTs !== undefined) {
        rotRef.current = (rotRef.current + (ts - lastTs) * DEGREES_PER_MS) % 360;
        if (vinylRef.current) vinylRef.current.style.transform = `rotate(${rotRef.current}deg)`;
      }
      lastTs = ts;
      rafRef.current = requestAnimationFrame(animate);
    };
    rafRef.current = requestAnimationFrame(animate);
    return () => { if (rafRef.current !== undefined) cancelAnimationFrame(rafRef.current); };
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

  const fallback = "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/8 bg-white/4 text-white/50 transition hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-40";
  const ctrlBtn = iconBtnCls ?? fallback;

  return (
    <>
      {isNightLight && typeof document !== "undefined" && createPortal(
        <div
          className="fixed inset-0 z-9999 bg-black cursor-pointer"
          onClick={handleWakeUp}
        />,
        document.body
      )}

      <div id="music-player" className="w-full select-none">
        <div className={cn(
          "z-30 flex flex-wrap items-center w-full gap-x-2 gap-y-1.5 px-3 py-2 sm:h-16 sm:flex-nowrap sm:py-0 max-sm:justify-center",
          cardClassName ?? cn("rounded-2xl border shadow-md shadow-black/20", theme.modal)
        )}>

          {/* Track info */}
          <div className="hidden sm:flex sm:order-2 min-w-0 flex-1 items-center gap-2">
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 text-xs font-bold leading-tight">{displayTitle}</p>
            </div>
          </div>

          {/* Playback controls */}
          <div id="playback-controls" className="order-2 flex shrink-0 items-center gap-2 sm:order-1">
            <button
              type="button"
              className={ctrlBtn}
              onClick={onSkipPrev}
              disabled={!canControl || !hasMedia}
              title="Previous track"
            >
              <SkipBack size={16} />
            </button>

            {/* Vinyl disc — click to play/pause */}
            <button
              id="vinyl-disk"
              type="button"
              className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full disabled:opacity-50"
              onClick={hasMedia ? onPlayPause : canLoadAndPlay ? onLoadAndPlay : undefined}
              disabled={!hasMedia && !canLoadAndPlay}
              title={hasMedia ? (isPlaying ? "Pause" : "Play") : canLoadAndPlay ? "Load & play" : "No track"}
              style={isPlaying && hasMedia ? ({ "--vinyl-glow": `${accent}88` } as CSSProperties) : undefined}
            >
              <div
                ref={vinylRef}
                className={cn(
                  "h-full w-full rounded-full border-4 border-zinc-600/60 shadow-md transition-shadow duration-700",
                  isPlaying && hasMedia && "vinyl-playing"
                )}
              >
                <VinylSVG />
              </div>
              {/* Overlay icon on hover */}
              <div className="absolute inset-0 flex items-center justify-center rounded-full opacity-0 transition-opacity hover:opacity-100 bg-black/40">
                {isPlaying && hasMedia ? <Pause size={16} className="text-white" /> : <Play size={16} className="text-white" />}
              </div>
              {/* Center spindle */}
              <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-zinc-400 bg-white shadow-sm" />
            </button>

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

        </div>

      </div>
    </>
  );
}
