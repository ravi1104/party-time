"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface Particle {
  id: number;
  emoji: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  spin: number;
  opacity: number;
  maxLife: number;
}

function initParticles(emoji: string, count: number): Particle[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = Math.random() * 2 * Math.PI;
    const speed = 2 + Math.random() * 9;
    return {
      id: i,
      emoji,
      x: 50,
      y: 50,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 3,
      size: 20 + Math.random() * 32,
      rotation: Math.random() * 360,
      spin: (Math.random() - 0.5) * 16,
      opacity: 1,
      maxLife: 55 + Math.floor(Math.random() * 45),
    };
  });
}

interface EmojiBurstProps {
  emoji: string;
  count?: number;
  onDone?: () => void;
}

export function EmojiBurst({ emoji, count = 55, onDone }: EmojiBurstProps) {
  const ptRef = useRef<Particle[]>(initParticles(emoji, count));
  const [, tick] = useState(0);
  const frameRef = useRef<number>(0);
  const ageRef = useRef(0);

  useEffect(() => {
    function animate() {
      ageRef.current++;
      let alive = false;

      ptRef.current = ptRef.current.map((p) => {
        const opacity = Math.max(0, 1 - ageRef.current / p.maxLife);
        if (opacity > 0) alive = true;
        return {
          ...p,
          x: p.x + p.vx * 0.38,
          y: p.y + p.vy * 0.38,
          vy: p.vy + 0.22,
          vx: p.vx * 0.97,
          rotation: p.rotation + p.spin,
          opacity,
        };
      });

      tick((n) => n + 1);

      if (alive) {
        frameRef.current = requestAnimationFrame(animate);
      } else {
        onDone?.();
      }
    }

    frameRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frameRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="pointer-events-none fixed inset-0 overflow-hidden"
      style={{ zIndex: 99999 }}
      aria-hidden
    >
      {ptRef.current
        .filter((p) => p.opacity > 0.01)
        .map((p) => (
          <span
            key={p.id}
            style={{
              position: "absolute",
              left: `${p.x}%`,
              top: `${p.y}%`,
              fontSize: p.size,
              opacity: p.opacity,
              transform: `rotate(${p.rotation}deg)`,
              userSelect: "none",
              willChange: "transform, opacity",
            }}
          >
            {p.emoji}
          </span>
        ))}
    </div>,
    document.body
  );
}

const CELEBRATE_EMOJIS = ["🎉", "🎊", "🥳", "✨", "💫", "🌟", "🎈", "🎆", "🎇", "🪅", "🎀", "🥂", "🏆", "🎁", "🪄"];

export interface CelebratePadProps {
  className?: string;
  bursts?: { id: number; emoji: string }[];
  onCelebrate?: (emoji: string) => void;
  onBurstDone?: (id: number) => void;
}

export function CelebratePad({ className, bursts: externalBursts, onCelebrate, onBurstDone }: CelebratePadProps) {
  const [localBursts, setLocalBursts] = useState<{ id: number; emoji: string }[]>([]);
  const localIdRef = useRef(0);

  const bursts = externalBursts ?? localBursts;

  function handleClick() {
    const emoji = CELEBRATE_EMOJIS[Math.floor(Math.random() * CELEBRATE_EMOJIS.length)];
    if (onCelebrate) {
      onCelebrate(emoji);
    } else {
      const id = ++localIdRef.current;
      setLocalBursts((prev) => [...prev, { id, emoji }]);
    }
  }

  function handleDone(id: number) {
    if (onBurstDone) {
      onBurstDone(id);
    } else {
      setLocalBursts((prev) => prev.filter((b) => b.id !== id));
    }
  }

  return (
    <>
      <div className={className}>
        <button
          type="button"
          className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-sm font-bold text-white transition hover:bg-white/20 active:scale-95"
          onClick={handleClick}
        >
          🎉 Celebrate
        </button>
      </div>
      {bursts.map((b) => (
        <EmojiBurst key={b.id} emoji={b.emoji} onDone={() => handleDone(b.id)} />
      ))}
    </>
  );
}
