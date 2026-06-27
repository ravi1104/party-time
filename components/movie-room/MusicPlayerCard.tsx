"use client";

import { useState, useEffect, useRef, type CSSProperties } from "react";
import { useLocalStorage } from "@/lib/use-local-storage";
import { createPortal } from "react-dom";
import { Layers, Moon, Pause, Play, RefreshCw, SkipBack, SkipForward, X, Maximize2, Minimize2 } from "lucide-react";
import { cn, getSwatchColor, type MovieRoomTheme } from "./theme";
import { MusicProgressBar } from "./MusicProgressBar";

type NightModeType = "dark" | "background" | null;

interface MusicPlayerCardProps {
  isPlaying: boolean;
  trackTitle: string;
  playlistName?: string;
  canControl: boolean;
  hasMedia: boolean;
  hasPlaylists: boolean;
  canLoadAndPlay: boolean;
  theme: MovieRoomTheme;
  cardClassName?: string;
  iconButtonClass?: string;
  currentTime: number;
  duration: number;
  backgroundUrl?: string | null;
  canUsePlaybackControls: boolean;
  isFullscreen: boolean;
  onPlayPause: () => void;
  onSkipNext: () => void;
  onSkipPrev: () => void;
  onLoadAndPlay: () => void;
  onSeekTo: (seconds: number) => void;
  onForceSync?: () => void;
  onToggleFullscreen: () => void;
  onNightModeChange?: (mode: NightModeType) => void;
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
  hasMedia,
  hasPlaylists,
  canControl,
  canLoadAndPlay,
  theme,
  cardClassName,
  iconButtonClass: iconBtnCls,
  currentTime,
  duration,
  backgroundUrl,
  canUsePlaybackControls,
  isFullscreen,
  onPlayPause,
  onSkipNext,
  onSkipPrev,
  onLoadAndPlay,
  onSeekTo,
  onForceSync,
  onToggleFullscreen,
  onNightModeChange,
}: MusicPlayerCardProps) {
  const [nightMode, setNightMode] = useLocalStorage<NightModeType>("party-time:night-light", null);
  const [showModeModal, setShowModeModal] = useState(false);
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

  const handleMoonClick = () => {
    if (nightMode) {
      handleWakeUp();
    } else {
      setShowModeModal(true);
    }
  };

  const selectMode = (mode: "dark" | "background") => {
    setShowModeModal(false);
    setNightMode(mode);
    onNightModeChange?.(mode);
    if (mode === "dark") {
      const isMobile = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
      if (isMobile && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
    }
  };

  const handleWakeUp = () => {
    setNightMode(null);
    onNightModeChange?.(null);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  };

  const displayTitle = hasMedia ? trackTitle : canLoadAndPlay ? "Click play to load & play" : "No track loaded";
  const accent = getSwatchColor(theme.swatch);

  const fallback = "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/8 bg-white/4 text-white/50 transition hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-40";
  const ctrlBtn = iconBtnCls ?? fallback;

  const bgStyle: CSSProperties = backgroundUrl
    ? { backgroundImage: `url("${backgroundUrl.replaceAll('"', '%22')}")`, backgroundSize: "cover", backgroundPosition: "center" }
    : { background: "linear-gradient(135deg, #0f0a1e 0%, #1a0f30 50%, #0d0820 100%)" };

  return (
    <>
      {/* ── Night mode picker modal ── */}
      {showModeModal && typeof document !== "undefined" && createPortal(
        <div
          className="fixed inset-0 z-9999 flex items-center justify-center bg-black/70 backdrop-blur-sm"
          onClick={(e) => { if (e.target === e.currentTarget) setShowModeModal(false); }}
        >
          <div className="w-72 rounded-2xl border border-white/10 bg-zinc-900/95 p-5 shadow-2xl backdrop-blur-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Night Mode</h3>
              <button
                type="button"
                className="flex h-6 w-6 items-center justify-center rounded-full text-white/40 hover:text-white"
                onClick={() => setShowModeModal(false)}
              >
                <X size={14} />
              </button>
            </div>

            <div className="flex gap-3">
              {/* Dark option */}
              <button
                type="button"
                className="flex flex-1 flex-col items-center gap-2 rounded-xl border border-white/10 bg-white/4 p-4 text-center transition hover:border-white/25 hover:bg-white/8"
                onClick={() => selectMode("dark")}
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-800">
                  <Moon size={20} className="text-yellow-300" />
                </div>
                <span className="text-sm font-semibold text-white">Dark</span>
                <span className="text-[11px] leading-tight text-white/45">Full black overlay</span>
              </button>

              {/* Background option */}
              <button
                type="button"
                className="flex flex-1 flex-col items-center gap-2 rounded-xl border border-white/10 bg-white/4 p-4 text-center transition hover:border-purple-500/40 hover:bg-purple-500/8"
                onClick={() => selectMode("background")}
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-purple-900/60">
                  <Layers size={20} className="text-purple-300" />
                </div>
                <span className="text-sm font-semibold text-white">Background</span>
                <span className="text-[11px] leading-tight text-white/45">Cinematic wallpaper</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── Dark mode overlay ── */}
      {nightMode === "dark" && typeof document !== "undefined" && createPortal(
        <div
          className="fixed inset-0 z-9999 bg-black cursor-pointer"
          onClick={handleWakeUp}
        />,
        document.body
      )}

      {/* ── Background / cinematic mode ── */}
      {nightMode === "background" && typeof document !== "undefined" && createPortal(
        <div
          className="fixed inset-0 z-9999 flex flex-col items-center justify-end pb-14"
          style={bgStyle}
        >
          {/* Gradient fade at bottom so controls are legible over any wallpaper */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-48 bg-linear-to-t from-black/80 to-transparent" />

          {/* Track info */}
          <p
            className="relative z-10 mb-5 max-w-xs px-4 text-center text-base font-semibold text-white/90 drop-shadow-lg line-clamp-2"
            style={{ textShadow: "0 2px 12px rgba(0,0,0,0.8)" }}
          >
            {displayTitle}
          </p>

          {/* Floating controls pill */}
          <div className="relative z-10 flex items-center gap-3 rounded-2xl border border-white/15 bg-black/50 px-6 py-3 shadow-2xl backdrop-blur-md">
            <button
              type="button"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-white/70 transition hover:bg-white/10 hover:text-white disabled:opacity-30"
              onClick={onSkipPrev}
              disabled={!canControl || (!hasMedia && !hasPlaylists)}
              title="Previous"
            >
              <SkipBack size={18} />
            </button>

            <button
              type="button"
              className="flex h-12 w-12 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition hover:bg-white/20 disabled:opacity-30"
              onClick={hasMedia ? onPlayPause : canLoadAndPlay ? onLoadAndPlay : undefined}
              disabled={!canControl || (!hasMedia && !canLoadAndPlay)}
              title={isPlaying ? "Pause" : "Play"}
              style={{ boxShadow: `0 0 16px ${accent}55` }}
            >
              {isPlaying ? <Pause size={20} /> : <Play size={20} />}
            </button>

            <button
              type="button"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-white/70 transition hover:bg-white/10 hover:text-white disabled:opacity-30"
              onClick={onSkipNext}
              disabled={!canControl || (!hasMedia && !hasPlaylists)}
              title="Next"
            >
              <SkipForward size={18} />
            </button>

            <div className="mx-1 h-5 w-px bg-white/15" />

            <button
              type="button"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-white/70 transition hover:bg-white/10 hover:text-white disabled:opacity-30"
              disabled={isSyncing || !hasMedia}
              title="Sync"
              onClick={async () => {
                if (!onForceSync) return;
                setIsSyncing(true);
                try { await Promise.resolve(onForceSync()); } finally { setIsSyncing(false); }
              }}
            >
              <RefreshCw size={16} className={isSyncing ? "animate-spin" : undefined} />
            </button>

            <button
              type="button"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-white/50 transition hover:bg-white/10 hover:text-white"
              onClick={handleWakeUp}
              title="Exit night mode"
            >
              <X size={16} />
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* ── Main player card ── */}
      <div id="music-player" className="w-full select-none">
        <div className={cn(
          "z-30 flex flex-wrap items-center w-full gap-x-2 gap-y-1 px-2 py-1 sm:h-14 sm:flex-nowrap sm:py-0 max-sm:justify-center",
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
              disabled={!hasMedia && !hasPlaylists}
              title="Previous track"
            >
              <SkipBack size={16} />
            </button>

            {/* Vinyl disc — click to play/pause */}
            <button
              id="vinyl-disk"
              type="button"
              className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full disabled:opacity-50"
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
              <div className="absolute inset-0 flex items-center justify-center rounded-full opacity-0 transition-opacity hover:opacity-100 bg-black/40">
                {isPlaying && hasMedia ? <Pause size={16} className="text-white" /> : <Play size={16} className="text-white" />}
              </div>
              <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-zinc-400 bg-white shadow-sm" />
            </button>

            <button
              type="button"
              className={ctrlBtn}
              onClick={onSkipNext}
              disabled={!hasMedia && !hasPlaylists}
              title="Next track"
            >
              <SkipForward size={16} />
            </button>

            <button
              type="button"
              className={ctrlBtn}
              onClick={onToggleFullscreen}
              disabled={!hasMedia}
              title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            >
              {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>

            <button
              type="button"
              className={cn(ctrlBtn, nightMode && "border-yellow-400 text-yellow-400")}
              onClick={handleMoonClick}
              title={nightMode ? "Exit night mode" : "Night mode"}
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
        {hasMedia ? (
          <div className="mt-3 px-3 sm:px-0">
            <MusicProgressBar
              currentTime={currentTime}
              duration={duration}
              canSeek={canUsePlaybackControls}
              onSeekTo={onSeekTo}
              accentColor={accent}
              className="w-full"
            />
          </div>
        ) : null}
      </div>
    </>
  );
}
