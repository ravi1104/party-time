"use client";

import Link from "next/link";
import React, { type FormEvent, useRef, useState } from "react";
import { DropdownMenu } from "./DropdownMenu";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { Check, Copy, Dices, ListMusic, Loader2, LogOut, MoreHorizontal, Paintbrush, Plus, Save, Settings, Upload, X } from "lucide-react";
import RandomLoader from "@/components/RandomLoader";
import type { RoomButtonColor, RoomDetails, RoomTheme } from "@/lib/room-schema";
import { buttonColors, cn, getSwatchColor, type MovieRoomTheme, roomThemes } from "./theme";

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
  onGameClick?: () => void;
  onRoomNameDraftChange: (value: string) => void;
  onSettingsOpenChange: (value: boolean) => void;
  onRoomNameSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onThemeChange: (theme: RoomTheme) => void;
  onButtonColorChange: (color: RoomButtonColor) => void;
  onBackgroundUpload: (file: File) => Promise<void>;
  onBackgroundSelect: (url: string | null) => void;
  onBackgroundRemove: (url: string) => void;
  onApproveRequest: (requestId: string) => void;
  onRejectRequest: (requestId: string) => void;
}

function RoomSettingsForm({
  room,
  theme,
  inputClass,
  roomNameDraft,
  saving,
  mobile = false,
  isOwner = false,
  onRoomNameDraftChange,
  onRoomNameSubmit,
  onThemeChange,
  onButtonColorChange,
  onBackgroundUpload,
  onBackgroundSelect,
  onBackgroundRemove,
  onApproveRequest,
  onRejectRequest,
}: Pick<
  RoomHeaderProps,
  | "room"
  | "theme"
  | "inputClass"
  | "roomNameDraft"
  | "saving"
  | "isOwner"
  | "onRoomNameDraftChange"
  | "onRoomNameSubmit"
  | "onThemeChange"
  | "onButtonColorChange"
  | "onBackgroundUpload"
  | "onBackgroundSelect"
  | "onBackgroundRemove"
  | "onApproveRequest"
  | "onRejectRequest"
> & {
  mobile?: boolean;
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [removingBg, setRemovingBg] = useState<string | null>(null);
  const isLightTheme = theme.page.includes("text-slate-950");
  const textClass = isLightTheme ? "text-slate-950" : "text-white";

  return (
    <form
      className={cn(
        "animate-slide-down grid gap-3 rounded-xl border p-3 shadow-2xl",
        mobile ? "sm:hidden" : "w-[min(88vw,380px)]",
        theme.panelStrong,
        textClass
      )}
      onSubmit={onRoomNameSubmit}
    >
      <div>
        <p className={cn("text-xs font-semibold uppercase tracking-wide", theme.textMuted)}>Room settings</p>
        <h2 className="mt-0.5 truncate text-sm font-bold">{room.name}</h2>
      </div>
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
        <div className={cn("grid gap-2", mobile ? "grid-cols-2" : "grid-cols-3")}>
          {roomThemes.map((roomTheme) => {
            const active = room.theme === roomTheme.id;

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
      </div>

      <div className="grid gap-2 border-t border-white/10 pt-3">
        <p className={cn("text-xs font-semibold uppercase tracking-wide", theme.textMuted)}>Button color</p>
        <div className="flex flex-wrap gap-2">
          <button
            key="default"
            className={cn(
              "flex h-8 items-center gap-1.5 rounded-md border px-2 text-xs font-bold transition",
              room.buttonColor === null ? theme.button : theme.softButton
            )}
            type="button"
            onClick={() => onButtonColorChange(null)}
            aria-pressed={room.buttonColor === null}
            title="Use theme default color"
          >
            Default
          </button>
          {buttonColors.map((color) => {
            const active = room.buttonColor === color.id;
            return (
              <button
                key={color.id}
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-md border transition",
                  active ? "ring-2 ring-offset-1 ring-offset-transparent ring-current" : "opacity-70 hover:opacity-100"
                )}
                style={{ backgroundColor: "transparent" }}
                type="button"
                onClick={() => onButtonColorChange(color.id)}
                aria-pressed={active}
                title={color.label}
              >
                <span className={cn("h-5 w-5 rounded-full", color.swatch)} />
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-2 border-t border-white/10 pt-3">
        <div className="flex items-center justify-between gap-2">
          <p className={cn("text-xs font-semibold uppercase tracking-wide", theme.textMuted)}>Background</p>
          <label className={cn("inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-bold transition", uploading ? "pointer-events-none opacity-50" : theme.softButton)}>
            {uploading ? <Loader2 className="animate-spin" size={10} /> : <Upload size={10} />}
            {uploading ? "Uploading…" : "Upload"}
            <input
              className="sr-only"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              disabled={uploading}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                e.target.value = "";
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
          </label>
        </div>

        {uploadError ? (
          <p className="rounded-md bg-red-500/20 px-2 py-1.5 text-[10px] font-semibold text-red-300">{uploadError}</p>
        ) : null}

        <div className="flex flex-wrap gap-1.5">
          <button
            className={cn("flex h-10 w-10 items-center justify-center rounded-full border font-bold transition", !room.activeBackgroundUrl ? theme.button : theme.softButton)}
            type="button"
            onClick={() => onBackgroundSelect(null)}
            title="No background"
          >
            <Plus size={16} />
          </button>

          {room.backgroundImages.map((url, index) => (
            <div key={url} className="animate-pop-in relative shrink-0">
              <button
                className={cn(
                  "block h-10 w-14 overflow-hidden rounded-md border p-0 transition",
                  room.activeBackgroundUrl === url ? "ring-2 ring-current ring-offset-1" : "opacity-70 hover:opacity-100",
                  removingBg === url && "pointer-events-none"
                )}
                type="button"
                onClick={() => onBackgroundSelect(url)}
                title={`Set background ${index + 1}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className="block h-full w-full object-cover"
                  src={url}
                  alt={`Background ${index + 1}`}
                  loading="lazy"
                  style={{ display: "block", width: "100%", height: "100%", objectFit: "cover" }}
                />
                {removingBg === url ? (
                  <div className="absolute inset-0 flex items-center justify-center rounded-md bg-black/60">
                    <Loader2 className="animate-spin text-white" size={14} />
                  </div>
                ) : null}
              </button>
              <button
                className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-black/80 text-white transition hover:bg-red-600 disabled:opacity-50"
                type="button"
                disabled={removingBg === url}
                onClick={() => { setRemovingBg(url); onBackgroundRemove(url); }}
                title="Remove background"
              >
                <X size={9} />
              </button>
            </div>
          ))}
        </div>

        <p className={cn("text-[10px]", theme.textMuted)}>
          {room.backgroundImages.length}/10 · oldest auto-removed when full
        </p>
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
  onGameClick,
  onRoomNameDraftChange,
  onSettingsOpenChange,
  onRoomNameSubmit,
  onThemeChange,
  onButtonColorChange,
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
      onBackgroundUpload={onBackgroundUpload}
      onBackgroundSelect={onBackgroundSelect}
      onBackgroundRemove={onBackgroundRemove}
      onApproveRequest={onApproveRequest}
      onRejectRequest={onRejectRequest}
    />
  );

  return (
    <>
      <header className={cn("relative z-50 mb-1 flex flex-wrap items-center justify-between gap-1.5 px-2 py-1.5 sm:mb-1.5 sm:px-2.5 lg:sticky lg:top-2 lg:z-50 lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center", strongPanelClass)}>
        <div className="flex min-w-0 items-center gap-2">
          <div className="loading-wave-sm" style={{ "--wave-color": getSwatchColor(theme.swatch) } as React.CSSProperties}>
            <div className="loading-bar" />
            <div className="loading-bar" />
            <div className="loading-bar" />
            <div className="loading-bar" />
          </div>
          <div className="flex min-w-0 items-baseline gap-2">
            <h1 className="truncate text-sm font-bold">{room.name}</h1>
            <p className={cn("shrink-0 text-[10px] font-semibold uppercase tracking-wide", theme.textMuted)}>party-time</p>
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
                setMobileMenuPos({ top: r.bottom + 8 + window.scrollY, right: window.innerWidth - r.right });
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
            {/* <button
              className={iconButtonClass}
              title="Game 2"
              type="button"
              onClick={() => {}}
            >
              <Dices size={16} />
            </button> */}
            <button
              ref={settingsButtonRef}
              className={iconButtonClass}
              title="Room settings"
              type="button"
              onClick={() => {
                if (!settingsOpen && settingsButtonRef.current) {
                  const r = settingsButtonRef.current.getBoundingClientRect();
                  setSettingsPos({ top: r.bottom + 8 + window.scrollY, right: window.innerWidth - r.right });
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
            open={mobileMenuOpen}
            onClose={() => setMobileMenuOpen(false)}
            position={mobileMenuPos}
            panelClass={theme.panelStrong}
            className="w-48 sm:hidden p-1 text-white"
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
              onClick={() => setMobileMenuOpen(false)}
            >
              <Dices size={15} />
              <span className="truncate">Game 2</span>
            </button>
            <button
              className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition hover:bg-white/10"
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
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
            open={settingsOpen}
            onClose={() => onSettingsOpenChange(false)}
            position={settingsPos}
            unstyled
            className="hidden sm:block"
          >
            {settingsForm}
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
          height: 10px;
          background-color: var(--wave-color, #38bdf8);
          border-radius: 9999px;
          animation: loading-wave-animation 1s ease-in-out infinite;
        }

        .loading-wave-sm .loading-bar:nth-child(2) {
          animation-delay: 0.1s;
        }

        .loading-wave-sm .loading-bar:nth-child(3) {
          animation-delay: 0.2s;
        }

        .loading-wave-sm .loading-bar:nth-child(4) {
          animation-delay: 0.3s;
        }

        @keyframes loading-wave-animation {
          0% {
            height: 10px;
          }

          50% {
            height: 18px;
          }

          100% {
            height: 10px;
          }
        }
      `}</style>

      {settingsOpen ? (
        <RoomSettingsForm
          room={room}
          theme={theme}
          inputClass={inputClass}
          roomNameDraft={roomNameDraft}
          saving={saving}
          mobile
          isOwner={isOwner}
          onRoomNameDraftChange={onRoomNameDraftChange}
          onRoomNameSubmit={onRoomNameSubmit}
          onThemeChange={onThemeChange}
          onButtonColorChange={onButtonColorChange}
          onBackgroundUpload={onBackgroundUpload}
          onBackgroundSelect={onBackgroundSelect}
          onBackgroundRemove={onBackgroundRemove}
          onApproveRequest={onApproveRequest}
          onRejectRequest={onRejectRequest}
        />
      ) : null}
    </>
  );
}
