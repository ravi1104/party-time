"use client";

import { useLocalStorage } from "@/lib/use-local-storage";
import { X } from "lucide-react";
import { cn } from "./theme";
import type { MovieRoomTheme } from "./theme";

const BANDS = [
  { label: "Sub",  freq: 60,    type: "lowshelf"  as BiquadFilterType, Q: 0.7 },
  { label: "Bass", freq: 250,   type: "peaking"   as BiquadFilterType, Q: 1.2 },
  { label: "Mid",  freq: 1000,  type: "peaking"   as BiquadFilterType, Q: 1.0 },
  { label: "Trbl", freq: 4000,  type: "peaking"   as BiquadFilterType, Q: 1.2 },
  { label: "Air",  freq: 12000, type: "highshelf" as BiquadFilterType, Q: 0.7 },
] as const;

type Gains = [number, number, number, number, number];

const PRESETS: Record<string, Gains> = {
  "Flat":         [  0,  0,  0,  0,  0 ],
  "Bass Boost":   [ +7, +5, -1, -1,  0 ],
  "Treble Boost": [  0, -1,  0, +5, +7 ],
  "Pop":          [ -1, +3, +2, +3, -1 ],
  "Rock":         [ +4, +3, -1, +3, +4 ],
  "Electronic":   [ +5, +4, +1, +3, +4 ],
  "Vocal":        [ -2, -2, +5, +4,  0 ],
};

function freqX(f: number) {
  return (Math.log10(f) - Math.log10(20)) / (Math.log10(20000) - Math.log10(20));
}
function gainY(g: number) { return (12 - g) / 24; }

function buildCurvePath(gains: Gains, W: number, H: number) {
  const pts = BANDS.map((b, i) => ({ x: freqX(b.freq) * W, y: gainY(gains[i]) * H }));
  const all = [{ x: 0, y: gainY(gains[0]) * H }, ...pts, { x: W, y: gainY(gains[4]) * H }];
  let d = `M ${all[0].x.toFixed(1)} ${all[0].y.toFixed(1)}`;
  for (let i = 0; i < all.length - 1; i++) {
    const mx = ((all[i].x + all[i + 1].x) / 2).toFixed(1);
    d += ` C ${mx} ${all[i].y.toFixed(1)}, ${mx} ${all[i + 1].y.toFixed(1)}, ${all[i + 1].x.toFixed(1)} ${all[i + 1].y.toFixed(1)}`;
  }
  return d;
}

interface EqualizerPanelProps {
  accentColor: string;
  theme: MovieRoomTheme;
  onClose: () => void;
}

export function EqualizerPanel({ accentColor, theme, onClose }: EqualizerPanelProps) {
  const [gains, setGains] = useLocalStorage<Gains>("party-time:eq-gains", [0, 0, 0, 0, 0]);
  const [activePreset, setActivePreset] = useLocalStorage("party-time:eq-preset", "Flat");

  const updateGain = (idx: number, val: number) => {
    const next = [...gains] as Gains;
    next[idx] = val;
    setGains(next);
    setActivePreset("");
  };

  const applyPreset = (name: string) => {
    const g = PRESETS[name];
    if (!g) return;
    setGains([...g] as Gains);
    setActivePreset(name);
  };

  const W = 280, H = 72;
  const curvePath = buildCurvePath(gains, W, H);
  const areaPath = `${curvePath} L ${W} ${H} L 0 ${H} Z`;
  const midY = (H / 2).toFixed(1);

  return (
    <div className={cn("rounded-2xl border shadow-2xl shadow-black/40 p-3 backdrop-blur-xl", theme.panelStrong)}>
      {/* Header */}
      <div className="mb-2.5 flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-widest text-white/80">Equalizer</span>
        <button type="button" onClick={onClose} className="rounded-lg p-1 text-white/60 hover:text-white transition">
          <X size={13} />
        </button>
      </div>

      {/* EQ Curve */}
      <div className="mb-3 overflow-hidden rounded-xl border border-white/10 bg-black/30">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: 72 }}>
          <line x1={0} y1={midY} x2={W} y2={midY} stroke="rgba(255,255,255,0.12)" strokeDasharray="4 3" />
          <line x1={0} y1={2} x2={W} y2={2} stroke="rgba(255,255,255,0.05)" />
          <line x1={0} y1={H - 2} x2={W} y2={H - 2} stroke="rgba(255,255,255,0.05)" />
          {BANDS.map((b) => (
            <line key={b.freq} x1={(freqX(b.freq) * W).toFixed(1)} y1={0} x2={(freqX(b.freq) * W).toFixed(1)} y2={H} stroke="rgba(255,255,255,0.06)" />
          ))}
          <path d={areaPath} fill={`${accentColor}28`} />
          <path d={curvePath} fill="none" stroke={accentColor} strokeWidth={2} strokeLinejoin="round" />
          {BANDS.map((b, i) => (
            <circle key={b.freq} cx={(freqX(b.freq) * W).toFixed(1)} cy={(gainY(gains[i]) * H).toFixed(1)} r={3.5} fill={accentColor} stroke="rgba(0,0,0,0.5)" strokeWidth={1} />
          ))}
        </svg>
      </div>

      {/* Sliders */}
      <div className="mb-3 flex items-stretch justify-around gap-1">
        {BANDS.map((band, i) => (
          <div key={band.label} className="flex flex-col items-center gap-1">
            <span
              className="text-[9px] font-bold tabular-nums text-white/70"
              style={{ color: gains[i] !== 0 ? accentColor : undefined, minWidth: 26, textAlign: "center" }}
            >
              {gains[i] > 0 ? `+${gains[i]}` : gains[i]}
            </span>
            <div className="relative flex items-center justify-center" style={{ height: 80, width: 20 }}>
              <input
                type="range"
                min={-12}
                max={12}
                step={1}
                value={gains[i]}
                onChange={(e) => updateGain(i, Number(e.target.value))}
                className="eq-slider"
                aria-label={`${band.label} EQ gain`}
                style={{ accentColor } as React.CSSProperties}
              />
            </div>
            <span className="text-[10px] font-semibold text-white/85">{band.label}</span>
            <span className="text-[9px] text-white/50">
              {band.freq >= 1000 ? `${band.freq / 1000}k` : band.freq}
            </span>
          </div>
        ))}
      </div>

      {/* Presets */}
      <div className="flex flex-wrap gap-1">
        {Object.keys(PRESETS).map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => applyPreset(name)}
            className={cn(
              "rounded-full border px-2 py-0.5 text-[10px] font-semibold text-white transition",
              activePreset === name
                ? "border-transparent"
                : "border-white/15 opacity-55 hover:opacity-90"
            )}
            style={activePreset === name ? { background: accentColor } : undefined}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}
