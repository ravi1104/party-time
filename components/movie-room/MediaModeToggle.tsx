"use client";

import type { CSSProperties } from "react";
import { cn } from "./theme";

interface MediaModeToggleProps {
  value: "youtube" | "stream";
  onChange: (value: "youtube" | "stream") => void;
  accentColor?: string;
}

export function MediaModeToggle({ value, onChange, accentColor }: MediaModeToggleProps) {
  const isStream = value === "stream";

  return (
    <div
      className="mm-wrapper"
      style={accentColor ? ({ "--mm-accent": accentColor } as CSSProperties) : undefined}
    >
      <span className={cn("mm-side-label", !isStream && "mm-side-label--active")}>
        YouTube
      </span>
      <label className="mm-label">
        <span className="mm-toggle-wrap">
          <input
            className="mm-toggle"
            type="checkbox"
            checked={isStream}
            onChange={(e) => onChange(e.target.checked ? "stream" : "youtube")}
          />
        </span>
      </label>
      <span className={cn("mm-side-label", isStream && "mm-side-label--active")}>
        Stream
      </span>
    </div>
  );
}
