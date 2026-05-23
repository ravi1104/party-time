"use client";

import { useMemo, type FormEvent, type RefObject } from "react";
import { Link as LinkIcon, Loader2, Music, Radio, Users, X } from "lucide-react";
import type { RoomDetails } from "@/lib/room-schema";
import { cn, getSwatchColor, type MovieRoomTheme } from "./theme";
import type { PresenceUser } from "./types";

import { MusicPlayerCard } from "./MusicPlayerCard";
import { CapybaraLoader } from "./CapybaraLoader";
import { MediaModeToggle } from "./MediaModeToggle";

interface PlayerPanelProps {
  room: RoomDetails;
  theme: MovieRoomTheme;
  strongPanelClass: string;
  inputClass: string;
  linkInput: string;
  saving: boolean;
  localVolume: number;
  playerMountRef: RefObject<HTMLDivElement | null>;
  embedUrl: string;
  mediaInputMode: "youtube" | "embed";
  onMediaInputModeChange: (value: "youtube" | "embed") => void;
  onLinkInputChange: (value: string) => void;
  onLoadLink: (event: FormEvent<HTMLFormElement>) => void;
  onLocalVolumeChange: (value: number) => void;
  onCommitVolume: () => void;
  activeMediaItem?: { dataUrl: string; mimeType: string } | null;
  onClearActiveMedia?: () => void;
  onlineUsers: PresenceUser[];
  canControl: boolean;
  onPlayPause: () => void;
  onSkipNext: () => void;
  onSkipPrev: () => void;
  onLoadAndPlay: () => void;
}

function getTrackTitle(room: RoomDetails) {
  if (room.activePlaylistId && room.activeTrackIndex !== null) {
    const playlist = room.playlists.find((item) => item.id === room.activePlaylistId);
    const track = playlist?.tracks[room.activeTrackIndex];
    if (track?.title) return track.title;
  }
  return room.youtubeHistory[0]?.title || "the current track";
}

export function PlayerPanel({
  room,
  theme,
  strongPanelClass,
  inputClass,
  linkInput,
  saving,
  localVolume,
  playerMountRef,
  embedUrl,
  mediaInputMode,
  onMediaInputModeChange,
  onLinkInputChange,
  onLoadLink,
  onLocalVolumeChange,
  onCommitVolume,
  activeMediaItem,
  onClearActiveMedia,
  onlineUsers,
  canControl,
  onPlayPause,
  onSkipNext,
  onSkipPrev,
  onLoadAndPlay,
}: PlayerPanelProps) {
  const inputLabel = mediaInputMode === "youtube" ? "YouTube link" : "Embed link or iframe";
  const hasMedia = Boolean(room.youtubeVideoId) || Boolean(embedUrl) || (room.activePlaylistId !== null && room.activeTrackIndex !== null);
  const canLoadAndPlay = canControl && !hasMedia && Boolean(linkInput.trim());

  // Deduplicate online users by a canonical key (email if present, otherwise id),
  // preferring entries that have an avatar or a non-empty name.
  const shownUsers = useMemo(() => {
    const map = new Map<string, PresenceUser>();
    for (const u of onlineUsers) {
      const emailKey = u.email ? u.email.trim().toLowerCase() : null;
      const key = emailKey || u.id;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, u);
        continue;
      }

      // Prefer entries that include an avatar; otherwise prefer one with a name.
      if ((!existing.avatarUrl && u.avatarUrl) || (u.name && !existing.name)) {
        map.set(key, u);
      }
    }

    return Array.from(map.values());
  }, [onlineUsers]);

  return (
    <div className={cn("order-1 flex min-h-0 min-w-0 flex-col p-2 sm:p-3 lg:order-2 lg:h-full", strongPanelClass)}>
      <form className="grid w-full gap-2 sm:grid-cols-[auto_1fr] sm:items-center" onSubmit={onLoadLink}>
        <div className="flex items-center gap-2 justify-between">
          <MediaModeToggle value={mediaInputMode} onChange={onMediaInputModeChange} accentColor={getSwatchColor(theme.swatch)} />
          <button className={cn("inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50 sm:px-4", theme.button)} type="submit" disabled={saving || !linkInput.trim()}>
            {saving ? <Loader2 className="animate-spin" size={16} /> : <Radio size={16} />}
            Load
          </button>
        </div>
        <label className="sr-only" htmlFor="youtube-url">
          {inputLabel}
        </label>
        <div className="relative min-w-0 w-full">
          <LinkIcon className={cn("pointer-events-none absolute left-3 top-1/2 -translate-y-1/2", theme.textMuted)} size={16} />
          <input
            id="youtube-url"
            className={cn(inputClass, "w-full rounded-xl pl-10")}
            value={linkInput}
            onChange={(event) => onLinkInputChange(event.target.value)}
            placeholder={mediaInputMode === "youtube" ? "Paste YouTube link" : "Paste iframe or embed URL"}
            aria-label={inputLabel}
          />
        </div>
      </form>

      <div className="mt-2 flex min-h-0 flex-1 flex-col gap-2 sm:mt-3 sm:gap-3">
        <div className="relative flex h-[38svh] min-h-36 overflow-hidden rounded-lg border border-black/20 bg-black shadow-2xl shadow-black/40 sm:h-[46svh] sm:min-h-44 md:h-[52svh] lg:h-auto lg:min-h-0 lg:flex-1">
          <div
            ref={playerMountRef}
            className={cn(
              "absolute inset-0 h-full w-full [&>iframe]:h-full [&>iframe]:w-full",
              (!room.youtubeVideoId || embedUrl) && "pointer-events-none opacity-0"
            )}
            aria-hidden={!room.youtubeVideoId || Boolean(embedUrl)}
          />
          {activeMediaItem ? (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-black">
              {activeMediaItem.mimeType.startsWith("image/") ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="h-full w-full object-contain" src={activeMediaItem.dataUrl} alt="Chat media" />
              ) : (
                <video className="h-full w-full" src={activeMediaItem.dataUrl} controls autoPlay />
              )}
              <button
                className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-black/80"
                type="button"
                title="Close"
                onClick={onClearActiveMedia}
              >
                <X size={14} />
              </button>
            </div>
          ) : null}
          {embedUrl ? (
            <iframe
              className="absolute inset-0 h-full w-full"
              src={embedUrl}
              title="Embedded media player"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          ) : !room.youtubeVideoId ? (
            <div className="grid w-full place-items-center px-6 text-center text-white">
              {saving ? (
                <CapybaraLoader />
              ) : (
                <div>
                  <Music className="mx-auto" size={42} />
                  <h2 className="mt-4 text-2xl font-bold">Drop a YouTube song</h2>
                  <p className="mt-2 max-w-md text-sm text-white/60">
                    YouTube links sync with controls. Iframe embeds play directly in the room.
                  </p>
                </div>
              )}
            </div>
          ) : null}
        </div>

        <div className={cn("flex flex-col rounded-2xl border shadow-xl backdrop-blur-xl", theme.panel)}>
          <MusicPlayerCard
            isPlaying={room.isPlaying}
            trackTitle={getTrackTitle(room)}
            playlistName={room.playlists.find((p) => p.id === room.activePlaylistId)?.name}
            canControl={canControl}
            hasMedia={hasMedia}
            canLoadAndPlay={canLoadAndPlay}
            theme={theme}
            cardClassName="rounded-t-2xl"
            localVolume={localVolume}
            onLocalVolumeChange={onLocalVolumeChange}
            onCommitVolume={onCommitVolume}
            onPlayPause={onPlayPause}
            onSkipNext={onSkipNext}
            onSkipPrev={onSkipPrev}
            onLoadAndPlay={onLoadAndPlay}
          />

          <div className="mx-3 h-px bg-white/10" />

          {/* Online Users */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar px-3 py-2">
            <div className="flex shrink-0 flex-col items-center gap-0.5">
              <p className={cn("text-[10px] font-semibold uppercase tracking-wide", theme.textMuted)}>Online</p>
              <div className={cn("flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold", theme.chip)}>
                <Users size={11} />
                <span>{shownUsers.length}</span>
              </div>
            </div>
            {shownUsers.map((user, i) => {
              const dotColors = ["#6ee7b7", "#93c5fd", "#d8b4fe"];
              const dot = dotColors[i % dotColors.length];
              return (
                <div
                  key={user.id}
                  className={cn("group flex shrink-0 items-center gap-1.5 rounded-xl border px-2 py-1", theme.chip)}
                  title={user.name}
                >
                  <div className="relative shrink-0">
                    {user.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={user.avatarUrl}
                        alt={user.name}
                        className="h-7 w-7 rounded-full border-2 object-cover"
                        style={{ borderColor: dot, boxShadow: `0 0 8px ${dot}55` }}
                      />
                    ) : (
                      <div
                        className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white"
                        style={{ backgroundColor: dot, boxShadow: `0 0 8px ${dot}55` }}
                      >
                        {user.name?.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <span className="absolute bottom-0 right-0 flex h-2.5 w-2.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-70" />
                      <span className="relative inline-flex h-2.5 w-2.5 rounded-full border border-black bg-green-400" />
                    </span>
                  </div>
                  <p className="max-w-20 truncate text-xs font-semibold">{user.name}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
