"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { X, Wifi, WifiOff } from "lucide-react";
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
  "Flat":        [  0,  0,  0,  0,  0 ],
  "Bass Boost":  [ +7, +5, -1, -1,  0 ],
  "Treble Boost":[  0, -1,  0, +5, +7 ],
  "Pop":         [ -1, +3, +2, +3, -1 ],
  "Rock":        [ +4, +3, -1, +3, +4 ],
  "Electronic":  [ +5, +4, +1, +3, +4 ],
  "Vocal":       [ -2, -2, +5, +4,  0 ],
};

// Map frequency to 0–1 log position over 20Hz–20kHz
function freqX(f: number) {
  return (Math.log10(f) - Math.log10(20)) / (Math.log10(20000) - Math.log10(20));
}
// Map gain (-12 to +12 dB) to 0–1 vertical (0 = top = +12)
function gainY(g: number) { return (12 - g) / 24; }

function buildCurvePath(gains: Gains, W: number, H: number) {
  const pts = BANDS.map((b, i) => ({
    x: freqX(b.freq) * W,
    y: gainY(gains[i]) * H,
  }));
  // Add anchors at left/right edges at the same gain as first/last band
  const all = [
    { x: 0, y: gainY(gains[0]) * H },
    ...pts,
    { x: W, y: gainY(gains[4]) * H },
  ];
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
  const [gains, setGains] = useState<Gains>([0, 0, 0, 0, 0]);
  const [activePreset, setActivePreset] = useState("Flat");
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState("");

  const ctxRef = useRef<AudioContext | null>(null);
  const filtersRef = useRef<BiquadFilterNode[]>([]);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopAudio = useCallback(() => {
    sourceRef.current?.disconnect();
    sourceRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    filtersRef.current = [];
    ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
    setConnected(false);
  }, []);

  useEffect(() => () => stopAudio(), [stopAudio]);

  const connectAudio = useCallback(async (currentGains: Gains) => {
    setConnecting(true);
    setConnectError("");
    try {
      // Chrome requires video to be truthy for getDisplayMedia; use minimal size
      const stream = await navigator.mediaDevices.getDisplayMedia({
        audio: true,
        video: { width: 1, height: 1 } as MediaTrackConstraints,
      } as DisplayMediaStreamOptions);

      const audioTracks = stream.getAudioTracks();
      if (!audioTracks.length) {
        stream.getTracks().forEach((t) => t.stop());
        setConnectError("No audio track captured. Make sure to select a tab with audio.");
        return;
      }

      // Stop video tracks immediately (we only needed them to satisfy Chrome)
      stream.getVideoTracks().forEach((t) => t.stop());

      const ctx = new AudioContext();
      ctxRef.current = ctx;

      const filters = BANDS.map((band, i) => {
        const f = ctx.createBiquadFilter();
        f.type = band.type;
        f.frequency.value = band.freq;
        f.Q.value = band.Q;
        f.gain.value = currentGains[i];
        return f;
      });

      // Chain filters together and connect to output
      for (let i = 0; i < filters.length - 1; i++) filters[i].connect(filters[i + 1]);
      filters[filters.length - 1].connect(ctx.destination);
      filtersRef.current = filters;

      // Keep only audio tracks in a new MediaStream for source
      const audioStream = new MediaStream(audioTracks);
      const source = ctx.createMediaStreamSource(audioStream);
      source.connect(filters[0]);
      sourceRef.current = source;
      streamRef.current = stream;

      audioTracks[0].addEventListener("ended", () => stopAudio(), { once: true });
      setConnected(true);
    } catch (err) {
      if (err instanceof Error && err.name !== "NotAllowedError") {
        setConnectError("Could not capture audio. Try sharing a specific tab.");
      }
    } finally {
      setConnecting(false);
    }
  }, [stopAudio]);

  const updateGain = (idx: number, val: number) => {
    const next = [...gains] as Gains;
    next[idx] = val;
    setGains(next);
    setActivePreset("");
    if (filtersRef.current[idx]) filtersRef.current[idx].gain.value = val;
  };

  const applyPreset = (name: string) => {
    const g = PRESETS[name];
    if (!g) return;
    setGains([...g] as Gains);
    setActivePreset(name);
    g.forEach((v, i) => { if (filtersRef.current[i]) filtersRef.current[i].gain.value = v; });
  };

  const W = 280, H = 72;
  const curvePath = buildCurvePath(gains, W, H);
  const areaPath = `${curvePath} L ${W} ${H} L 0 ${H} Z`;
  const midY = (H / 2).toFixed(1);

  return (
    <div
      className={cn(
        "rounded-2xl border shadow-2xl shadow-black/40 p-3 backdrop-blur-xl",
        theme.panelStrong
      )}
    >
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
          {/* 0 dB reference line */}
          <line x1={0} y1={midY} x2={W} y2={midY} stroke="rgba(255,255,255,0.12)" strokeDasharray="4 3" />
          {/* +12 / -12 lines */}
          <line x1={0} y1={2} x2={W} y2={2} stroke="rgba(255,255,255,0.05)" />
          <line x1={0} y1={H - 2} x2={W} y2={H - 2} stroke="rgba(255,255,255,0.05)" />
          {/* Band frequency markers */}
          {BANDS.map((b) => (
            <line
              key={b.freq}
              x1={(freqX(b.freq) * W).toFixed(1)}
              y1={0}
              x2={(freqX(b.freq) * W).toFixed(1)}
              y2={H}
              stroke="rgba(255,255,255,0.06)"
            />
          ))}
          {/* Area fill */}
          <path d={areaPath} fill={`${accentColor}28`} />
          {/* Curve */}
          <path d={curvePath} fill="none" stroke={accentColor} strokeWidth={2} strokeLinejoin="round" />
          {/* Control point dots */}
          {BANDS.map((b, i) => (
            <circle
              key={b.freq}
              cx={(freqX(b.freq) * W).toFixed(1)}
              cy={(gainY(gains[i]) * H).toFixed(1)}
              r={3.5}
              fill={accentColor}
              stroke="rgba(0,0,0,0.5)"
              strokeWidth={1}
            />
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
      <div className="mb-3 flex flex-wrap gap-1">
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

      {/* Connect */}
      <button
        type="button"
        onClick={connected ? stopAudio : () => connectAudio(gains)}
        disabled={connecting}
        className={cn(
          "flex w-full items-center justify-center gap-2 rounded-xl border py-1.5 text-[11px] font-bold transition disabled:cursor-wait",
          connected
            ? "border-green-500/40 bg-green-500/15 text-green-400"
            : "border-white/30 text-white/75 hover:text-white hover:border-white/50"
        )}
      >
        {connecting ? (
          <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
        ) : connected ? (
          <Wifi size={12} />
        ) : (
          <WifiOff size={12} />
        )}
        {connecting
          ? "Connecting…"
          : connected
          ? "EQ active — tap to disconnect"
          : "Connect tab audio to enable EQ"}
      </button>

      {connectError && (
        <p className="mt-1.5 text-center text-[10px] text-red-400">{connectError}</p>
      )}

      {connected ? (
        <p className="mt-1 text-center text-[9px] text-white/45">
          Lower the YouTube volume slider for a cleaner EQ effect
        </p>
      ) : (
        <p className="mt-1 text-center text-[9px] text-white/45">
          Captures tab audio via Web Audio API · sliders are always saved
        </p>
      )}
    </div>
  );
}
