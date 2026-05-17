"use client";

import Link from "next/link";
import type { FormEvent } from "react";
import { signOut } from "next-auth/react";
import { ListMusic, Loader2, LogOut, Music, Save, Settings, Users, Wifi, WifiOff } from "lucide-react";
import type { RoomDetails, RoomTheme } from "@/lib/room-schema";
import { cn, type MovieRoomTheme, roomThemes } from "./theme";
import type { PresenceUser } from "./types";

interface RoomHeaderProps {
  room: RoomDetails;
  theme: MovieRoomTheme;
  strongPanelClass: string;
  inputClass: string;
  iconButtonClass: string;
  roomNameDraft: string;
  settingsOpen: boolean;
  saving: boolean;
  connection: "connecting" | "live" | "offline";
  onlineCount: number;
  onlineUsers: PresenceUser[];
  onRoomNameDraftChange: (value: string) => void;
  onSettingsOpenChange: (value: boolean) => void;
  onRoomNameSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onThemeChange: (theme: RoomTheme) => void;
}

function RoomSettingsForm({
  room,
  theme,
  inputClass,
  roomNameDraft,
  saving,
  mobile = false,
  onRoomNameDraftChange,
  onRoomNameSubmit,
  onThemeChange,
}: Pick<
  RoomHeaderProps,
  | "room"
  | "theme"
  | "inputClass"
  | "roomNameDraft"
  | "saving"
  | "onRoomNameDraftChange"
  | "onRoomNameSubmit"
  | "onThemeChange"
> & {
  mobile?: boolean;
}) {
  return (
    <form
      className={cn(
        mobile
          ? "grid gap-3 rounded-lg border border-white/20 bg-slate-950/85 p-3 text-white shadow-2xl shadow-black/55 backdrop-blur-2xl sm:hidden"
          : "absolute right-0 top-[calc(100%+0.5rem)] z-[100] hidden w-[min(88vw,380px)] gap-3 rounded-lg border border-white/20 bg-slate-950/85 p-3 text-white shadow-2xl shadow-black/55 backdrop-blur-2xl sm:grid",
        room.theme === "studio" && "border-slate-900/15 bg-white/85 text-slate-950 shadow-slate-900/20"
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
          {saving ? <Loader2 className="animate-spin" size={15} /> : <Save size={15} />}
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
  connection,
  onlineCount,
  onlineUsers,
  onRoomNameDraftChange,
  onSettingsOpenChange,
  onRoomNameSubmit,
  onThemeChange,
}: RoomHeaderProps) {
  const settingsForm = (
    <RoomSettingsForm
      room={room}
      theme={theme}
      inputClass={inputClass}
      roomNameDraft={roomNameDraft}
      saving={saving}
      onRoomNameDraftChange={onRoomNameDraftChange}
      onRoomNameSubmit={onRoomNameSubmit}
      onThemeChange={onThemeChange}
    />
  );

  return (
    <>
      <header className={cn("grid gap-2 p-2 sm:gap-3 sm:p-3 lg:sticky lg:top-3 lg:z-30 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center", strongPanelClass)}>
        <div className="flex min-w-0 items-center gap-3">
          <div className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-md sm:h-11 sm:w-11", theme.button)}>
            <Music size={20} />
          </div>
          <div className="min-w-0">
            <p className={cn("text-xs font-semibold uppercase tracking-wide", theme.textMuted)}>party-time</p>
            <h1 className="truncate text-lg font-bold sm:text-xl">{room.name}</h1>
          </div>
        </div>

        <div className="relative flex flex-wrap items-center gap-2 lg:justify-end">
          <span className={cn("inline-flex h-9 items-center gap-1.5 rounded-md border px-2 text-xs font-semibold sm:h-10 sm:gap-2 sm:px-3 sm:text-sm", theme.chip)}>
            {connection === "live" ? <Wifi size={16} /> : <WifiOff size={16} />}
            {connection === "live" ? "Live" : connection === "connecting" ? "Connecting" : "Offline"}
          </span>
          <span className={cn("inline-flex h-9 max-w-[min(54vw,360px)] items-center gap-1.5 overflow-hidden rounded-md border px-2 text-xs font-semibold sm:h-10 sm:gap-2 sm:px-3", theme.chip)} title={`${onlineCount} online`}>
            <Users className="shrink-0" size={16} />
            <span className="flex min-w-0 items-center gap-1.5 overflow-hidden">
              {onlineUsers.slice(0, 3).map((user) => (
                <span key={user.id} className="inline-flex min-w-0 shrink items-center gap-1 rounded-sm">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-300 shadow-[0_0_10px_rgb(110_231_183_/_0.8)]" />
                  <span className="max-w-20 truncate">{user.name}</span>
                </span>
              ))}
              {onlineUsers.length > 3 ? <span className="shrink-0">+{onlineUsers.length - 3}</span> : null}
            </span>
          </span>
          <button className={iconButtonClass} title="Room settings" type="button" onClick={() => onSettingsOpenChange(!settingsOpen)} aria-expanded={settingsOpen}>
            <Settings size={18} />
          </button>
          <Link className={iconButtonClass} href="/rooms" title="Rooms">
            <ListMusic size={18} />
          </Link>
          <button className={iconButtonClass} title="Sign out" type="button" onClick={() => void signOut({ callbackUrl: "/" })}>
            <LogOut size={18} />
          </button>

          {settingsOpen ? settingsForm : null}
        </div>
      </header>

      {settingsOpen ? (
        <RoomSettingsForm
          room={room}
          theme={theme}
          inputClass={inputClass}
          roomNameDraft={roomNameDraft}
          saving={saving}
          mobile
          onRoomNameDraftChange={onRoomNameDraftChange}
          onRoomNameSubmit={onRoomNameSubmit}
          onThemeChange={onThemeChange}
        />
      ) : null}
    </>
  );
}

