"use client";

import type { CSSProperties } from "react";

function formatTime(s: number): string {
  if (!isFinite(s) || s < 0) return "0:00";
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

interface MusicProgressBarProps {
  currentTime: number;
  duration: number;
  canSeek: boolean;
  onSeekTo: (seconds: number) => void;
  accentColor?: string;
  className?: string;
}

export function MusicProgressBar({
  currentTime,
  duration,
  canSeek,
  onSeekTo,
  accentColor = "#a855f7",
  className,
}: MusicProgressBarProps) {
  const max = Math.max(1, Math.floor(duration));
  const val = Math.max(0, Math.min(max, Math.floor(currentTime)));
  const pct = duration > 0 ? ((val / max) * 100).toFixed(2) : "0";
  const hasDuration = duration > 0;

  return (
    <div className={`flex items-center gap-2${className ? ` ${className}` : ""}`}>
      <span className="w-7 shrink-0 text-right font-mono text-[10px] tabular-nums opacity-50">
        {formatTime(currentTime)}
      </span>

      <div
        className="seek-bar"
        style={{ "--seek-pct": `${pct}%`, "--seek-color": accentColor } as CSSProperties}
      >
        <input
          type="range"
          className="seek-bar__range"
          min={0}
          max={max}
          value={val}
          step={1}
          disabled={!canSeek || !hasDuration}
          onChange={(e) => onSeekTo(Number(e.target.value))}
          aria-label="Seek"
        />
        <div className="seek-bar__track">
          <div className="seek-bar__fill" />
        </div>
      </div>

      <span className="w-7 shrink-0 font-mono text-[10px] tabular-nums opacity-30">
        {hasDuration ? formatTime(duration) : "--:--"}
      </span>
    </div>
  );
}
