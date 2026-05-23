import type { RoomButtonColor, RoomTheme } from "@/lib/room-schema";

export type MovieRoomTheme = {
  id: RoomTheme;
  label: string;
  page: string;
  panel: string;
  panelStrong: string;
  input: string;
  chip: string;
  button: string;
  softButton: string;
  textMuted: string;
  swatch: string;
  focus: string;
};

export const roomThemes: MovieRoomTheme[] = [
  {
    id: "midnight",
    label: "Midnight",
    page: "bg-gradient-to-br from-slate-950 via-indigo-950 to-fuchsia-950 text-white",
    panel: "border-white/12 bg-white/10 shadow-black/40 backdrop-blur-xl",
    panelStrong: "border-white/15 bg-white/15 shadow-black/45 backdrop-blur-xl",
    input: "border-white/15 bg-slate-950/30 text-white placeholder:text-white/60",
    chip: "border-white/12 bg-white/10 text-white/90",
    button: "bg-gradient-to-r from-cyan-300 via-sky-300 to-cyan-200 text-slate-950 shadow-lg shadow-cyan-300/20 hover:from-cyan-200 hover:via-sky-200 hover:to-cyan-100",
    softButton: "border-white/15 bg-white/10 text-white hover:bg-white/15",
    textMuted: "text-white/70",
    swatch: "bg-cyan-300",
    focus: "focus:ring-cyan-300/50",
  },
  {
    id: "aurora",
    label: "Aurora",
    page: "bg-gradient-to-br from-fuchsia-950 via-cyan-950 to-emerald-950 text-white",
    panel: "border-fuchsia-100/15 bg-white/10 shadow-fuchsia-950/35 backdrop-blur-xl",
    panelStrong: "border-teal-100/15 bg-white/15 shadow-fuchsia-950/40 backdrop-blur-xl",
    input: "border-white/15 bg-slate-950/30 text-white placeholder:text-white/60",
    chip: "border-teal-100/15 bg-white/10 text-white/90",
    button: "bg-gradient-to-r from-cyan-300 via-teal-300 to-emerald-200 text-slate-950 shadow-lg shadow-cyan-300/20 hover:from-cyan-200 hover:via-teal-200 hover:to-emerald-100",
    softButton: "border-white/15 bg-white/10 text-white hover:bg-white/15",
    textMuted: "text-white/70",
    swatch: "bg-teal-300",
    focus: "focus:ring-teal-200/50",
  },
  {
    id: "sunset",
    label: "Sunset",
    page: "bg-gradient-to-br from-rose-950 via-orange-950 to-amber-950 text-white",
    panel: "border-orange-100/15 bg-white/10 shadow-rose-950/35 backdrop-blur-xl",
    panelStrong: "border-orange-100/15 bg-white/15 shadow-rose-950/45 backdrop-blur-xl",
    input: "border-orange-100/15 bg-slate-950/30 text-white placeholder:text-white/60",
    chip: "border-orange-100/15 bg-white/10 text-white/90",
    button: "bg-gradient-to-r from-amber-300 via-orange-300 to-rose-300 text-slate-950 shadow-lg shadow-amber-300/20 hover:from-amber-200 hover:via-orange-200 hover:to-rose-200",
    softButton: "border-white/15 bg-white/10 text-white hover:bg-white/15",
    textMuted: "text-white/70",
    swatch: "bg-amber-300",
    focus: "focus:ring-amber-200/50",
  },
  {
    id: "ocean",
    label: "Ocean",
    page: "bg-gradient-to-br from-cyan-950 via-blue-950 to-slate-950 text-white",
    panel: "border-sky-100/15 bg-white/10 shadow-blue-950/35 backdrop-blur-xl",
    panelStrong: "border-sky-100/15 bg-white/15 shadow-blue-950/45 backdrop-blur-xl",
    input: "border-sky-100/15 bg-slate-950/30 text-white placeholder:text-white/60",
    chip: "border-sky-100/15 bg-white/10 text-white/90",
    button: "bg-gradient-to-r from-sky-300 via-cyan-300 to-slate-200 text-slate-950 shadow-lg shadow-sky-300/20 hover:from-sky-200 hover:via-cyan-200 hover:to-slate-100",
    softButton: "border-white/15 bg-white/10 text-white hover:bg-white/15",
    textMuted: "text-white/70",
    swatch: "bg-sky-300",
    focus: "focus:ring-sky-200/50",
  },
  {
    id: "forest",
    label: "Forest",
    page: "bg-gradient-to-br from-emerald-950 via-lime-950 to-stone-950 text-white",
    panel: "border-lime-100/15 bg-white/10 shadow-emerald-950/35 backdrop-blur-xl",
    panelStrong: "border-lime-100/15 bg-white/15 shadow-emerald-950/45 backdrop-blur-xl",
    input: "border-lime-100/15 bg-slate-950/30 text-white placeholder:text-white/60",
    chip: "border-lime-100/15 bg-white/10 text-white/90",
    button: "bg-gradient-to-r from-lime-300 via-emerald-300 to-lime-200 text-slate-950 shadow-lg shadow-lime-300/20 hover:from-lime-200 hover:via-emerald-200 hover:to-lime-100",
    softButton: "border-white/15 bg-white/10 text-white hover:bg-white/15",
    textMuted: "text-white/70",
    swatch: "bg-lime-300",
    focus: "focus:ring-lime-200/50",
  },
  {
    id: "studio",
    label: "Studio",
    page: "bg-gradient-to-br from-slate-100 via-sky-100 to-amber-100 text-slate-950",
    panel: "border-slate-900/10 bg-white/80 shadow-slate-900/15 backdrop-blur-xl",
    panelStrong: "border-slate-900/10 bg-white/95 shadow-slate-900/15 backdrop-blur-xl",
    input: "border-slate-900/10 bg-white/80 text-slate-950 placeholder:text-slate-500",
    chip: "border-slate-900/10 bg-white/70 text-slate-700",
    button: "bg-gradient-to-r from-slate-950 via-slate-800 to-slate-700 text-white shadow-lg shadow-slate-950/20 hover:from-slate-900 hover:via-slate-800 hover:to-slate-700",
    softButton: "border-slate-900/10 bg-white/75 text-slate-950 hover:bg-white",
    textMuted: "text-slate-600",
    swatch: "bg-slate-900",
    focus: "focus:ring-slate-900/25",
  },
  {
    id: "shuffle",
    label: "Shuffle",
    page: "shuffle-page-bg text-white",
    panel: "border-white/12 bg-white/10 shadow-black/40 backdrop-blur-xl",
    panelStrong: "border-white/15 bg-white/15 shadow-black/45 backdrop-blur-xl",
    input: "border-white/15 bg-slate-950/30 text-white placeholder:text-white/60",
    chip: "border-white/12 bg-white/10 text-white/90",
    button: "shuffle-btn-bg shadow-lg shadow-fuchsia-300/20",
    softButton: "border-white/15 bg-white/10 text-white hover:bg-white/15",
    textMuted: "text-white/70",
    swatch: "shuffle-swatch",
    focus: "focus:ring-fuchsia-300/50",
  },
];

export type ButtonColorOption = {
  id: NonNullable<RoomButtonColor>;
  label: string;
  button: string;
  swatch: string;
  focus: string;
};

export const buttonColors: ButtonColorOption[] = [
  {
    id: "cyan",
    label: "Cyan",
    button: "bg-gradient-to-r from-cyan-300 via-sky-300 to-cyan-200 text-slate-950 shadow-lg shadow-cyan-300/20 hover:from-cyan-200 hover:via-sky-200 hover:to-cyan-100",
    swatch: "bg-cyan-300",
    focus: "focus:ring-cyan-300/45",
  },
  {
    id: "rose",
    label: "Rose",
    button: "bg-gradient-to-r from-rose-400 via-fuchsia-400 to-pink-300 text-white shadow-lg shadow-rose-400/20 hover:from-rose-300 hover:via-fuchsia-300 hover:to-pink-200",
    swatch: "bg-rose-400",
    focus: "focus:ring-rose-400/45",
  },
  {
    id: "violet",
    label: "Violet",
    button: "bg-gradient-to-r from-violet-400 via-fuchsia-400 to-pink-300 text-white shadow-lg shadow-violet-400/20 hover:from-violet-300 hover:via-fuchsia-300 hover:to-pink-200",
    swatch: "bg-violet-400",
    focus: "focus:ring-violet-400/45",
  },
  {
    id: "amber",
    label: "Amber",
    button: "bg-gradient-to-r from-amber-300 via-orange-300 to-amber-200 text-slate-950 shadow-lg shadow-amber-300/20 hover:from-amber-200 hover:via-orange-200 hover:to-amber-100",
    swatch: "bg-amber-300",
    focus: "focus:ring-amber-300/45",
  },
  {
    id: "emerald",
    label: "Emerald",
    button: "bg-gradient-to-r from-emerald-300 via-lime-300 to-emerald-200 text-slate-950 shadow-lg shadow-emerald-300/20 hover:from-emerald-200 hover:via-lime-200 hover:to-emerald-100",
    swatch: "bg-emerald-300",
    focus: "focus:ring-emerald-300/45",
  },
  {
    id: "sky",
    label: "Sky",
    button: "bg-gradient-to-r from-sky-300 via-cyan-300 to-sky-200 text-slate-950 shadow-lg shadow-sky-300/20 hover:from-sky-200 hover:via-cyan-200 hover:to-sky-100",
    swatch: "bg-sky-300",
    focus: "focus:ring-sky-300/45",
  },
  {
    id: "lime",
    label: "Lime",
    button: "bg-gradient-to-r from-lime-300 via-emerald-300 to-lime-200 text-slate-950 shadow-lg shadow-lime-300/20 hover:from-lime-200 hover:via-emerald-200 hover:to-lime-100",
    swatch: "bg-lime-300",
    focus: "focus:ring-lime-300/45",
  },
  {
    id: "pink",
    label: "Pink",
    button: "bg-gradient-to-r from-pink-300 via-rose-300 to-fuchsia-300 text-slate-950 shadow-lg shadow-pink-300/20 hover:from-pink-200 hover:via-rose-200 hover:to-fuchsia-200",
    swatch: "bg-pink-300",
    focus: "focus:ring-pink-300/45",
  },
];

export function getTheme(themeId: RoomTheme, buttonColor: RoomButtonColor): MovieRoomTheme {
  const base = roomThemes.find((t) => t.id === themeId) ?? roomThemes[0];
  if (!buttonColor) return base;
  const color = buttonColors.find((c) => c.id === buttonColor);
  if (!color) return base;
  return { ...base, button: color.button, swatch: color.swatch, focus: color.focus };
}

export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

const swatchColorMap: Record<string, string> = {
  "bg-cyan-300": "#67e8f9",
  "bg-teal-300": "#5eead4",
  "bg-amber-300": "#fcd34d",
  "bg-sky-300": "#7dd3fc",
  "bg-lime-300": "#bef264",
  "bg-slate-900": "#475569",
  "shuffle-swatch": "#e879f9",
  "bg-rose-400": "#fb7185",
  "bg-violet-400": "#a78bfa",
  "bg-emerald-300": "#6ee7b7",
  "bg-pink-300": "#f9a8d4",
};

export function getSwatchColor(swatch: string): string {
  return swatchColorMap[swatch] ?? "#67e8f9";
}

