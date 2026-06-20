"use client";

import Image from "next/image";
import Link from "next/link";
import React, { type FormEvent, useRef, useState } from "react";
import { DropdownMenu } from "./DropdownMenu";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { Check, Copy, Dices, ListMusic, Loader2, LogOut, MoreHorizontal, Paintbrush, Save, Settings, SlidersHorizontal, Upload, X, Heart } from "lucide-react";
import RandomLoader from "@/components/RandomLoader";
import DonateSection from "@/components/DonateSection";
import type { RoomButtonColor, RoomDetails, RoomTheme } from "@/lib/room-schema";
import brandLogo from "@/app/brand.png";
import { buttonColors, cn, resolveAccentColor, type MovieRoomTheme, roomThemes } from "./theme";
import { EqualizerPanel } from "./EqualizerPanel";

interface RoomHeaderProps {
  room: RoomDetails;
  theme: MovieRoomTheme;
  strongPanelClass: string;
  inputClass: string;
  iconButtonClass: string;
  roomNameDraft: string;
  settingsOpen: boolean;
  saving: boolean;
  isOwner?: boolean;
  buttonSize?: "sm" | "md" | "lg";
  onButtonSizeChange?: (size: "sm" | "md" | "lg") => void;
  onGameClick?: () => void;
  onSnakeLadderClick?: () => void;
  onRoomNameDraftChange: (value: string) => void;
  onSettingsOpenChange: (value: boolean) => void;
  onRoomNameSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onThemeChange: (theme: RoomTheme) => void;
  onButtonColorChange: (color: RoomButtonColor) => void;
  onCustomColorChange: (color: string) => void;
  onCustomThemeColorChange: (color: string) => void;
  onBackgroundUpload: (file: File) => Promise<void>;
  onBackgroundSelect: (url: string | null) => void;
  onBackgroundRemove: (url: string) => void;
  onApproveRequest: (requestId: string) => void;
  onRejectRequest: (requestId: string) => void;
}

function parseCustomColor(raw: string | null | undefined): { color1: string; color2: string } {
  const c = raw ?? "";
  if (c.startsWith("linear-gradient") || c.startsWith("radial-gradient")) {
    const m = c.match(/#[0-9a-fA-F]{6}/g) ?? [];
    return { color1: m[0] ?? "#f9a8d4", color2: m[1] ?? "#818cf8" };
  }
  const hex6 = c.length >= 7 ? c.slice(0, 7) : "#f9a8d4";
  return { color1: hex6, color2: "#818cf8" };
}

function buildGradient(color1: string, color2: string): string {
  return `linear-gradient(135deg, ${color1} 0%, ${color2} 100%)`;
}

function RoomSettingsForm({
  room,
  theme,
  inputClass,
  roomNameDraft,
  saving,
  isOwner = false,
  buttonSize = "md",
  onRoomNameDraftChange,
  onRoomNameSubmit,
  onThemeChange,
  onButtonColorChange,
  onBackgroundUpload,
  onBackgroundSelect,
  onBackgroundRemove,
  onApproveRequest,
  onRejectRequest,
  onButtonSizeChange,
  onCustomColorChange,
  onCustomThemeColorChange,
}: Pick<
  RoomHeaderProps,
  | "room"
  | "theme"
  | "inputClass"
  | "roomNameDraft"
  | "saving"
  | "isOwner"
  | "buttonSize"
  | "onRoomNameDraftChange"
  | "onRoomNameSubmit"
  | "onThemeChange"
  | "onButtonColorChange"
  | "onCustomColorChange"
  | "onCustomThemeColorChange"
  | "onBackgroundUpload"
  | "onBackgroundSelect"
  | "onBackgroundRemove"
  | "onApproveRequest"
  | "onRejectRequest"
  | "onButtonSizeChange"
>) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [removingBg, setRemovingBg] = useState<string | null>(null);
  const bgFileRef = useRef<HTMLInputElement>(null);
  const { color1: customColor1, color2: customColor2 } = parseCustomColor(room.customColor);
  const { color1: customThemeColor1, color2: customThemeColor2 } = parseCustomColor(room.customThemeColor);
  const isLightTheme = theme.page.includes("text-slate-950");
  const textClass = isLightTheme ? "text-slate-950" : "text-white";

  const PRESET_BACKGROUNDS = [
    { src: "/bg/bg.jpg", label: "Motorbike" },
    { src: "/bg/BMW.jpg", label: "BMW" },
    { src: "/bg/flowers.jpg", label: "Flowers" },
    { src: "/bg/morning.jpg", label: "Morning" },
    { src: "/bg/road.jpg", label: "Road" },
    { src: "/bg/spider.jpg", label: "Spider" },
  ];

  function BgThumb({ url, active, onSelect, onRemove }: { url: string; active: boolean; onSelect: () => void; onRemove?: () => void }) {
    return (
      <div
        className={cn(
          "group relative aspect-video cursor-pointer overflow-hidden rounded-md border-2 transition",
          active ? "border-white shadow-md shadow-black/40" : "border-transparent hover:border-white/40"
        )}
        onClick={onSelect}
        title={active ? "Click to clear" : "Set as background"}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt="" className="h-full w-full object-cover" draggable={false} />
        {active && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/25">
            <Check size={13} className="text-white drop-shadow" />
          </div>
        )}
        {onRemove && (
          <button
            type="button"
            aria-label="Remove"
            disabled={removingBg === url}
            className="absolute right-0.5 top-0.5 hidden rounded bg-black/75 p-0.5 text-white transition hover:bg-red-600/90 group-hover:flex disabled:opacity-50"
            onClick={(e) => { e.stopPropagation(); onRemove(); }}
          >
            {removingBg === url ? <Loader2 size={9} className="animate-spin" /> : <X size={9} />}
          </button>
        )}
      </div>
    );
  }

  return (
    <form
      id="room-settings-panel"
      className={cn("grid gap-2.5 p-3 w-[min(88vw,360px)]", textClass)}
      onSubmit={onRoomNameSubmit}
    >
      {/* Room name */}
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <input
          className={cn(inputClass, "h-8 px-2.5 py-1 text-sm")}
          value={roomNameDraft}
          onChange={(event) => onRoomNameDraftChange(event.target.value)}
          maxLength={44}
          aria-label="Room name"
        />
        <button
          className={cn("inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-xs font-bold transition disabled:opacity-50", theme.button)}
          type="submit"
          disabled={saving}
        >
          {saving ? <Loader2 className="animate-spin" size={13} /> : <Save size={13} />}
          Save
        </button>
      </div>

      {/* Theme */}
      <div className="grid gap-1.5 border-t border-white/10 pt-2.5">
        <p className={cn("text-[10px] font-bold uppercase tracking-wider", theme.textMuted)}>Theme</p>
        <div className="flex flex-wrap gap-1.5">
          {roomThemes.map((rt) => {
            const active = room.theme === rt.id;
            return (
              <button
                key={rt.id}
                type="button"
                title={rt.label}
                aria-pressed={active}
                onClick={() => onThemeChange(rt.id)}
                className={cn(
                  "h-6 w-6 rounded-full border-2 transition hover:scale-110",
                  active ? "border-white scale-110 shadow-md" : "border-transparent hover:border-white/50",
                  rt.id !== "custom" && rt.swatch
                )}
                style={rt.id === "custom" ? { background: buildGradient(customThemeColor1, customThemeColor2) } : undefined}
              />
            );
          })}
          {room.theme === "custom" && (
            <div className="flex items-center gap-1.5 w-full mt-0.5">
              <label className="relative cursor-pointer" title="Start">
                <span className="block h-6 w-7 rounded border border-white/25" style={{ backgroundColor: customThemeColor1 }} />
                <input type="color" className="absolute inset-0 opacity-0 cursor-pointer" value={customThemeColor1}
                  onChange={(e) => onCustomThemeColorChange(buildGradient(e.target.value, customThemeColor2))} />
              </label>
              <div className="h-6 flex-1 rounded border border-white/10" style={{ background: buildGradient(customThemeColor1, customThemeColor2) }} />
              <label className="relative cursor-pointer" title="End">
                <span className="block h-6 w-7 rounded border border-white/25" style={{ backgroundColor: customThemeColor2 }} />
                <input type="color" className="absolute inset-0 opacity-0 cursor-pointer" value={customThemeColor2}
                  onChange={(e) => onCustomThemeColorChange(buildGradient(customThemeColor1, e.target.value))} />
              </label>
            </div>
          )}
        </div>
      </div>

      {/* Button color */}
      <div className="grid gap-1.5 border-t border-white/10 pt-2.5">
        <p className={cn("text-[10px] font-bold uppercase tracking-wider", theme.textMuted)}>Button color</p>
        <div className="flex flex-wrap gap-1.5">
          {buttonColors.map((c) => {
            const active = room.buttonColor === c.id;
            return (
              <button
                key={c.id}
                type="button"
                title={c.label}
                aria-pressed={active}
                onClick={() => onButtonColorChange(c.id)}
                className={cn(
                  "h-6 w-6 rounded-full border-2 transition hover:scale-110",
                  active ? "border-white scale-110 shadow-md" : "border-transparent hover:border-white/50",
                  c.id !== "custom" && c.swatch
                )}
                style={c.id === "custom" ? { background: buildGradient(customColor1, customColor2) } : undefined}
              />
            );
          })}
          {room.buttonColor === "custom" && (
            <div className="flex items-center gap-1.5 w-full mt-0.5">
              <label className="relative cursor-pointer" title="Start">
                <span className="block h-6 w-7 rounded border border-white/25" style={{ backgroundColor: customColor1 }} />
                <input type="color" className="absolute inset-0 opacity-0 cursor-pointer" value={customColor1}
                  onChange={(e) => onCustomColorChange(buildGradient(e.target.value, customColor2))} />
              </label>
              <div className="h-6 flex-1 rounded border border-white/10" style={{ background: buildGradient(customColor1, customColor2) }} />
              <label className="relative cursor-pointer" title="End">
                <span className="block h-6 w-7 rounded border border-white/25" style={{ backgroundColor: customColor2 }} />
                <input type="color" className="absolute inset-0 opacity-0 cursor-pointer" value={customColor2}
                  onChange={(e) => onCustomColorChange(buildGradient(customColor1, e.target.value))} />
              </label>
            </div>
          )}
        </div>
      </div>

      {/* Button size */}
      <div className="grid gap-1.5 border-t border-white/10 pt-2.5">
        <p className={cn("text-[10px] font-bold uppercase tracking-wider", theme.textMuted)}>Button size</p>
        <div className="flex gap-1.5">
          {(["sm", "md", "lg"] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={buttonSize === s}
              onClick={() => onButtonSizeChange?.(s)}
              className={cn("flex-1 rounded-md border py-1 text-[11px] font-bold transition", buttonSize === s ? theme.button : theme.softButton)}
            >
              {s === "sm" ? "S" : s === "md" ? "M" : "L"}
            </button>
          ))}
        </div>
      </div>

      {/* Background */}
      <div className="grid gap-2 border-t border-white/10 pt-2.5">
        <div className="flex items-center justify-between">
          <p className={cn("text-[10px] font-bold uppercase tracking-wider", theme.textMuted)}>Background</p>
          <div className="flex items-center gap-1.5">
            {room.activeBackgroundUrl && (
              <button type="button" onClick={() => onBackgroundSelect(null)}
                className="text-[10px] text-red-400 hover:text-red-300 transition">
                Clear
              </button>
            )}
            <button
              type="button"
              className={cn("inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold transition disabled:opacity-50", theme.softButton)}
              disabled={uploading}
              onClick={() => bgFileRef.current?.click()}
            >
              {uploading ? <Loader2 size={9} className="animate-spin" /> : <Upload size={9} />}
              Upload
            </button>
          </div>
          <input ref={bgFileRef} type="file" accept="image/*" className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              setUploadError("");
              setUploading(true);
              try { await onBackgroundUpload(file); }
              catch (err) { setUploadError(err instanceof Error ? err.message : "Upload failed."); }
              finally { setUploading(false); }
            }}
          />
        </div>
        {uploadError && <p className="text-[10px] text-red-400">{uploadError}</p>}
        <p className={cn("text-[10px]", theme.textMuted)}>Presets</p>
        <div className="grid grid-cols-3 gap-1.5">
          {PRESET_BACKGROUNDS.map(({ src }) => (
            <BgThumb
              key={src}
              url={src}
              active={room.activeBackgroundUrl === src}
              onSelect={() => onBackgroundSelect(room.activeBackgroundUrl === src ? null : src)}
            />
          ))}
        </div>
        {room.backgroundImages.length > 0 && (
          <>
            <p className={cn("text-[10px]", theme.textMuted)}>Uploaded</p>
            <div className="grid grid-cols-3 gap-1.5">
              {room.backgroundImages.map((url) => (
                <BgThumb
                  key={url}
                  url={url}
                  active={url === room.activeBackgroundUrl}
                  onSelect={() => onBackgroundSelect(url === room.activeBackgroundUrl ? null : url)}
                  onRemove={() => {
                    setRemovingBg(url);
                    onBackgroundRemove(url);
                    setRemovingBg(null);
                  }}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {isOwner && room.pendingRequests.length > 0 ? (
        <div className="grid gap-2 border-t border-white/10 pt-3">
          <p className={cn("text-xs font-semibold uppercase tracking-wide", theme.textMuted)}>
            Join requests ({room.pendingRequests.length})
          </p>
          <div className="grid gap-2">
            {room.pendingRequests.map((req) => (
              <div key={req.requestId} className="flex items-center gap-2 rounded-md border border-white/10 bg-white/5 px-2 py-1.5">
                <span className="min-w-0 flex-1 truncate text-xs font-semibold">{req.name}</span>
                <button
                  className="inline-flex h-7 items-center gap-1 rounded-md bg-teal-500/20 border border-teal-400/30 px-2 text-[10px] font-bold text-teal-300 transition hover:bg-teal-500/30"
                  type="button"
                  onClick={() => onApproveRequest(req.requestId)}
                >
                  <Check size={11} /> Approve
                </button>
                <button
                  className="inline-flex h-7 items-center gap-1 rounded-md bg-red-500/20 border border-red-400/30 px-2 text-[10px] font-bold text-red-300 transition hover:bg-red-500/30"
                  type="button"
                  onClick={() => onRejectRequest(req.requestId)}
                >
                  <X size={11} /> Reject
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </form>
  );
}

/* Mobile dropdown item */
const mobileItem =
  "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-white/70 transition hover:bg-white/8 hover:text-white disabled:opacity-50";

export function RoomHeader({
  room,
  theme,
  strongPanelClass,
  inputClass,
  iconButtonClass,
  roomNameDraft,
  settingsOpen,
  saving,
  isOwner = true,
  buttonSize = "md",
  onButtonSizeChange,
  onGameClick,
  onSnakeLadderClick,
  onRoomNameDraftChange,
  onSettingsOpenChange,
  onRoomNameSubmit,
  onThemeChange,
  onButtonColorChange,
  onCustomColorChange,
  onCustomThemeColorChange,
  onBackgroundUpload,
  onBackgroundSelect,
  onBackgroundRemove,
  onApproveRequest,
  onRejectRequest,
}: RoomHeaderProps) {
  const router = useRouter();
  const [codeCopied, setCodeCopied] = useState(false);
  const [signOutPending, setSignOutPending] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileMenuPos, setMobileMenuPos] = useState({ top: 0, right: 0 });
  const mobileMenuButtonRef = useRef<HTMLButtonElement | null>(null);
  const [settingsPos, setSettingsPos] = useState({ top: 0, right: 0 });
  const settingsButtonRef = useRef<HTMLButtonElement | null>(null);
  const [donateOpen, setDonateOpen] = useState(false);
  const [donatePos, setDonatePos] = useState({ top: 0, right: 0 });
  const donateButtonRef = useRef<HTMLButtonElement | null>(null);
  const [eqOpen, setEqOpen] = useState(false);
  const [eqPos, setEqPos] = useState({ top: 0, right: 0 });
  const eqButtonRef = useRef<HTMLButtonElement | null>(null);
  const accentColor = resolveAccentColor(theme, room.buttonColor, room.customColor);
  const hasPendingRequests = isOwner && room.pendingRequests.length > 0;

  async function handleSignOut() {
    setSignOutPending(true);
    await signOut({ redirect: false });
    router.push("/");
  }

  const settingsForm = (
    <RoomSettingsForm
      room={room}
      theme={theme}
      inputClass={inputClass}
      roomNameDraft={roomNameDraft}
      saving={saving}
      isOwner={isOwner}
      onRoomNameDraftChange={onRoomNameDraftChange}
      onRoomNameSubmit={onRoomNameSubmit}
      onThemeChange={onThemeChange}
      onButtonColorChange={onButtonColorChange}
      onCustomColorChange={onCustomColorChange}
      onCustomThemeColorChange={onCustomThemeColorChange}
      onBackgroundUpload={onBackgroundUpload}
      onBackgroundSelect={onBackgroundSelect}
      onBackgroundRemove={onBackgroundRemove}
      onApproveRequest={onApproveRequest}
      onRejectRequest={onRejectRequest}
      buttonSize={buttonSize}
      onButtonSizeChange={onButtonSizeChange}
    />
  );

  return (
    <>
      <header
        id="room-header"
        className={cn(
          "relative z-50 mb-1 flex flex-wrap items-center justify-between gap-2 px-3 py-2 sm:mb-1.5 sm:px-4 sm:py-2.5 lg:sticky lg:top-2 lg:z-50 lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:rounded-2xl",
          strongPanelClass
        )}
      >
        {/* ── Left: brand + room name ── */}
        <div className="flex min-w-0 items-center gap-3">
          {/* Animated bars */}
          <div className={cn("loading-wave-sm shrink-0", !room.isPlaying && "paused")}>
            <div className="loading-bar bar-1" style={{ backgroundColor: accentColor }} />
            <div className="loading-bar bar-2" style={{ backgroundColor: accentColor }} />
            <div className="loading-bar bar-3" style={{ backgroundColor: accentColor }} />
            <div className="loading-bar bar-4" style={{ backgroundColor: accentColor }} />
          </div>

          <div className="flex min-w-0 items-center gap-3">
            <Image
              className="h-9 w-auto shrink-0 drop-shadow-[0_1px_6px_rgba(0,0,0,0.5)]"
              src={brandLogo}
              alt="party-time"
              priority
            />
            <div className="min-w-0">
              <p className="text-[9px] font-black uppercase tracking-[0.2em] text-white/30">Watch room</p>
              <h1 className="truncate text-sm font-black leading-tight text-white sm:text-base">{room.name}</h1>
            </div>
          </div>

        </div>

        {/* ── Right: action buttons ── */}
        <div className="relative flex flex-wrap items-center gap-1.5 lg:justify-end">

          {/* Mobile: single ⋯ button */}
          <button
            ref={mobileMenuButtonRef}
            className={cn(iconButtonClass, "sm:hidden")}
            title={mobileMenuOpen ? "Close menu" : "Open menu"}
            type="button"
            aria-expanded={mobileMenuOpen}
            onClick={() => {
              if (!mobileMenuOpen && mobileMenuButtonRef.current) {
                const r = mobileMenuButtonRef.current.getBoundingClientRect();
                setMobileMenuPos({ top: r.bottom + 8, right: window.innerWidth - r.right });
              }
              setMobileMenuOpen((open) => !open);
            }}
          >
            <MoreHorizontal size={17} />
          </button>

          {/* Desktop buttons */}
          <div className="hidden sm:flex flex-wrap items-center gap-1.5 lg:justify-end">
            <button
              className={iconButtonClass}
              title={codeCopied ? "Copied!" : "Copy room invite code"}
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(room.id).then(() => {
                  setCodeCopied(true);
                  window.setTimeout(() => setCodeCopied(false), 2000);
                });
              }}
            >
              {codeCopied ? <Check size={17} /> : <Copy size={17} />}
            </button>

            <button className={iconButtonClass} title="Drawing game" type="button" onClick={onGameClick}>
              <Paintbrush size={16} />
            </button>

            <button className={iconButtonClass} title="Snake & Ladder" type="button" onClick={onSnakeLadderClick}>
              <Dices size={16} />
            </button>

            <button
              ref={eqButtonRef}
              className={cn(iconButtonClass, eqOpen && "ring-2 ring-current ring-offset-1 ring-offset-transparent")}
              title="Equalizer"
              type="button"
              aria-expanded={eqOpen}
              onClick={() => {
                if (!eqOpen && eqButtonRef.current) {
                  const r = eqButtonRef.current.getBoundingClientRect();
                  setEqPos({ top: r.bottom + 8, right: window.innerWidth - r.right });
                }
                setEqOpen((o) => !o);
              }}
            >
              <SlidersHorizontal size={17} />
            </button>

            {/* Settings button — red dot when pending requests */}
            <button
              ref={settingsButtonRef}
              className={cn(iconButtonClass, "relative", settingsOpen && "ring-2 ring-current ring-offset-1 ring-offset-transparent")}
              title="Room settings"
              type="button"
              onClick={() => {
                if (!settingsOpen && settingsButtonRef.current) {
                  const r = settingsButtonRef.current.getBoundingClientRect();
                  setSettingsPos({ top: r.bottom + 8, right: window.innerWidth - r.right });
                }
                onSettingsOpenChange(!settingsOpen);
              }}
              aria-expanded={settingsOpen}
            >
              <Settings size={17} />
              {hasPendingRequests && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-red-500 ring-1 ring-black/30" />
              )}
            </button>

            <Link className={iconButtonClass} href="/rooms" title="All rooms">
              <ListMusic size={17} />
            </Link>

            <button
              className={iconButtonClass}
              title="Sign out"
              type="button"
              disabled={signOutPending}
              onClick={() => void handleSignOut()}
            >
              {signOutPending ? <RandomLoader size={18} label="Signing out" /> : <LogOut size={17} />}
            </button>
            
            <button
              ref={donateButtonRef}
              className={cn(iconButtonClass, "px-3 py-2")}
              title="Donate"
              type="button"
              onClick={() => {
                if (donateButtonRef.current) {
                  const r = donateButtonRef.current.getBoundingClientRect();
                  setDonatePos({ top: r.bottom + 8, right: window.innerWidth - r.right });
                }
                setDonateOpen((o) => !o);
              }}
            >
              <Heart size={16} />
            </button>
          </div>

          {/* ── Mobile dropdown menu ── */}
          <DropdownMenu
            id="modal-mobile-menu"
            open={mobileMenuOpen}
            onClose={() => setMobileMenuOpen(false)}
            position={mobileMenuPos}
            panelClass={theme.modalTranslucent}
            className="w-52 p-1.5 sm:hidden"
            label="Menu"
            labelClass={theme.textMuted}
          >
            <button
              className={mobileItem}
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                void navigator.clipboard.writeText(room.id).then(() => {
                  setCodeCopied(true);
                  window.setTimeout(() => setCodeCopied(false), 2000);
                });
              }}
            >
              {codeCopied ? <Check size={15} /> : <Copy size={15} />}
              <span className="truncate">Copy code</span>
            </button>
            <button
              className={mobileItem}
              type="button"
              onClick={() => { setMobileMenuOpen(false); onGameClick?.(); }}
            >
              <Paintbrush size={15} />
              <span className="truncate">Drawing game</span>
            </button>
            <button
              className={mobileItem}
              type="button"
              onClick={() => { setMobileMenuOpen(false); onSnakeLadderClick?.(); }}
            >
              <Dices size={15} />
              <span className="truncate">Snake &amp; Ladder</span>
            </button>
            <button
              className={mobileItem}
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setEqPos({ top: 64, right: Math.max(8, (window.innerWidth - 300) / 2) });
                setEqOpen(true);
              }}
            >
              <SlidersHorizontal size={15} />
              <span className="truncate">Equalizer</span>
            </button>
            <button
              className={mobileItem}
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setSettingsPos({ top: 64, right: 8 });
                onSettingsOpenChange(!settingsOpen);
              }}
            >
              <Settings size={15} />
              <span className="truncate">Settings</span>
              {hasPendingRequests && (
                <span className="ml-auto rounded-full bg-red-500 px-1.5 py-0.5 text-[9px] font-black text-white">
                  {room.pendingRequests.length}
                </span>
              )}
            </button>
            <button
              className={mobileItem}
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setDonatePos({ top: 64, right: 8 });
                setDonateOpen(true);
              }}
            >
              <Heart size={15} />
              <span className="truncate">Donate</span>
            </button>
            <Link className={mobileItem} href="/rooms">
              <ListMusic size={15} />
              <span className="truncate">Rooms</span>
            </Link>
            <button
              className={mobileItem}
              type="button"
              disabled={signOutPending}
              onClick={() => { setMobileMenuOpen(false); void handleSignOut(); }}
            >
              {signOutPending ? <RandomLoader size={15} label="Signing out" /> : <LogOut size={15} />}
              <span className="truncate">Sign out</span>
            </button>
          </DropdownMenu>

          {/* ── Settings panel ── */}
          <DropdownMenu
            id="modal-room-settings"
            open={settingsOpen}
            onClose={() => onSettingsOpenChange(false)}
            position={settingsPos}
            panelClass={theme.modalTranslucent}
            label="Room settings"
            labelClass={theme.textMuted}
            showCloseButton
          >
            {settingsForm}
          </DropdownMenu>

          <DropdownMenu
            id="modal-donate"
            open={donateOpen}
            onClose={() => setDonateOpen(false)}
            position={donatePos}
            panelClass={theme.modalTranslucent}
            label="Donate"
            labelClass={theme.textMuted}
            showCloseButton
          >
            <div style={{ width: "min(96vw, 320px)" }}>
              <DonateSection />
            </div>
          </DropdownMenu>

          {/* ── Equalizer panel ── */}
          <DropdownMenu
            id="modal-equalizer"
            open={eqOpen}
            onClose={() => setEqOpen(false)}
            position={eqPos}
            panelClass={theme.modalTranslucent}
            label="Equalizer"
            labelClass={theme.textMuted}
            showCloseButton
          >
            <div style={{ width: "min(96vw, 300px)" }}>
              <EqualizerPanel accentColor={accentColor} />
            </div>
          </DropdownMenu>
        </div>
      </header>

      <style jsx>{`
        .loading-wave-sm {
          display: flex;
          justify-content: space-between;
          align-items: flex-end;
          width: 30px;
          height: 18px;
          min-width: 30px;
          gap: 2px;
        }
        .loading-wave-sm .loading-bar {
          width: 4px;
          border-radius: 9999px;
          animation: loading-wave-animation 1s ease-in-out infinite;
        }
        .loading-wave-sm .bar-1 { height: 14px; }
        .loading-wave-sm .bar-2 { height: 7px; }
        .loading-wave-sm .bar-3 { height: 18px; }
        .loading-wave-sm .bar-4 { height: 7px; }
        .loading-wave-sm.paused .loading-bar { animation: none; }
        .loading-wave-sm .bar-2 { animation-delay: 0.15s; }
        .loading-wave-sm .bar-3 { animation-delay: 0.05s; }
        .loading-wave-sm .bar-4 { animation-delay: 0.25s; }
        .loading-wave-sm .bar-1 { animation-name: wave-bar-1; }
        .loading-wave-sm .bar-2 { animation-name: wave-bar-2; }
        .loading-wave-sm .bar-3 { animation-name: wave-bar-3; }
        .loading-wave-sm .bar-4 { animation-name: wave-bar-4; }
        @keyframes wave-bar-1 { 0%, 100% { height: 14px; } 50% { height: 18px; } }
        @keyframes wave-bar-2 { 0%, 100% { height: 7px; }  50% { height: 13px; } }
        @keyframes wave-bar-3 { 0%, 100% { height: 18px; } 50% { height: 10px; } }
        @keyframes wave-bar-4 { 0%, 100% { height: 7px; }  50% { height: 14px; } }
      `}</style>
    </>
  );
}
