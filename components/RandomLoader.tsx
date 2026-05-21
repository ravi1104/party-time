"use client";

import { useEffect, useState } from "react";

const LOADER_VARIANTS = ["spinner", "bars", "dots", "music"] as const;
const LOADER_STORAGE_KEY = "party-time-loader-variant";

type LoaderVariant = (typeof LOADER_VARIANTS)[number];

type RandomLoaderProps = {
  label?: string;
  size?: number;
};

function pickVariant(): LoaderVariant {
  return LOADER_VARIANTS[Math.floor(Math.random() * LOADER_VARIANTS.length)];
}

function useLoaderVariant() {
  const [variant, setVariant] = useState<LoaderVariant>("music");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem(LOADER_STORAGE_KEY) as LoaderVariant | null;
    const value = saved && LOADER_VARIANTS.includes(saved as LoaderVariant) ? saved : pickVariant();
    window.localStorage.setItem(LOADER_STORAGE_KEY, value);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setVariant(value);
  }, []);

  return variant;
}

export default function RandomLoader({ label = "Loading", size = 56 }: RandomLoaderProps) {
  const variant = useLoaderVariant();

  if (variant === "bars") {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={label}>
        <rect x="14" y="14" width="8" height="36" rx="4" fill="hsl(216, 95%, 65%)">
          <animate attributeName="height" values="16;44;16" dur="1s" repeatCount="indefinite" />
          <animate attributeName="y" values="30;10;30" dur="1s" repeatCount="indefinite" />
        </rect>
        <rect x="28" y="14" width="8" height="36" rx="4" fill="hsl(189, 95%, 60%)">
          <animate attributeName="height" values="28;52;28" dur="1s" begin="0.15s" repeatCount="indefinite" />
          <animate attributeName="y" values="18;6;18" dur="1s" begin="0.15s" repeatCount="indefinite" />
        </rect>
        <rect x="42" y="14" width="8" height="36" rx="4" fill="hsl(162, 95%, 60%)">
          <animate attributeName="height" values="16;44;16" dur="1s" begin="0.3s" repeatCount="indefinite" />
          <animate attributeName="y" values="30;10;30" dur="1s" begin="0.3s" repeatCount="indefinite" />
        </rect>
      </svg>
    );
  }

  if (variant === "dots") {
    return (
      <svg width={size} height={size} viewBox="0 0 120 30" role="img" aria-label={label}>
        <circle cx="15" cy="15" r="10" fill="hsl(216, 95%, 65%)">
          <animate attributeName="cy" values="15;5;15" dur="0.8s" repeatCount="indefinite" />
        </circle>
        <circle cx="60" cy="15" r="10" fill="hsl(189, 95%, 60%)">
          <animate attributeName="cy" values="15;25;15" dur="0.8s" begin="0.2s" repeatCount="indefinite" />
        </circle>
        <circle cx="105" cy="15" r="10" fill="hsl(162, 95%, 60%)">
          <animate attributeName="cy" values="15;5;15" dur="0.8s" begin="0.4s" repeatCount="indefinite" />
        </circle>
      </svg>
    );
  }

  if (variant === "music") {
    const iconSize = Math.max(14, Math.round(size * 0.45));

    return (
      <>
        <style>{`
          @keyframes musicPulse {
            0%, 100% { transform: translateY(0); }
            50% { transform: translateY(-3px); }
          }
        `}</style>
        <div
          className="flex shrink-0 items-center justify-center rounded-md bg-linear-to-r from-cyan-300 via-sky-300 to-cyan-200 text-slate-950 shadow-lg shadow-cyan-300/20"
          style={{ width: size, height: size }}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width={iconSize}
            height={iconSize}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            style={{ animation: "musicPulse 1.8s ease-in-out infinite" }}
          >
            <path d="M9 18V5l12-2v13" />
            <circle cx="6" cy="18" r="3" />
            <circle cx="18" cy="16" r="3" />
          </svg>
        </div>
      </>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 44 44" role="img" aria-label={label}>
      <g fill="none" strokeWidth="4" strokeLinecap="round">
        <circle cx="22" cy="22" r="18" stroke="hsla(216, 95%, 65%, 0.25)" />
        <path
          d="M22 4a18 18 0 0 1 0 36"
          stroke="hsl(216, 95%, 65%)"
          strokeDasharray="28 114"
        >
          <animateTransform attributeName="transform" type="rotate" from="0 22 22" to="360 22 22" dur="1s" repeatCount="indefinite" />
        </path>
      </g>
    </svg>
  );
}
