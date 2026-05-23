"use client";

// import { DotLottieReact } from "@lottiefiles/dotlottie-react";

export type LottieBurst = {
  id: string;
  src: string;
  left: number;
  top: number;
  size: number;
};

interface LottieBurstLayerProps {
  bursts: LottieBurst[];
}

export function LottieBurstLayer({ bursts }: LottieBurstLayerProps) {
  if (!bursts.length) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-99999 overflow-hidden" aria-hidden="true">
      {bursts.map((burst) => (
        <div
          key={burst.id}
          className="absolute -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${burst.left}%`, top: `${burst.top}%`, width: burst.size, height: burst.size }}
        >
          {/* <DotLottieReact src={burst.src} autoplay loop={false} /> */}
        </div>
      ))}
    </div>
  );
}
