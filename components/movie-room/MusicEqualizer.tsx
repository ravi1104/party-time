"use client";

import type { CSSProperties } from "react";

// Each bar: delay (negative = already mid-cycle for immediate motion), duration, scaleY range
const BARS = [
  { delay: 0,    dur: 400, lo: 0.12, hi: 0.82 },
  { delay: -80,  dur: 350, lo: 0.30, hi: 1.00 },
  { delay: -160, dur: 480, lo: 0.08, hi: 0.68 },
  { delay: -40,  dur: 420, lo: 0.20, hi: 0.90 },
  { delay: -120, dur: 370, lo: 0.35, hi: 0.95 },
  { delay: -200, dur: 460, lo: 0.15, hi: 0.75 },
  { delay: -60,  dur: 395, lo: 0.25, hi: 0.88 },
  { delay: -140, dur: 440, lo: 0.10, hi: 0.80 },
  { delay: -20,  dur: 410, lo: 0.28, hi: 0.92 },
  { delay: -100, dur: 500, lo: 0.18, hi: 0.72 },
  { delay: -180, dur: 360, lo: 0.32, hi: 0.96 },
  { delay: -50,  dur: 430, lo: 0.14, hi: 0.84 },
];

interface MusicEqualizerProps {
  isPlaying: boolean;
  accentColor?: string;
  className?: string;
}

export function MusicEqualizer({ isPlaying, accentColor = "#a855f7", className }: MusicEqualizerProps) {
  return (
    <div
      className={`flex items-end gap-[2px]${className ? ` ${className}` : ""}`}
      style={{ height: 20 }}
      aria-hidden
    >
      {BARS.map((bar, i) => (
        <div
          key={i}
          className="music-eq-bar"
          style={
            {
              "--eq-lo": bar.lo,
              "--eq-hi": bar.hi,
              animationDelay: `${bar.delay}ms`,
              animationDuration: `${bar.dur}ms`,
              animationPlayState: isPlaying ? "running" : "paused",
              background: accentColor,
              opacity: isPlaying ? 1 : 0.35,
              transition: "opacity 0.3s ease",
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
