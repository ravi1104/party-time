"use client";

import { useMemo, type FormEvent, type RefObject } from "react";
import { Link as LinkIcon, Loader2, Music, Radio, Users, X } from "lucide-react";
import type { RoomDetails } from "@/lib/room-schema";
import { cn, type MovieRoomTheme } from "./theme";
import type { PresenceUser } from "./types";
import VolumeHeartSlider from "./VolumeHeartSlider";
import VolumeSwitch from "./VolumeSwitch";
import UserProfileCard from "./OnlineStatusCard";
import { MusicPlayerCard } from "./MusicPlayerCard";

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
    <div className={cn("order-1 flex min-h-0 min-w-0 flex-col p-2 sm:p-3 xl:h-full", strongPanelClass)}>
      <form className="grid gap-1.5 sm:gap-2" onSubmit={onLoadLink}>
        <div className={cn("grid grid-cols-2 gap-1 rounded-lg border p-1", theme.chip)}>
          {[
            { value: "youtube" as const, label: "YouTube" },
            { value: "embed" as const, label: "Embed" },
          ].map((item) => (
            <button
              key={item.value}
              className={cn(
                "min-h-10 rounded-md px-3 text-sm font-black transition",
                mediaInputMode === item.value ? theme.button : "text-current hover:bg-white/10"
              )}
              type="button"
              onClick={() => onMediaInputModeChange(item.value)}
              aria-pressed={mediaInputMode === item.value}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <label className="sr-only" htmlFor="youtube-url">
          {inputLabel}
        </label>
        <div className="relative min-w-0">
          <LinkIcon className={cn("pointer-events-none absolute left-3 top-1/2 -translate-y-1/2", theme.textMuted)} size={16} />
          <input
            id="youtube-url"
            className={cn(inputClass, "w-full pl-10")}
            value={linkInput}
            onChange={(event) => onLinkInputChange(event.target.value)}
            placeholder={mediaInputMode === "youtube" ? "Paste YouTube link" : "Paste iframe or embed URL"}
            aria-label={inputLabel}
          />
        </div>
        <button className={cn("inline-flex min-h-10 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50 sm:px-4", theme.button)} type="submit" disabled={saving || !linkInput.trim()}>
          {saving ? <Loader2 className="animate-spin" size={16} /> : <Radio size={16} />}
          Load
        </button>
        </div>
      </form>

      <div className="mt-2 grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_auto] gap-2 sm:mt-3 sm:gap-3">
        <div className="relative flex h-[36svh] min-h-44 overflow-hidden rounded-lg border border-black/20 bg-black shadow-2xl shadow-black/40 sm:h-[42svh] sm:min-h-56 lg:h-auto lg:min-h-0">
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
              <div>
                <Music className="mx-auto" size={42} />
                <h2 className="mt-4 text-2xl font-bold">Drop a YouTube song</h2>
                <p className="mt-2 max-w-md text-sm text-white/60">
                  YouTube links sync with controls. Iframe embeds play directly in the room.
                </p>
              </div>
            </div>
          ) : null}
        </div>

          <div className="grid grid-cols-2 gap-1.5 pt-2 sm:gap-3 sm:pt-4">
            <MusicPlayerCard
              isPlaying={room.isPlaying}
              trackTitle={getTrackTitle(room)}
              playlistName={room.playlists.find((p) => p.id === room.activePlaylistId)?.name}
              canControl={canControl}
              hasMedia={hasMedia}
              canLoadAndPlay={canLoadAndPlay}
              onPlayPause={onPlayPause}
              onSkipNext={onSkipNext}
              onSkipPrev={onSkipPrev}
              onLoadAndPlay={onLoadAndPlay}
            />
            <div className="flex h-24 flex-col rounded-2xl border border-zinc-200 bg-white shadow-md shadow-black/20 sm:h-28">
              {/* Volume row */}
              <div className="flex items-center gap-2 border-b border-zinc-100 px-3 py-2">
                <VolumeSwitch
                  currentVolume={localVolume}
                  onVolumeChange={onLocalVolumeChange}
                />
                <VolumeHeartSlider
                  value={localVolume}
                  onChange={onLocalVolumeChange}
                  onCommit={onCommitVolume}
                />
              </div>
              {/* Online users row */}
              <div className="flex flex-1 items-center gap-2.5 overflow-hidden px-3 text-sm font-semibold text-zinc-800" title={`${shownUsers.length} online`}>
                <Users className="shrink-0 text-zinc-500" size={16} />
                <div className="flex min-w-0 items-center gap-2 overflow-x-auto">
                  {shownUsers.slice(0, 3).map((user, i) => {
                    const colors = [
                      { dot: "#6ee7b7", glow: "rgb(110 231 183/0.8)", bg: "rgb(110 231 183/0.15)", border: "rgb(110 231 183/0.3)" },
                      { dot: "#93c5fd", glow: "rgb(147 197 253/0.8)", bg: "rgb(147 197 253/0.15)", border: "rgb(147 197 253/0.3)" },
                      { dot: "#d8b4fe", glow: "rgb(216 180 254/0.8)", bg: "rgb(216 180 254/0.15)", border: "rgb(216 180 254/0.3)" },
                    ];
                    const c = colors[i % colors.length];
                    return (
                      <UserProfileCard key={user.id} user={user} color={c} />
                    );
                  })}
                  {shownUsers.length > 3 ? (
                    <span className="shrink-0 rounded-full bg-zinc-100 px-2 py-1 text-xs font-semibold text-zinc-600">+{shownUsers.length - 3}</span>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
      </div>
    </div>
  );
}
