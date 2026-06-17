import type { RoomButtonColor, RoomTheme } from "@/lib/room-schema";

export type MovieRoomTheme = {
  id: RoomTheme;
  label: string;
  page: string;
  panel: string;
  panelStrong: string;
  modal: string;
  modalTranslucent: string;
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
    page: "bg-gradient-to-br from-violet-950 via-purple-950 to-indigo-950 text-white",
    panel: "border-white/10 bg-white/8 backdrop-blur-xl room-glow-violet",
    panelStrong: "border-white/12 bg-white/12 backdrop-blur-xl room-glow-violet",
    modal: "border-white/18 bg-linear-to-br from-violet-950/95 via-purple-950/95 to-indigo-950/95 text-white backdrop-blur-2xl room-glow-violet",
    modalTranslucent: "border-white/12 bg-linear-to-br from-violet-950/70 via-purple-950/70 to-indigo-950/70 text-white backdrop-blur-2xl room-glow-violet",
    input: "border-white/12 bg-white/8 text-white placeholder:text-white/40",
    chip: "border-white/10 bg-white/8 text-white/90",
    button: "bg-gradient-to-r from-cyan-300 via-sky-300 to-cyan-200 text-slate-950 shadow-lg shadow-cyan-300/20 hover:from-cyan-200 hover:via-sky-200 hover:to-cyan-100",
    softButton: "border-white/10 bg-white/8 text-white hover:bg-white/14",
    textMuted: "text-white/55",
    swatch: "bg-cyan-300",
    focus: "focus:ring-cyan-300/50",
  },
  {
    id: "sunset",
    label: "Sunset",
    page: "bg-gradient-to-br from-rose-950 via-orange-950 to-amber-950 text-white",
    panel: "border-white/10 bg-white/8 backdrop-blur-xl room-glow-amber",
    panelStrong: "border-white/12 bg-white/12 backdrop-blur-xl room-glow-amber",
    modal: "border-white/18 bg-linear-to-br from-rose-950/95 via-orange-950/95 to-amber-950/95 text-white backdrop-blur-2xl room-glow-amber",
    modalTranslucent: "border-white/12 bg-linear-to-br from-rose-950/70 via-orange-950/70 to-amber-950/70 text-white backdrop-blur-2xl room-glow-amber",
    input: "border-white/12 bg-white/8 text-white placeholder:text-white/40",
    chip: "border-white/10 bg-white/8 text-white/90",
    button: "bg-gradient-to-r from-amber-300 via-orange-300 to-rose-300 text-slate-950 shadow-lg shadow-amber-300/20 hover:from-amber-200 hover:via-orange-200 hover:to-rose-200",
    softButton: "border-white/10 bg-white/8 text-white hover:bg-white/14",
    textMuted: "text-white/55",
    swatch: "bg-amber-300",
    focus: "focus:ring-amber-200/50",
  },
  {
    id: "forest",
    label: "Forest",
    page: "bg-gradient-to-br from-emerald-950 via-lime-950 to-stone-950 text-white",
    panel: "border-white/10 bg-white/8 backdrop-blur-xl room-glow-emerald",
    panelStrong: "border-white/12 bg-white/12 backdrop-blur-xl room-glow-emerald",
    modal: "border-white/18 bg-linear-to-br from-emerald-950/95 via-lime-950/95 to-stone-950/95 text-white backdrop-blur-2xl room-glow-emerald",
    modalTranslucent: "border-white/12 bg-linear-to-br from-emerald-950/70 via-lime-950/70 to-stone-950/70 text-white backdrop-blur-2xl room-glow-emerald",
    input: "border-white/12 bg-white/8 text-white placeholder:text-white/40",
    chip: "border-white/10 bg-white/8 text-white/90",
    button: "bg-gradient-to-r from-lime-300 via-emerald-300 to-lime-200 text-slate-950 shadow-lg shadow-lime-300/20 hover:from-lime-200 hover:via-emerald-200 hover:to-lime-100",
    softButton: "border-white/10 bg-white/8 text-white hover:bg-white/14",
    textMuted: "text-white/55",
    swatch: "bg-lime-300",
    focus: "focus:ring-lime-200/50",
  },
  {
    id: "studio",
    label: "Studio",
    page: "bg-gradient-to-br from-slate-100 via-sky-100 to-amber-100 text-slate-950",
    panel: "border-slate-900/10 bg-white/85 backdrop-blur-xl room-glow-light",
    panelStrong: "border-slate-900/12 bg-white/90 backdrop-blur-xl room-glow-light",
    modal: "border-slate-900/12 bg-linear-to-br from-slate-50/95 via-sky-50/95 to-amber-50/95 text-slate-950 backdrop-blur-2xl room-glow-light",
    modalTranslucent: "border-slate-900/10 bg-linear-to-br from-slate-50/65 via-sky-50/65 to-amber-50/65 text-slate-950 backdrop-blur-2xl room-glow-light",
    input: "border-slate-900/10 bg-white/80 text-slate-950 placeholder:text-slate-500",
    chip: "border-slate-900/10 bg-white/70 text-slate-700",
    button: "bg-gradient-to-r from-slate-950 via-slate-800 to-slate-700 text-white shadow-lg shadow-slate-950/20 hover:from-slate-900 hover:via-slate-800 hover:to-slate-700",
    softButton: "border-slate-900/10 bg-white/75 text-slate-950 hover:bg-white",
    textMuted: "text-slate-600",
    swatch: "bg-slate-900",
    focus: "focus:ring-slate-900/25",
  },
  {
    id: "custom",
    label: "Custom",
    page: "bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-white",
    panel: "border-white/10 bg-white/8 backdrop-blur-xl room-glow",
    panelStrong: "border-white/12 bg-white/12 backdrop-blur-xl room-glow",
    modal: "border-white/18 bg-linear-to-br from-slate-950/95 via-slate-900/95 to-slate-950/95 text-white backdrop-blur-2xl room-glow",
    modalTranslucent: "border-white/12 bg-linear-to-br from-slate-950/70 via-slate-900/70 to-slate-950/70 text-white backdrop-blur-2xl room-glow",
    input: "border-white/12 bg-white/8 text-white placeholder:text-white/40",
    chip: "border-white/10 bg-white/8 text-white/90",
    button: "[background:var(--custom-btn,#f9a8d4)] text-white shadow-lg shadow-black/20 hover:opacity-90 transition",
    softButton: "border-white/10 bg-white/8 text-white hover:bg-white/14",
    textMuted: "text-white/70",
    swatch: "[background:var(--custom-btn,#f9a8d4)]",
    focus: "focus:ring-[var(--custom-btn,#f9a8d4)]/50",
  },
];

export type ButtonColorOption = {
  id: NonNullable<RoomButtonColor>;
  label: string;
  button: string;
  softButton: string;
  swatch: string;
  focus: string;
};

export const buttonColors: ButtonColorOption[] = [
  {
    id: "cyan",
    label: "Cyan",
    button: "bg-gradient-to-r from-cyan-300 via-sky-300 to-cyan-200 text-slate-950 shadow-lg shadow-cyan-300/20 hover:from-cyan-200 hover:via-sky-200 hover:to-cyan-100",
    softButton: "border-cyan-300/25 bg-cyan-300/10 text-white hover:bg-cyan-300/20",
    swatch: "bg-cyan-300",
    focus: "focus:ring-cyan-300/45",
  },
  {
    id: "amber",
    label: "Amber",
    button: "bg-gradient-to-r from-amber-300 via-orange-300 to-amber-200 text-slate-950 shadow-lg shadow-amber-300/20 hover:from-amber-200 hover:via-orange-200 hover:to-amber-100",
    softButton: "border-amber-300/25 bg-amber-300/10 text-white hover:bg-amber-300/20",
    swatch: "bg-amber-300",
    focus: "focus:ring-amber-300/45",
  },
  {
    id: "lime",
    label: "Lime",
    button: "bg-gradient-to-r from-lime-300 via-emerald-300 to-lime-200 text-slate-950 shadow-lg shadow-lime-300/20 hover:from-lime-200 hover:via-emerald-200 hover:to-lime-100",
    softButton: "border-lime-300/25 bg-lime-300/10 text-white hover:bg-lime-300/20",
    swatch: "bg-lime-300",
    focus: "focus:ring-lime-300/45",
  },
  {
    id: "pink",
    label: "Pink",
    button: "bg-gradient-to-r from-pink-300 via-rose-300 to-fuchsia-300 text-slate-950 shadow-lg shadow-pink-300/20 hover:from-pink-200 hover:via-rose-200 hover:to-fuchsia-200",
    softButton: "border-pink-300/25 bg-pink-300/10 text-white hover:bg-pink-300/20",
    swatch: "bg-pink-300",
    focus: "focus:ring-pink-300/45",
  },
  {
    id: "emerald",
    label: "Emerald",
    button: "bg-gradient-to-r from-emerald-300 via-lime-300 to-emerald-200 text-slate-950 shadow-lg shadow-emerald-300/20 hover:from-emerald-200 hover:via-lime-200 hover:to-emerald-100",
    softButton: "border-emerald-300/25 bg-emerald-300/10 text-white hover:bg-emerald-300/20",
    swatch: "bg-emerald-300",
    focus: "focus:ring-emerald-300/45",
  },
  {
    id: "sky",
    label: "Sky",
    button: "bg-gradient-to-r from-sky-300 via-cyan-300 to-sky-200 text-slate-950 shadow-lg shadow-sky-300/20 hover:from-sky-200 hover:via-cyan-200 hover:to-sky-100",
    softButton: "border-sky-300/25 bg-sky-300/10 text-white hover:bg-sky-300/20",
    swatch: "bg-sky-300",
    focus: "focus:ring-sky-300/45",
  },
  {
    id: "custom",
    label: "Custom",
    button: "[background:var(--custom-btn,#f9a8d4)] text-white shadow-lg shadow-black/20 hover:opacity-90 transition",
    softButton: "border-[var(--custom-btn,#f9a8d4)]/25 bg-[var(--custom-btn,#f9a8d4)]/10 text-white hover:bg-[var(--custom-btn,#f9a8d4)]/20",
    swatch: "[background:var(--custom-btn,#f9a8d4)]",
    focus: "focus:ring-[var(--custom-btn,#f9a8d4)]/45",
  },
];

export function getTheme(themeId: RoomTheme, buttonColor: RoomButtonColor): MovieRoomTheme {
  const base = roomThemes.find((t) => t.id === themeId) ?? roomThemes[0];
  if (!buttonColor) return base;
  const color = buttonColors.find((c) => c.id === buttonColor);
  if (!color) return base;
  return { ...base, button: color.button, softButton: color.softButton, swatch: color.swatch, focus: color.focus };
}

export function resolveAccentColor(theme: MovieRoomTheme, buttonColor: RoomButtonColor, customColor: string | null | undefined): string {
  let raw: string;
  if (buttonColor === "custom" && customColor) raw = customColor;
  else if (theme.id === "custom" && customColor) raw = customColor;
  else raw = getSwatchColor(theme.swatch);
  if (raw.includes("gradient")) {
    const m = raw.match(/#[0-9a-fA-F]{6}/);
    return m ? m[0] : "#67e8f9";
  }
  return raw;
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
