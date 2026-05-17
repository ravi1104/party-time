import type { RoomTheme } from "@/lib/room-schema";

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
    page: "bg-gradient-to-br from-slate-950 via-zinc-950 to-indigo-950 text-white",
    panel: "border-white/10 bg-white/10 shadow-black/30",
    panelStrong: "border-white/15 bg-white/15 shadow-black/40",
    input: "border-white/10 bg-black/25 text-white placeholder:text-white/50",
    chip: "border-white/10 bg-white/10 text-white/80",
    button: "bg-cyan-300 text-slate-950 hover:bg-cyan-200",
    softButton: "border-white/10 bg-white/10 text-white hover:bg-white/15",
    textMuted: "text-white/60",
    swatch: "bg-cyan-300",
    focus: "focus:ring-cyan-300/45",
  },
  {
    id: "aurora",
    label: "Aurora",
    page: "bg-gradient-to-br from-fuchsia-950 via-slate-950 to-teal-950 text-white",
    panel: "border-fuchsia-100/10 bg-fuchsia-50/10 shadow-fuchsia-950/30",
    panelStrong: "border-teal-100/15 bg-white/14 shadow-fuchsia-950/35",
    input: "border-white/10 bg-black/20 text-white placeholder:text-white/50",
    chip: "border-teal-100/15 bg-teal-50/10 text-white/80",
    button: "bg-teal-200 text-slate-950 hover:bg-teal-100",
    softButton: "border-white/10 bg-white/10 text-white hover:bg-white/15",
    textMuted: "text-white/60",
    swatch: "bg-teal-300",
    focus: "focus:ring-teal-200/45",
  },
  {
    id: "sunset",
    label: "Sunset",
    page: "bg-gradient-to-br from-rose-950 via-orange-950 to-slate-950 text-white",
    panel: "border-orange-100/15 bg-orange-50/10 shadow-rose-950/30",
    panelStrong: "border-orange-100/15 bg-white/15 shadow-rose-950/40",
    input: "border-orange-100/15 bg-black/20 text-white placeholder:text-white/50",
    chip: "border-orange-100/15 bg-orange-50/10 text-white/80",
    button: "bg-amber-200 text-slate-950 hover:bg-amber-100",
    softButton: "border-orange-100/15 bg-white/10 text-white hover:bg-white/15",
    textMuted: "text-white/60",
    swatch: "bg-amber-300",
    focus: "focus:ring-amber-200/45",
  },
  {
    id: "ocean",
    label: "Ocean",
    page: "bg-gradient-to-br from-cyan-950 via-blue-950 to-slate-950 text-white",
    panel: "border-sky-100/15 bg-sky-50/10 shadow-blue-950/30",
    panelStrong: "border-sky-100/15 bg-white/15 shadow-blue-950/40",
    input: "border-sky-100/15 bg-black/20 text-white placeholder:text-white/50",
    chip: "border-sky-100/15 bg-sky-50/10 text-white/80",
    button: "bg-sky-200 text-slate-950 hover:bg-sky-100",
    softButton: "border-sky-100/15 bg-white/10 text-white hover:bg-white/15",
    textMuted: "text-white/60",
    swatch: "bg-sky-300",
    focus: "focus:ring-sky-200/45",
  },
  {
    id: "forest",
    label: "Forest",
    page: "bg-gradient-to-br from-emerald-950 via-lime-950 to-stone-950 text-white",
    panel: "border-lime-100/15 bg-lime-50/10 shadow-emerald-950/30",
    panelStrong: "border-lime-100/15 bg-white/15 shadow-emerald-950/40",
    input: "border-lime-100/15 bg-black/20 text-white placeholder:text-white/50",
    chip: "border-lime-100/15 bg-lime-50/10 text-white/80",
    button: "bg-lime-200 text-slate-950 hover:bg-lime-100",
    softButton: "border-lime-100/15 bg-white/10 text-white hover:bg-white/15",
    textMuted: "text-white/60",
    swatch: "bg-lime-300",
    focus: "focus:ring-lime-200/45",
  },
  {
    id: "studio",
    label: "Studio",
    page: "bg-gradient-to-br from-slate-100 via-sky-100 to-amber-100 text-slate-950",
    panel: "border-slate-900/10 bg-white/70 shadow-slate-900/10",
    panelStrong: "border-slate-900/10 bg-white/85 shadow-slate-900/10",
    input: "border-slate-900/10 bg-white/80 text-slate-950 placeholder:text-slate-500",
    chip: "border-slate-900/10 bg-white/70 text-slate-700",
    button: "bg-slate-950 text-white hover:bg-slate-800",
    softButton: "border-slate-900/10 bg-white/70 text-slate-900 hover:bg-white",
    textMuted: "text-slate-600",
    swatch: "bg-slate-900",
    focus: "focus:ring-slate-900/20",
  },
];

export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

