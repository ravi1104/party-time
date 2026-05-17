"use client";

import type { CSSProperties } from "react";
import type { ScreenEmoji } from "./types";

interface ScreenEmojiLayerProps {
  emojis: ScreenEmoji[];
}

export function ScreenEmojiLayer({ emojis }: ScreenEmojiLayerProps) {
  if (!emojis.length) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-hidden="true">
      {emojis.map((item) => (
        <span
          key={item.id}
          className="screen-party-emoji"
          style={
            {
              left: `${item.left}%`,
              top: `${item.top}%`,
              fontSize: `${item.size}px`,
              animationDelay: `${item.delay}s`,
              animationDuration: `${item.duration}s`,
              "--emoji-drift": `${item.drift}px`,
              "--emoji-spin": `${item.spin}deg`,
            } as CSSProperties
          }
        >
          {item.emoji}
        </span>
      ))}
    </div>
  );
}

