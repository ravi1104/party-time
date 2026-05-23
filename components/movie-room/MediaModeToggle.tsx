"use client";

import type { CSSProperties } from "react";
import { cn } from "./theme";

interface MediaModeToggleProps {
  value: "youtube" | "embed";
  onChange: (value: "youtube" | "embed") => void;
  accentColor?: string;
}

export function MediaModeToggle({ value, onChange, accentColor }: MediaModeToggleProps) {
  const isEmbed = value === "embed";

  return (
    <div
      className="mm-wrapper"
      style={accentColor ? ({ "--mm-accent": accentColor } as CSSProperties) : undefined}
    >
      <span className={cn("mm-side-label", !isEmbed && "mm-side-label--active")}>
        YouTube
      </span>
      <label className="mm-label">
        <span className="mm-toggle-wrap">
          <input
            className="mm-toggle"
            type="checkbox"
            checked={isEmbed}
            onChange={(e) => onChange(e.target.checked ? "embed" : "youtube")}
          />
        </span>
      </label>
      <span className={cn("mm-side-label", isEmbed && "mm-side-label--active")}>
        Embed
      </span>
    </div>
  );
}
