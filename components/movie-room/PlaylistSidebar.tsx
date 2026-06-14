"use client";

import type { FormEvent } from "react";
import { useState } from "react";
import { useLocalStorage } from "@/lib/use-local-storage";
import { ChevronDown, ChevronLeft, ChevronRight, ListMusic, Loader2, Play, Radio, Trash2 } from "lucide-react";
import type { RoomDetails, RoomHistoryItem, RoomPlaylist, RoomPlaylistTrack } from "@/lib/room-schema";
import { cn, type MovieRoomTheme } from "./theme";
import { DropdownMenu } from "./DropdownMenu";

type PendingDelete =
  | { type: "playlist"; id: string; name: string; pos: { top: number; right: number } }
  | { type: "track"; playlistId: string; trackId: string; title: string; pos: { top: number; right: number } };

interface PlaylistSidebarProps {
  room: RoomDetails;
  theme: MovieRoomTheme;
  panelClass: string;
  inputClass: string;
  saving: boolean;
  newPlaylistName: string;
  expandedPlaylistId: string;
  playlistTrackInput: string;
  currentPlayableUrl: string;
  onNewPlaylistNameChange: (value: string) => void;
  onExpandedPlaylistIdChange: (value: string) => void;
  onSelectedPlaylistIdChange: (value: string) => void;
  onPlaylistTrackInputChange: (value: string) => void;
  onCreatePlaylist: (event: FormEvent<HTMLFormElement>) => void;
  onAddPlaylistTrack: (event: FormEvent<HTMLFormElement>) => void;
  onPlayPlaylistFromStart: (playlist: RoomPlaylist) => void;
  onPlayPlaylistTrack: (playlist: RoomPlaylist, track: RoomPlaylistTrack, trackIndex: number) => void;
  onDeletePlaylist: (playlistId: string) => void;
  onDeletePlaylistTrack: (playlistId: string, trackId: string) => void;
  onPlayHistoryItem: (item: RoomHistoryItem) => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

export function PlaylistSidebar({
  room,
  theme,
  panelClass,
  inputClass,
  saving,
  newPlaylistName,
  expandedPlaylistId,
  playlistTrackInput,
  currentPlayableUrl,
  onNewPlaylistNameChange,
  onExpandedPlaylistIdChange,
  onSelectedPlaylistIdChange,
  onPlaylistTrackInputChange,
  onCreatePlaylist,
  onAddPlaylistTrack,
  onPlayPlaylistFromStart,
  onPlayPlaylistTrack,
  onDeletePlaylist,
  onDeletePlaylistTrack,
  onPlayHistoryItem,
  collapsed = false,
  onToggleCollapse,
}: PlaylistSidebarProps) {
  const [activeTab, setActiveTab] = useLocalStorage<"playlists" | "history">("party-time:sidebar-tab", "playlists");
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);

  function confirmDelete() {
    if (!pendingDelete) return;
    if (pendingDelete.type === "playlist") {
      setDeletingKey(`playlist-${pendingDelete.id}`);
      onDeletePlaylist(pendingDelete.id);
    } else {
      setDeletingKey(`track-${pendingDelete.trackId}`);
      onDeletePlaylistTrack(pendingDelete.playlistId, pendingDelete.trackId);
    }
    setPendingDelete(null);
  }
  const playlistCount = room.playlists.length;
  const historyCount = room.youtubeHistory.length;
  const compactIconButtonClass = cn(
    "inline-flex h-7 w-7 min-h-0 shrink-0 items-center justify-center rounded-md border p-0 text-[11px] font-bold transition disabled:cursor-not-allowed disabled:opacity-50 [&>svg]:h-3 [&>svg]:w-3 [&>svg]:shrink-0",
    theme.softButton
  );
  const compactInputClass = cn(inputClass, "min-h-8 px-2 py-1 text-xs");
  const compactActionClass = cn(
    "inline-flex h-8 min-h-0 items-center justify-center gap-1 rounded-md px-2 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50 [&>svg]:h-3 [&>svg]:w-3",
    theme.button
  );
  const swatchColorMap: Record<string, string> = {
    "bg-cyan-300": "#67e8f9", "bg-teal-300": "#5eead4", "bg-amber-300": "#fcd34d",
    "bg-sky-300": "#7dd3fc", "bg-lime-300": "#bef264", "bg-slate-900": "#0f172a",
    "bg-rose-400": "#fb7185", "bg-violet-400": "#a78bfa", "bg-emerald-300": "#6ee7b7",
    "bg-pink-300": "#f9a8d4", "shuffle-swatch": "#e879f9",
  };
  const accentColor = swatchColorMap[theme.swatch] ?? "#67e8f9";
  const isLightTheme = theme.page.includes("text-slate-950");
  const addBtnTextColor = theme.button.includes("text-white") ? "text-white" : "text-slate-950";

  if (collapsed) {
    return (
      <aside className={cn("relative order-3 min-h-0 overflow-hidden lg:order-1 lg:h-full hidden lg:flex lg:flex-col lg:items-center lg:justify-center lg:gap-3 lg:p-2 animate-fade-in", panelClass)}>
        <button
          className={compactIconButtonClass}
          onClick={onToggleCollapse}
          title="Expand playlist"
          type="button"
        >
          <ChevronRight size={14} />
        </button>
        <span className={cn("text-[10px] font-bold [writing-mode:vertical-rl] rotate-180", theme.textMuted)}>Playlist</span>
      </aside>
    );
  }

  return (
    <aside id="playlist-sidebar" className={cn("relative order-3 grid min-h-0 grid-rows-[auto_minmax(0,1fr)] gap-2 overflow-hidden p-2.5 lg:order-1 lg:h-full animate-slide-right", panelClass)}>
      <DropdownMenu
        id="modal-delete-confirm"
        open={!!pendingDelete}
        onClose={() => setPendingDelete(null)}
        position={pendingDelete?.pos ?? { top: 0, right: 0 }}
        panelClass={theme.modalTranslucent}
        className="w-56"
        label="Confirm"
        labelClass={theme.textMuted}
        showCloseButton
      >
        <div className="p-3">
          <div className="mb-2.5 flex items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-500/15 ring-1 ring-red-500/20">
              <Trash2 className="h-4 w-4 text-red-400" />
            </div>
            <p className="text-sm font-bold">Are you sure?</p>
          </div>
          <p className={cn("mb-3 text-xs leading-relaxed", theme.textMuted)}>
            {pendingDelete?.type === "playlist"
              ? `Delete "${pendingDelete.name}"? This cannot be undone.`
              : `Remove "${pendingDelete?.title}" from the playlist?`}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              className={cn("inline-flex h-8 items-center justify-center rounded-lg border px-3 text-xs font-bold transition", theme.softButton)}
              type="button"
              onClick={() => setPendingDelete(null)}
            >
              Cancel
            </button>
            <button
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-red-500 px-3 text-xs font-bold text-white transition hover:bg-red-400 active:scale-95 active:bg-red-600"
              type="button"
              onClick={confirmDelete}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          </div>
        </div>
      </DropdownMenu>
      <div id="playlist-tabs" className="flex items-center gap-1.5">
        <div className="grid flex-1 grid-cols-2 gap-1.5">
          <button
            className={cn(
              "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md border px-2 text-xs font-bold transition [&>svg]:h-3.5 [&>svg]:w-3.5",
              activeTab === "playlists" ? theme.button : theme.softButton
            )}
            type="button"
            onClick={() => setActiveTab("playlists")}
            aria-pressed={activeTab === "playlists"}
          >
            <ListMusic size={14} />
            Playlist
            <span className="rounded-sm border border-current/20 px-1 py-0.5 text-[10px] leading-none">{playlistCount}</span>
          </button>
          <button
            className={cn(
              "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md border px-2 text-xs font-bold transition [&>svg]:h-3.5 [&>svg]:w-3.5",
              activeTab === "history" ? theme.button : theme.softButton
            )}
            type="button"
            onClick={() => setActiveTab("history")}
            aria-pressed={activeTab === "history"}
          >
            <Radio size={14} />
            History
            <span className="rounded-sm border border-current/20 px-1 py-0.5 text-[10px] leading-none">{historyCount}</span>
          </button>
        </div>
        <button
          className={cn(compactIconButtonClass, "h-9! w-9! [&>svg]:h-4! [&>svg]:w-4! max-lg:hidden")}
          onClick={onToggleCollapse}
          title="Collapse playlist"
          type="button"
        >
          <ChevronLeft size={16} />
        </button>
      </div>

      {activeTab === "playlists" ? (
      <section id="playlists-content" className="animate-fade-in grid min-h-0 content-start gap-2 overflow-y-auto pr-1 no-scrollbar">
        <div>
          <p className={cn("text-[10px] font-semibold uppercase tracking-wide", theme.textMuted)}>Queue</p>
          <h2 className="text-sm font-bold">Playlists</h2>
        </div>

        <form className="grid grid-cols-[minmax(0,1fr)_auto] gap-1.5" onSubmit={onCreatePlaylist}>
          <input
            className={compactInputClass}
            value={newPlaylistName}
            onChange={(event) => onNewPlaylistNameChange(event.target.value)}
            placeholder="Love, Party, Old songs"
            maxLength={40}
            aria-label="New playlist name"
          />
          <button
            className={cn("flex items-center gap-1.5 cursor-pointer font-bold text-[13px] px-3 py-1 rounded-full border-0 outline-none transition-all duration-200 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100 shrink-0", addBtnTextColor)}
            style={{
              background: `linear-gradient(135deg, ${accentColor}99 0%, ${accentColor} 100%)`,
              boxShadow: `0 0.6em 1.4em -0.4em ${accentColor}88`,
            }}
            type="submit"
            disabled={saving}
            title={saving ? "Adding…" : "Add playlist"}
          >
            {saving ? (
              <Loader2 className="animate-spin" size={14} />
            ) : (
              <svg height={16} width={16} viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path d="M0 0h24v24H0z" fill="none" />
                <path d="M11 11V5h2v6h6v2h-6v6h-2v-6H5v-2z" fill="currentColor" />
              </svg>
            )}
            {saving ? "Adding…" : "Add"}
          </button>
        </form>

        <div className="grid gap-1.5">
          {room.playlists.length ? (
            room.playlists.map((playlist) => {
              const expanded = expandedPlaylistId === playlist.id;
              const activePlaylist = room.activePlaylistId === playlist.id;

              return (
                <div key={playlist.id} className="overflow-hidden rounded-md border border-white/10">
                  <div className={cn("grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-1.5 p-1.5", expanded ? theme.chip : "")}>
                    <button
                      className={compactIconButtonClass}
                      type="button"
                      onClick={() => {
                        onSelectedPlaylistIdChange(playlist.id);
                        onExpandedPlaylistIdChange(expanded ? "" : playlist.id);
                      }}
                      title={expanded ? "Collapse playlist" : "Expand playlist"}
                      aria-expanded={expanded}
                    >
                      {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                    </button>

                    <button
                      className="min-w-0 text-left"
                      type="button"
                      onClick={() => {
                        onSelectedPlaylistIdChange(playlist.id);
                        onExpandedPlaylistIdChange(expanded ? "" : playlist.id);
                      }}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate text-xs font-bold">{playlist.name}</span>
                        {activePlaylist ? <span className={cn("rounded-sm border px-1 py-0.5 text-[9px] font-bold uppercase leading-none", theme.chip)}>Live</span> : null}
                      </span>
                      <span className={cn("block text-[11px] font-semibold leading-4", theme.textMuted)}>
                        {playlist.tracks.length} {playlist.tracks.length === 1 ? "song" : "songs"}
                      </span>
                    </button>

                    <button
                      className={compactActionClass}
                      type="button"
                      onClick={() => onPlayPlaylistFromStart(playlist)}
                      disabled={!playlist.tracks.length}
                      title="Play playlist"
                    >
                      <Play size={12} />
                      Play
                    </button>

                    <button
                      className={compactIconButtonClass}
                      title="Delete playlist"
                      type="button"
                      disabled={deletingKey === `playlist-${playlist.id}`}
                      onClick={(e) => { if (deletingKey !== `playlist-${playlist.id}`) { const r = e.currentTarget.getBoundingClientRect(); setPendingDelete({ type: "playlist", id: playlist.id, name: playlist.name, pos: { top: r.bottom + 8, right: window.innerWidth - r.right } }); } }}
                    >
                      {deletingKey === `playlist-${playlist.id}` ? <Loader2 className="animate-spin" size={12} /> : <Trash2 size={12} />}
                    </button>
                  </div>

                  {expanded ? (
                    <div className="animate-slide-down grid gap-1.5 border-t border-white/10 p-1.5">
                      <form className="grid grid-cols-[minmax(0,1fr)_auto] gap-1.5" onSubmit={onAddPlaylistTrack}>
                        <input
                          className={compactInputClass}
                          value={playlistTrackInput}
                          onChange={(event) => onPlaylistTrackInputChange(event.target.value)}
                          placeholder={currentPlayableUrl || `Add YouTube link to ${playlist.name}`}
                          aria-label="Playlist YouTube link"
                        />
                        <button
                          className={cn("flex items-center gap-1.5 cursor-pointer font-bold text-[13px] px-3 py-1 rounded-full border-0 outline-none transition-all duration-200 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100 shrink-0", addBtnTextColor)}
                          style={{
                            background: `linear-gradient(135deg, ${accentColor}99 0%, ${accentColor} 100%)`,
                            boxShadow: `0 0.6em 1.4em -0.4em ${accentColor}88`,
                          }}
                          type="submit"
                          disabled={saving}
                          title={saving ? "Adding…" : "Add to playlist"}
                        >
                          {saving ? (
                            <Loader2 className="animate-spin" size={14} />
                          ) : (
                            <svg height={16} width={16} viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                              <path d="M0 0h24v24H0z" fill="none" />
                              <path d="M11 11V5h2v6h6v2h-6v6h-2v-6H5v-2z" fill="currentColor" />
                            </svg>
                          )}
                          {saving ? "Adding…" : "Add"}
                        </button>
                      </form>

                      <div className="max-h-[min(34svh,280px)] overflow-y-auto rounded-md border border-white/10 no-scrollbar">
                        {playlist.tracks.length ? (
                          playlist.tracks.map((track, trackIndex) => {
                            const active = activePlaylist && room.activeTrackIndex === trackIndex;

                            return (
                              <div key={track.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1.5 border-t border-white/10 px-1.5 py-1 first:border-t-0">
                                <button
                                  className={cn(compactIconButtonClass, active ? theme.button : "")}
                                  type="button"
                                  onClick={() => onPlayPlaylistTrack(playlist, track, trackIndex)}
                                  title="Play from here"
                                >
                                  {active ? <Play size={12} /> : trackIndex + 1}
                                </button>
                                <button className="min-w-0 text-left" type="button" onClick={() => onPlayPlaylistTrack(playlist, track, trackIndex)}>
                                  <span className="block truncate text-xs font-bold leading-4">{track.title}</span>
                                  <span className={cn("block truncate text-[11px] leading-4", theme.textMuted)}>{track.videoId}</span>
                                </button>
                                <button
                                  className={compactIconButtonClass}
                                  title="Remove song"
                                  type="button"
                                  disabled={deletingKey === `track-${track.id}`}
                                  onClick={(e) => { if (deletingKey !== `track-${track.id}`) { const r = e.currentTarget.getBoundingClientRect(); setPendingDelete({ type: "track", playlistId: playlist.id, trackId: track.id, title: track.title, pos: { top: r.bottom + 8, right: window.innerWidth - r.right } }); } }}
                                >
                                  {deletingKey === `track-${track.id}` ? <Loader2 className="animate-spin" size={12} /> : <Trash2 size={12} />}
                                </button>
                              </div>
                            );
                          })
                        ) : (
                          <div className={cn("px-2 py-4 text-center text-xs font-semibold", theme.textMuted)}>
                            Add songs, then Play starts this playlist automatically.
                          </div>
                        )}
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })
          ) : (
            <div className={cn("rounded-md border border-dashed px-2 py-4 text-center text-xs font-semibold", theme.chip)}>
              Create a playlist to start a queue.
            </div>
          )}
        </div>
      </section>
      ) : null}

      {activeTab === "history" ? (
      <section id="history-content" className="animate-fade-in grid min-h-0 grid-rows-[auto_minmax(0,1fr)] gap-2 border-t border-white/10 pt-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className={cn("text-[10px] font-semibold uppercase tracking-wide", theme.textMuted)}>Played</p>
            <h2 className="text-sm font-bold">History</h2>
          </div>
          <Radio size={16} />
        </div>

        <div className="grid min-h-0 content-start gap-1.5 overflow-y-auto pr-1 no-scrollbar">
          {room.youtubeHistory.length ? (
            room.youtubeHistory.map((item) => (
              <div key={item.id} className={cn("grid grid-cols-[auto_minmax(0,1fr)] items-center gap-1.5 rounded-md border p-1.5", theme.chip)}>
                <button
                  className={compactIconButtonClass}
                  type="button"
                  onClick={() => onPlayHistoryItem(item)}
                  title="Play from history"
                >
                  <Play size={12} />
                </button>
                <button className="min-w-0 text-left" type="button" onClick={() => onPlayHistoryItem(item)}>
                  <span className="block truncate text-xs font-bold leading-4">{item.title}</span>
                  <span className={cn("block truncate text-[11px] leading-4", theme.textMuted)}>
                    {new Date(item.playedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} Â· {item.videoId}
                  </span>
                </button>
              </div>
            ))
          ) : (
            <div className={cn("rounded-md border border-dashed px-2 py-4 text-center text-xs font-semibold", theme.chip)}>
              Loaded songs will land here with names.
            </div>
          )}
        </div>
      </section>
      ) : null}
    </aside>
  );
}
