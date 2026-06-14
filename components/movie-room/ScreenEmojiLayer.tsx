"use client";

import type { CSSProperties } from "react";
import type { ScreenEmoji } from "./types";
import { cn } from "./theme";

interface ScreenEmojiLayerProps {
  emojis: ScreenEmoji[];
}

export function ScreenEmojiLayer({ emojis }: ScreenEmojiLayerProps) {
  if (!emojis.length) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-99999 overflow-clip" aria-hidden="true">
      {emojis.map((item) => {
        const animation = item.animation ?? "zigzag";

        return (
          <span
            key={item.id}
            className={cn(
              "screen-party-emoji",
              item.variant === "projectile" && "screen-party-emoji-projectile",
              (item.variant !== "projectile" || animation === "explode" || animation === "meteor" || animation === "rain" || animation === "nova") &&
                `screen-party-emoji-${animation}`
            )}
            style={
              {
                left: `${item.left}%`,
                top: `${item.top}%`,
                "--emoji-start-left": `${item.startLeft ?? item.left}%`,
                "--emoji-start-top": `${item.startTop ?? item.top}%`,
                "--emoji-start-x": `${(item.startLeft ?? item.left) - item.left}vw`,
                "--emoji-start-y": `${(item.startTop ?? item.top) - item.top}dvh`,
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
        );
      })}
    </div>
  );
}
