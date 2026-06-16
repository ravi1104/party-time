"use client";

import Image from "next/image";
import Link from "next/link";
import React, { type FormEvent, useRef, useState } from "react";
import { DropdownMenu } from "./DropdownMenu";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { Check, Copy, Dices, ListMusic, Loader2, LogOut, MoreHorizontal, Paintbrush, Plus, Save, Settings, SlidersHorizontal, Upload, X } from "lucide-react";
import RandomLoader from "@/components/RandomLoader";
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


  return (
    <form
      id="room-settings-panel"
      className={cn(
        "grid gap-3 p-3",
        "w-[min(88vw,380px)]",
        textClass
      )}
      onSubmit={onRoomNameSubmit}
    >
      
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <input
          className={cn(inputClass, "min-h-10 px-2.5 py-1.5 text-sm")}
          value={roomNameDraft}
          onChange={(event) => onRoomNameDraftChange(event.target.value)}
          maxLength={44}
          aria-label="Room name"
        />
        <button
          className={cn("inline-flex min-h-10 items-center justify-center gap-1.5 rounded-md px-3 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50", theme.button)}
          type="submit"
          disabled={saving}
        >
          {saving ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />}
          Save
        </button>
      </div>
      <div className="grid gap-2 border-t border-white/10 pt-3">
        <p className={cn("text-xs font-semibold uppercase tracking-wide", theme.textMuted)}>Theme</p>
        <div className="grid grid-cols-3 gap-2">
          {roomThemes.map((roomTheme) => {
            const active = room.theme === roomTheme.id;
            if (roomTheme.id === "custom") {
              return (
                <button
                  key="custom"
                  type="button"
                  className={cn(
                    "flex min-h-10 items-center gap-2 rounded-md border px-2 text-left text-xs font-bold transition",
                    active ? theme.button : theme.softButton
                  )}
                  aria-pressed={active}
                  title="Custom theme"
                  onClick={() => onThemeChange("custom")}
                >
                  <span
                    className="h-4 w-4 shrink-0 rounded-full border border-white/30"
                    style={{ background: buildGradient(customThemeColor1, customThemeColor2) }}
                  />
                  <span className="truncate">Custom</span>
                </button>
              );
            }
            return (
              <button
                key={roomTheme.id}
                className={cn(
                  "flex min-h-10 items-center gap-2 rounded-md border px-2 text-left text-xs font-bold transition",
                  active ? theme.button : theme.softButton
                )}
                type="button"
                onClick={() => onThemeChange(roomTheme.id)}
                aria-pressed={active}
                title={`Use ${roomTheme.label} theme`}
              >
                <span className={cn("h-4 w-4 shrink-0 rounded-full border border-white/30", roomTheme.swatch)} />
                <span className="truncate">{roomTheme.label}</span>
              </button>
            );
          })}
        </div>
        {room.theme === "custom" && (
          <div className="flex items-center gap-2">
            <span className={cn("shrink-0 text-xs", theme.textMuted)}>Colors</span>
            <label className="relative cursor-pointer" title="Start color">
              <span className="block h-7 w-8 rounded border border-white/30" style={{ backgroundColor: customThemeColor1 }} />
              <input
                type="color"
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                value={customThemeColor1}
                onChange={(e) => onCustomThemeColorChange(buildGradient(e.target.value, customThemeColor2))}
              />
            </label>
            <span className={cn("text-[10px]", theme.textMuted)}>â†’</span>
            <label className="relative cursor-pointer" title="End color">
              <span className="block h-7 w-8 rounded border border-white/30" style={{ backgroundColor: customThemeColor2 }} />
              <input
                type="color"
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                value={customThemeColor2}
                onChange={(e) => onCustomThemeColorChange(buildGradient(customThemeColor1, e.target.value))}
              />
            </label>
            <div
              className="h-7 flex-1 rounded border border-white/10"
              style={{ background: buildGradient(customThemeColor1, customThemeColor2) }}
            />
          </div>
        )}
      </div>

      <div className="grid gap-2 border-t border-white/10 pt-3">
        <p className={cn("text-xs font-semibold uppercase tracking-wide", theme.textMuted)}>Button color</p>
        <div className="grid grid-cols-3 gap-2">
          {buttonColors.map((color) => {
            const active = room.buttonColor === color.id;
            if (color.id === "custom") {
              return (
                <button
                  key="custom"
                  type="button"
                  className={cn(
                    "flex min-h-10 items-center gap-2 rounded-md border px-2 text-left text-xs font-bold transition",
                    active ? theme.button : theme.softButton
                  )}
                  aria-pressed={active}
                  title="Custom button color"
                  onClick={() => onButtonColorChange("custom")}
                >
                  <span
                    className="h-4 w-4 shrink-0 rounded-full border border-white/30"
                    style={{ background: buildGradient(customColor1, customColor2) }}
                  />
                  <span className="truncate">Custom</span>
                </button>
              );
            }
            return (
              <button
                key={color.id}
                className={cn(
                  "flex min-h-10 items-center gap-2 rounded-md border px-2 text-left text-xs font-bold transition",
                  active ? theme.button : theme.softButton
                )}
                type="button"
                onClick={() => onButtonColorChange(color.id)}
                aria-pressed={active}
                title={color.label}
              >
                <span className={cn("h-4 w-4 shrink-0 rounded-full border border-white/30", color.swatch)} />
                <span className="truncate">{color.label}</span>
              </button>
            );
          })}
        </div>
        {room.buttonColor === "custom" && (
          <div className="flex items-center gap-2">
            <span className={cn("shrink-0 text-xs", theme.textMuted)}>Colors</span>
            <label className="relative cursor-pointer" title="Start color">
              <span className="block h-7 w-8 rounded border border-white/30" style={{ backgroundColor: customColor1 }} />
              <input
                type="color"
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                value={customColor1}
                onChange={(e) => onCustomColorChange(buildGradient(e.target.value, customColor2))}
              />
            </label>
            <span className={cn("text-[10px]", theme.textMuted)}>â†’</span>
            <label className="relative cursor-pointer" title="End color">
              <span className="block h-7 w-8 rounded border border-white/30" style={{ backgroundColor: customColor2 }} />
              <input
                type="color"
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                value={customColor2}
                onChange={(e) => onCustomColorChange(buildGradient(customColor1, e.target.value))}
              />
            </label>
            <div
              className="h-7 flex-1 rounded border border-white/10"
              style={{ background: buildGradient(customColor1, customColor2) }}
            />
          </div>
        )}
      </div>

      <div className="grid gap-2 border-t border-white/10 pt-3">
        <p className={cn("text-xs font-semibold uppercase tracking-wide", theme.textMuted)}>Button size</p>
        <div className="grid grid-cols-3 gap-1.5">
          {(["sm", "md", "lg"] as const).map((s) => (
            <button
              key={s}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-md border py-1.5 text-xs font-bold transition",
                buttonSize === s ? theme.button : theme.softButton
              )}
              type="button"
              onClick={() => onButtonSizeChange?.(s)}
              aria-pressed={buttonSize === s}
            >
              <span className={cn("rounded border", buttonSize === s ? "border-current/30" : "border-current/20",
                s === "sm" ? "h-3.5 w-3.5" : s === "md" ? "h-4 w-4" : "h-5 w-5"
              )} />
              {s === "sm" ? "Small" : s === "md" ? "Medium" : "Large"}
            </button>
          ))}
        </div>
      </div>

      {/* ── Background ───────────────────────────────────────────────── */}
      <div className="grid gap-2 border-t border-white/10 pt-3">
        <div className="flex items-center justify-between">
          <p className={cn("text-xs font-semibold uppercase tracking-wide", theme.textMuted)}>Background</p>
          <button
            type="button"
            className={cn("inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-bold transition disabled:opacity-50", theme.softButton)}
            disabled={uploading}
            onClick={() => bgFileRef.current?.click()}
          >
            {uploading ? <Loader2 size={11} className="animate-spin" /> : <Upload size={11} />}
            Upload
          </button>
          <input
            ref={bgFileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              setUploadError("");
              setUploading(true);
              try {
                await onBackgroundUpload(file);
              } catch (err) {
                setUploadError(err instanceof Error ? err.message : "Upload failed.");
              } finally {
                setUploading(false);
              }
            }}
          />
        </div>
        {uploadError && <p className="text-xs text-red-400">{uploadError}</p>}
        {room.backgroundImages.length > 0 && (
          <div className="grid grid-cols-3 gap-1.5">
            {room.backgroundImages.map((url) => {
              const active = url === room.activeBackgroundUrl;
              return (
                <div
                  key={url}
                  className={cn(
                    "group relative aspect-video cursor-pointer overflow-hidden rounded-md border-2 transition",
                    active ? "border-white shadow-lg shadow-black/30" : "border-transparent hover:border-white/40"
                  )}
                  onClick={() => onBackgroundSelect(active ? null : url)}
                  title={active ? "Click to clear" : "Set as background"}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="" className="h-full w-full object-cover" draggable={false} />
                  {active && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/20">
                      <Check size={14} className="text-white drop-shadow" />
                    </div>
                  )}
                  <button
                    type="button"
                    aria-label="Remove"
                    disabled={removingBg === url}
                    className="absolute right-0.5 top-0.5 hidden rounded bg-black/75 p-0.5 text-white transition hover:bg-red-600/90 group-hover:flex disabled:opacity-50"
                    onClick={(e) => {
                      e.stopPropagation();
                      setRemovingBg(url);
                      onBackgroundRemove(url);
                      setRemovingBg(null);
                    }}
                  >
                    {removingBg === url ? <Loader2 size={10} className="animate-spin" /> : <X size={10} />}
                  </button>
                </div>
              );
            })}
          </div>
        )}
        {room.backgroundImages.length === 0 && !uploading && (
          <p className={cn("text-xs", theme.textMuted)}>No backgrounds yet — upload one above.</p>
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
  const [eqOpen, setEqOpen] = useState(false);
  const [eqPos, setEqPos] = useState({ top: 0, right: 0 });
  const eqButtonRef = useRef<HTMLButtonElement | null>(null);
  const accentColor = resolveAccentColor(theme, room.buttonColor, room.customColor);

  async function handleSignOut() {
    setSignOutPending(true);
    await signOut({ callbackUrl: "/", redirect: false });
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
      <header id="room-header" className={cn("relative z-50 mb-1 flex flex-wrap items-center justify-between gap-1.5 px-2 py-1.5 sm:mb-1.5 sm:px-2.5 lg:sticky lg:top-2 lg:z-50 lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center", strongPanelClass)}>
        <div className="flex min-w-0 items-center gap-2">
          <div className={cn("loading-wave-sm", !room.isPlaying && "paused")}>
            <div className="loading-bar bar-1" style={{ backgroundColor: accentColor }} />
            <div className="loading-bar bar-2" style={{ backgroundColor: accentColor }} />
            <div className="loading-bar bar-3" style={{ backgroundColor: accentColor }} />
            <div className="loading-bar bar-4" style={{ backgroundColor: accentColor }} />
          </div>
          <div className="flex min-w-0 items-center gap-3">
            <Image
              className="h-9 w-auto shrink-0 drop-shadow-[0_1px_5px_rgba(0,0,0,0.35)]"
              src={brandLogo}
              alt="party-time"
              priority
            />
            <div className="min-w-0">
              <p className={cn("text-[9px] font-bold uppercase tracking-[0.2em]", theme.textMuted)}>Watch room</p>
              <h1 className="truncate text-sm font-bold leading-tight sm:text-base">{room.name}</h1>
            </div>
          </div>
        </div>

        <div className="relative flex flex-wrap items-center gap-1.5 lg:justify-end">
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
            <MoreHorizontal size={16} />
          </button>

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
              {codeCopied ? <Check size={16} /> : <Copy size={16} />}
            </button>
            <button
              className={iconButtonClass}
              title="Drawing game"
              type="button"
              onClick={onGameClick}
            >
              <Paintbrush size={16} />
            </button>
            <button
              className={iconButtonClass}
              title="Snake & Ladder"
              type="button"
              onClick={onSnakeLadderClick}
            >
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
              <SlidersHorizontal size={16} />
            </button>
            <button
              ref={settingsButtonRef}
              className={iconButtonClass}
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
              <Settings size={16} />
            </button>
            <Link className={iconButtonClass} href="/rooms" title="Rooms">
              <ListMusic size={16} />
            </Link>
            <button
              className={iconButtonClass}
              title="Sign out"
              type="button"
              disabled={signOutPending}
              onClick={() => void handleSignOut()}
            >
              {signOutPending ? <RandomLoader size={18} label="Signing out" /> : <LogOut size={16} />}
            </button>
          </div>

          <DropdownMenu
            id="modal-mobile-menu"
            open={mobileMenuOpen}
            onClose={() => setMobileMenuOpen(false)}
            position={mobileMenuPos}
            panelClass={theme.modalTranslucent}
            className="w-48 p-1 sm:hidden"
            label="Menu"
            labelClass={theme.textMuted}
          >
            <button
              className={cn("flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition hover:bg-white/10 disabled:opacity-50")}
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
              className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition hover:bg-white/10"
              type="button"
              onClick={() => { setMobileMenuOpen(false); onGameClick?.(); }}
            >
              <Paintbrush size={15} />
              <span className="truncate">Drawing game</span>
            </button>
            <button
              className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition hover:bg-white/10"
              type="button"
              onClick={() => { setMobileMenuOpen(false); onSnakeLadderClick?.(); }}
            >
              <Dices size={15} />
              <span className="truncate">Snake &amp; Ladder</span>
            </button>
            <button
              className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition hover:bg-white/10"
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                // Center the panel horizontally on mobile
                setEqPos({ top: 64, right: Math.max(8, (window.innerWidth - 300) / 2) });
                setEqOpen(true);
              }}
            >
              <SlidersHorizontal size={15} />
              <span className="truncate">Equalizer</span>
            </button>
            <button
              className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition hover:bg-white/10"
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setSettingsPos({ top: 64, right: 8 });
                onSettingsOpenChange(!settingsOpen);
              }}
            >
              <Settings size={15} />
              <span className="truncate">Settings</span>
            </button>
            <Link className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition hover:bg-white/10" href="/rooms">
              <ListMusic size={15} />
              <span className="truncate">Rooms</span>
            </Link>
            <button
              className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition hover:bg-white/10 disabled:opacity-50"
              type="button"
              disabled={signOutPending}
              onClick={() => {
                setMobileMenuOpen(false);
                void handleSignOut();
              }}
            >
              {signOutPending ? <RandomLoader size={15} label="Signing out" /> : <LogOut size={15} />}
              <span className="truncate">Sign out</span>
            </button>
          </DropdownMenu>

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
              <EqualizerPanel
                accentColor={accentColor}
              />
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

        /* default (paused) heights: long, small, more-long, small */
        .loading-wave-sm .bar-1 { height: 14px; }
        .loading-wave-sm .bar-2 { height: 7px; }
        .loading-wave-sm .bar-3 { height: 18px; }
        .loading-wave-sm .bar-4 { height: 7px; }

        /* paused: freeze animation at default heights */
        .loading-wave-sm.paused .loading-bar {
          animation: none;
        }

        /* staggered delays */
        .loading-wave-sm .bar-2 { animation-delay: 0.15s; }
        .loading-wave-sm .bar-3 { animation-delay: 0.05s; }
        .loading-wave-sm .bar-4 { animation-delay: 0.25s; }

        /* bar-specific keyframes to preserve the relative size pattern */
        .loading-wave-sm .bar-1 { animation-name: wave-bar-1; }
        .loading-wave-sm .bar-2 { animation-name: wave-bar-2; }
        .loading-wave-sm .bar-3 { animation-name: wave-bar-3; }
        .loading-wave-sm .bar-4 { animation-name: wave-bar-4; }

        @keyframes wave-bar-1 {
          0%, 100% { height: 14px; }
          50%       { height: 18px; }
        }
        @keyframes wave-bar-2 {
          0%, 100% { height: 7px; }
          50%       { height: 13px; }
        }
        @keyframes wave-bar-3 {
          0%, 100% { height: 18px; }
          50%       { height: 10px; }
        }
        @keyframes wave-bar-4 {
          0%, 100% { height: 7px; }
          50%       { height: 14px; }
        }
      `}</style>

    </>
  );
}
