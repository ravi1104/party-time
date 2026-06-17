"use client";

import type { FormEvent } from "react";
import { useState } from "react";
import { useLocalStorage } from "@/lib/use-local-storage";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ListMusic,
  Loader2,
  Play,
  Plus,
  Radio,
  Trash2,
} from "lucide-react";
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

/* ── Shared dark-glass button styles ── */
const iconBtn =
  "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/8 bg-white/4 text-white/50 transition hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 [&>svg]:h-3.5 [&>svg]:w-3.5";

const playBtn =
  "inline-flex h-8 items-center justify-center gap-1.5 rounded-xl border border-white/8 bg-white/4 px-3 text-xs font-bold text-white/60 transition hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 [&>svg]:h-3.5 [&>svg]:w-3.5";

const addBtn =
  "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold text-white transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100";

export function PlaylistSidebar({
  room,
  theme,
  panelClass,
  inputClass,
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
  const [saving, setSaving] = useState(false);

  async function handleCreatePlaylist(event: FormEvent<HTMLFormElement>) {
    setSaving(true);
    try { await Promise.resolve(onCreatePlaylist(event)); } finally { setSaving(false); }
  }

  async function handleAddPlaylistTrack(event: FormEvent<HTMLFormElement>) {
    setSaving(true);
    try { await Promise.resolve(onAddPlaylistTrack(event)); } finally { setSaving(false); }
  }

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

  const swatchColorMap: Record<string, string> = {
    "bg-cyan-300": "#67e8f9", "bg-teal-300": "#5eead4", "bg-amber-300": "#fcd34d",
    "bg-sky-300": "#7dd3fc", "bg-lime-300": "#bef264", "bg-slate-900": "#0f172a",
    "bg-rose-400": "#fb7185", "bg-violet-400": "#a78bfa", "bg-emerald-300": "#6ee7b7",
    "bg-pink-300": "#f9a8d4", "shuffle-swatch": "#e879f9",
  };
  const accentColor = swatchColorMap[theme.swatch] ?? "#67e8f9";
  const compactInputClass = cn(inputClass, "min-h-8 px-2.5 py-1.5 text-xs rounded-xl");

  if (collapsed) {
    return (
      <aside className={cn("relative order-3 min-h-0 overflow-hidden lg:order-1 lg:h-full hidden lg:flex lg:flex-col lg:items-center lg:justify-center lg:gap-3 lg:p-2", panelClass)}>
        <button className={iconBtn} onClick={onToggleCollapse} title="Expand playlist" type="button">
          <ChevronRight size={14} />
        </button>
        <span className={cn("text-[10px] font-bold [writing-mode:vertical-rl] rotate-180", theme.textMuted)}>Playlist</span>
      </aside>
    );
  }

  return (
    <aside id="playlist-sidebar" className={cn("relative order-3 grid min-h-0 grid-rows-[auto_minmax(0,1fr)] gap-2 overflow-hidden p-3 lg:order-1 lg:h-full lg:animate-slide-right", panelClass)}>

      {/* ── Delete confirm modal ── */}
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
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-red-500/15 ring-1 ring-red-500/20">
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
              className={cn("inline-flex h-8 items-center justify-center rounded-xl border border-white/8 bg-white/4 px-3 text-xs font-bold text-white/60 transition hover:bg-white/10 hover:text-white")}
              type="button"
              onClick={() => setPendingDelete(null)}
            >
              Cancel
            </button>
            <button
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-xl bg-red-500/80 px-3 text-xs font-bold text-white transition hover:bg-red-500 active:scale-95"
              type="button"
              onClick={confirmDelete}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          </div>
        </div>
      </DropdownMenu>

      {/* ── Tab toggle ── */}
      <div id="playlist-tabs" className="flex items-center gap-2">
        <div className="flex flex-1 rounded-xl border border-white/8 bg-white/4 p-1 backdrop-blur-sm">
          <button
            className={cn(
              "flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-black transition-all duration-200",
              activeTab === "playlists" ? "bg-white text-slate-950 shadow-md" : "text-white/40 hover:text-white/70"
            )}
            type="button"
            onClick={() => setActiveTab("playlists")}
            aria-pressed={activeTab === "playlists"}
          >
            <ListMusic size={13} />
            Playlist
            <span className={cn("rounded-md px-1.5 py-0.5 text-[10px] font-black leading-none tabular-nums", activeTab === "playlists" ? "bg-slate-950/10" : "bg-white/10 text-white/50")}>
              {playlistCount}
            </span>
          </button>
          <button
            className={cn(
              "flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-black transition-all duration-200",
              activeTab === "history" ? "bg-white text-slate-950 shadow-md" : "text-white/40 hover:text-white/70"
            )}
            type="button"
            onClick={() => setActiveTab("history")}
            aria-pressed={activeTab === "history"}
          >
            <Radio size={13} />
            History
            <span className={cn("rounded-md px-1.5 py-0.5 text-[10px] font-black leading-none tabular-nums", activeTab === "history" ? "bg-slate-950/10" : "bg-white/10 text-white/50")}>
              {historyCount}
            </span>
          </button>
        </div>
        <button
          className={cn(iconBtn, "max-lg:hidden")}
          onClick={onToggleCollapse}
          title="Collapse playlist"
          type="button"
        >
          <ChevronLeft size={14} />
        </button>
      </div>

      {/* ══════════════ PLAYLISTS TAB ══════════════ */}
      {activeTab === "playlists" ? (
        <section id="playlists-content" className="grid min-h-0 content-start gap-3 overflow-y-auto pr-0.5 no-scrollbar">

          {/* Header + create form */}
          <div>
            <p className="mb-0.5 text-[10px] font-black uppercase tracking-widest text-white/30">Queue</p>
            <h2 className="text-sm font-black text-white/80">Playlists</h2>
          </div>

          <form className="flex gap-2" onSubmit={handleCreatePlaylist}>
            <input
              className={compactInputClass}
              value={newPlaylistName}
              onChange={(e) => onNewPlaylistNameChange(e.target.value)}
              placeholder="Love, Party, Old songs"
              maxLength={40}
              aria-label="New playlist name"
            />
            <button
              className={cn(addBtn)}
              style={{ background: `linear-gradient(135deg, ${accentColor}99 0%, ${accentColor} 100%)` }}
              type="submit"
              disabled={saving}
              title={saving ? "Adding…" : "Add playlist"}
            >
              {saving ? <Loader2 className="animate-spin" size={13} /> : <Plus size={13} />}
              {saving ? "Adding…" : "Add"}
            </button>
          </form>

          {/* Playlist list */}
          <div className="grid gap-2">
            {room.playlists.length ? (
              room.playlists.map((playlist) => {
                const expanded = expandedPlaylistId === playlist.id;
                const activePlaylist = room.activePlaylistId === playlist.id;

                return (
                  <div key={playlist.id} className="overflow-hidden rounded-2xl border border-white/8 bg-white/3">

                    {/* Playlist row */}
                    <div className={cn("grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-1.5 px-2 py-2", expanded ? "border-b border-white/8" : "")}>
                      <button
                        className={iconBtn}
                        type="button"
                        onClick={() => {
                          onSelectedPlaylistIdChange(playlist.id);
                          onExpandedPlaylistIdChange(expanded ? "" : playlist.id);
                        }}
                        title={expanded ? "Collapse" : "Expand"}
                        aria-expanded={expanded}
                      >
                        {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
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
                          <span className="truncate text-xs font-black text-white/80">{playlist.name}</span>
                          {activePlaylist && (
                            <span className="rounded-md border border-purple-400/20 bg-purple-500/20 px-1.5 py-0.5 text-[9px] font-black uppercase leading-none text-purple-300">
                              Live
                            </span>
                          )}
                        </span>
                        <span className="block text-[11px] font-semibold leading-4 text-white/30">
                          {playlist.tracks.length} {playlist.tracks.length === 1 ? "song" : "songs"}
                        </span>
                      </button>

                      <button
                        className={playBtn}
                        type="button"
                        onClick={() => onPlayPlaylistFromStart(playlist)}
                        disabled={!playlist.tracks.length}
                        title="Play playlist"
                      >
                        <Play size={12} />
                        Play
                      </button>

                      <button
                        className={cn(iconBtn, "hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-400")}
                        title="Delete playlist"
                        type="button"
                        disabled={deletingKey === `playlist-${playlist.id}`}
                        onClick={(e) => {
                          if (deletingKey !== `playlist-${playlist.id}`) {
                            const r = e.currentTarget.getBoundingClientRect();
                            setPendingDelete({ type: "playlist", id: playlist.id, name: playlist.name, pos: { top: r.bottom + 8, right: window.innerWidth - r.right } });
                          }
                        }}
                      >
                        {deletingKey === `playlist-${playlist.id}` ? <Loader2 className="animate-spin" size={13} /> : <Trash2 size={13} />}
                      </button>
                    </div>

                    {/* Expanded tracks */}
                    {expanded && (
                      <div className="animate-slide-down grid gap-2 p-2">
                        <form className="flex gap-2" onSubmit={handleAddPlaylistTrack}>
                          <input
                            className={compactInputClass}
                            value={playlistTrackInput}
                            onChange={(e) => onPlaylistTrackInputChange(e.target.value)}
                            placeholder={currentPlayableUrl || `YouTube link for ${playlist.name}`}
                            aria-label="Playlist YouTube link"
                          />
                          <button
                            className={cn(addBtn)}
                            style={{ background: `linear-gradient(135deg, ${accentColor}99 0%, ${accentColor} 100%)` }}
                            type="submit"
                            disabled={saving}
                            title={saving ? "Adding…" : "Add to playlist"}
                          >
                            {saving ? <Loader2 className="animate-spin" size={13} /> : <Plus size={13} />}
                            {saving ? "Adding…" : "Add"}
                          </button>
                        </form>

                        <div className="max-h-[min(34svh,280px)] overflow-y-auto rounded-xl border border-white/8 no-scrollbar">
                          {playlist.tracks.length ? (
                            playlist.tracks.map((track, trackIndex) => {
                              const active = activePlaylist && room.activeTrackIndex === trackIndex;
                              return (
                                <div
                                  key={track.id}
                                  className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1.5 border-t border-white/8 px-2 py-1.5 first:border-t-0 hover:bg-white/3"
                                >
                                  <button
                                    className={cn(iconBtn, active ? "border-purple-400/20 bg-purple-500/20 text-purple-300 hover:bg-purple-500/30" : "")}
                                    type="button"
                                    onClick={() => onPlayPlaylistTrack(playlist, track, trackIndex)}
                                    title="Play from here"
                                  >
                                    {active ? <Play size={12} /> : <span className="text-[10px] font-black">{trackIndex + 1}</span>}
                                  </button>
                                  <button className="min-w-0 text-left" type="button" onClick={() => onPlayPlaylistTrack(playlist, track, trackIndex)}>
                                    <span className="block truncate text-xs font-bold leading-4 text-white/80">{track.title}</span>
                                    <span className="block truncate text-[11px] leading-4 text-white/30">{track.videoId}</span>
                                  </button>
                                  <button
                                    className={cn(iconBtn, "hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-400")}
                                    title="Remove song"
                                    type="button"
                                    disabled={deletingKey === `track-${track.id}`}
                                    onClick={(e) => {
                                      if (deletingKey !== `track-${track.id}`) {
                                        const r = e.currentTarget.getBoundingClientRect();
                                        setPendingDelete({ type: "track", playlistId: playlist.id, trackId: track.id, title: track.title, pos: { top: r.bottom + 8, right: window.innerWidth - r.right } });
                                      }
                                    }}
                                  >
                                    {deletingKey === `track-${track.id}` ? <Loader2 className="animate-spin" size={12} /> : <Trash2 size={12} />}
                                  </button>
                                </div>
                              );
                            })
                          ) : (
                            <p className="px-3 py-5 text-center text-xs font-semibold text-white/30">
                              Add songs, then Play starts this playlist.
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="rounded-2xl border border-dashed border-white/10 px-4 py-6 text-center">
                <p className="text-xs font-semibold text-white/30">Create a playlist to start a queue.</p>
              </div>
            )}
          </div>
        </section>
      ) : null}

      {/* ══════════════ HISTORY TAB ══════════════ */}
      {activeTab === "history" ? (
        <section id="history-content" className="grid min-h-0 grid-rows-[auto_minmax(0,1fr)] gap-3">

          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="mb-0.5 text-[10px] font-black uppercase tracking-widest text-white/30">Played</p>
              <h2 className="text-sm font-black text-white/80">History</h2>
            </div>
            <Radio size={15} className="text-white/20" />
          </div>

          <div className="grid min-h-0 content-start gap-2 overflow-y-auto pr-0.5 no-scrollbar">
            {room.youtubeHistory.length ? (
              room.youtubeHistory.map((item) => (
                <div
                  key={item.id}
                  className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2 rounded-xl border border-white/8 bg-white/3 px-2 py-1.5 transition hover:bg-white/6"
                >
                  <button
                    className={iconBtn}
                    type="button"
                    onClick={() => onPlayHistoryItem(item)}
                    title="Play from history"
                  >
                    <Play size={12} />
                  </button>
                  <button className="min-w-0 text-left" type="button" onClick={() => onPlayHistoryItem(item)}>
                    <span className="block truncate text-xs font-bold leading-4 text-white/80">{item.title}</span>
                    <span className="flex items-center gap-1 text-[11px] leading-4 text-white/30">
                      <Clock3 size={10} className="shrink-0" />
                      {new Date(item.playedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      <span className="text-white/15">·</span>
                      <span className="truncate">{item.videoId}</span>
                    </span>
                  </button>
                </div>
              ))
            ) : (
              <div className="rounded-2xl border border-dashed border-white/10 px-4 py-6 text-center">
                <p className="text-xs font-semibold text-white/30">Loaded songs will land here with names.</p>
              </div>
            )}
          </div>
        </section>
      ) : null}
    </aside>
  );
}
