"use client";

import type { FormEvent } from "react";
import { useState } from "react";
import { ChevronDown, ChevronRight, ListMusic, Play, Plus, Radio, Trash2 } from "lucide-react";
import type { RoomDetails, RoomHistoryItem, RoomPlaylist, RoomPlaylistTrack } from "@/lib/room-schema";
import { cn, type MovieRoomTheme } from "./theme";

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
}: PlaylistSidebarProps) {
  const [activeTab, setActiveTab] = useState<"playlists" | "history">("playlists");
  const playlistCount = room.playlists.length;
  const historyCount = room.youtubeHistory.length;

  return (
    <aside className={cn("order-2 grid content-start gap-3 p-3 lg:order-1", panelClass)}>
      <div className="grid grid-cols-2 gap-2">
        <button
          className={cn(
            "inline-flex min-h-11 items-center justify-center gap-2 rounded-md border px-3 text-sm font-bold transition",
            activeTab === "playlists" ? theme.button : theme.softButton
          )}
          type="button"
          onClick={() => setActiveTab("playlists")}
          aria-pressed={activeTab === "playlists"}
        >
          <ListMusic size={17} />
          Playlist
          <span className="rounded-sm border border-current/20 px-1.5 py-0.5 text-[10px]">{playlistCount}</span>
        </button>
        <button
          className={cn(
            "inline-flex min-h-11 items-center justify-center gap-2 rounded-md border px-3 text-sm font-bold transition",
            activeTab === "history" ? theme.button : theme.softButton
          )}
          type="button"
          onClick={() => setActiveTab("history")}
          aria-pressed={activeTab === "history"}
        >
          <Radio size={17} />
          History
          <span className="rounded-sm border border-current/20 px-1.5 py-0.5 text-[10px]">{historyCount}</span>
        </button>
      </div>

      {activeTab === "playlists" ? (
      <section className="grid gap-3">
        <div>
          <p className={cn("text-xs font-semibold uppercase tracking-wide", theme.textMuted)}>Queue</p>
          <h2 className="text-lg font-bold">Playlists</h2>
        </div>

        <form className="grid grid-cols-[minmax(0,1fr)_auto] gap-2" onSubmit={onCreatePlaylist}>
          <input
            className={inputClass}
            value={newPlaylistName}
            onChange={(event) => onNewPlaylistNameChange(event.target.value)}
            placeholder="Love, Party, Old songs"
            maxLength={40}
            aria-label="New playlist name"
          />
          <button className={cn("inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50", theme.button)} type="submit" disabled={saving}>
            <Plus size={17} />
            Add
          </button>
        </form>

        <div className="grid gap-2">
          {room.playlists.length ? (
            room.playlists.map((playlist) => {
              const expanded = expandedPlaylistId === playlist.id;
              const activePlaylist = room.activePlaylistId === playlist.id;

              return (
                <div key={playlist.id} className="overflow-hidden rounded-lg border border-white/10">
                  <div className={cn("grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-2 p-2", expanded ? theme.chip : "")}>
                    <button
                      className={cn("grid h-9 w-9 place-items-center rounded-md border transition", theme.softButton)}
                      type="button"
                      onClick={() => {
                        onSelectedPlaylistIdChange(playlist.id);
                        onExpandedPlaylistIdChange(expanded ? "" : playlist.id);
                      }}
                      title={expanded ? "Collapse playlist" : "Expand playlist"}
                      aria-expanded={expanded}
                    >
                      {expanded ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
                    </button>

                    <button
                      className="min-w-0 text-left"
                      type="button"
                      onClick={() => {
                        onSelectedPlaylistIdChange(playlist.id);
                        onExpandedPlaylistIdChange(expanded ? "" : playlist.id);
                      }}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="truncate text-sm font-bold">{playlist.name}</span>
                        {activePlaylist ? <span className={cn("rounded-sm border px-1.5 py-0.5 text-[10px] font-bold uppercase", theme.chip)}>Live</span> : null}
                      </span>
                      <span className={cn("mt-0.5 block text-xs font-semibold", theme.textMuted)}>
                        {playlist.tracks.length} {playlist.tracks.length === 1 ? "song" : "songs"}
                      </span>
                    </button>

                    <button
                      className={cn("inline-flex h-9 items-center justify-center gap-1.5 rounded-md px-3 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50", theme.button)}
                      type="button"
                      onClick={() => onPlayPlaylistFromStart(playlist)}
                      disabled={!playlist.tracks.length}
                      title="Play playlist"
                    >
                      <Play size={15} />
                      Play
                    </button>

                    <button className={cn("grid h-9 w-9 place-items-center rounded-md border transition", theme.softButton)} title="Delete playlist" type="button" onClick={() => onDeletePlaylist(playlist.id)}>
                      <Trash2 size={15} />
                    </button>
                  </div>

                  {expanded ? (
                    <div className="grid gap-2 border-t border-white/10 p-2">
                      <form className="grid grid-cols-[minmax(0,1fr)_auto] gap-2" onSubmit={onAddPlaylistTrack}>
                        <input
                          className={inputClass}
                          value={playlistTrackInput}
                          onChange={(event) => onPlaylistTrackInputChange(event.target.value)}
                          placeholder={currentPlayableUrl || `Add YouTube link to ${playlist.name}`}
                          aria-label="Playlist YouTube link"
                        />
                        <button className={cn("inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border px-3 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50", theme.softButton)} type="submit" disabled={saving}>
                          <Plus size={17} />
                          Add
                        </button>
                      </form>

                      <div className="max-h-64 overflow-y-auto rounded-md border border-white/10">
                        {playlist.tracks.length ? (
                          playlist.tracks.map((track, trackIndex) => {
                            const active = activePlaylist && room.activeTrackIndex === trackIndex;

                            return (
                              <div key={track.id} className="grid grid-cols-[36px_minmax(0,1fr)_36px] items-center gap-2 border-t border-white/10 px-2 py-2 first:border-t-0">
                                <button
                                  className={cn("grid h-8 w-8 place-items-center rounded-md border text-xs font-bold transition", active ? theme.button : theme.softButton)}
                                  type="button"
                                  onClick={() => onPlayPlaylistTrack(playlist, track, trackIndex)}
                                  title="Play from here"
                                >
                                  {active ? <Play size={14} /> : trackIndex + 1}
                                </button>
                                <button className="min-w-0 text-left" type="button" onClick={() => onPlayPlaylistTrack(playlist, track, trackIndex)}>
                                  <span className="block truncate text-sm font-bold">{track.title}</span>
                                  <span className={cn("block truncate text-xs", theme.textMuted)}>{track.videoId}</span>
                                </button>
                                <button className={cn("grid h-8 w-8 place-items-center rounded-md border transition", theme.softButton)} title="Remove song" type="button" onClick={() => onDeletePlaylistTrack(playlist.id, track.id)}>
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            );
                          })
                        ) : (
                          <div className={cn("px-3 py-6 text-center text-sm font-semibold", theme.textMuted)}>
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
            <div className={cn("rounded-lg border border-dashed px-3 py-6 text-center text-sm font-semibold", theme.chip)}>
              Create a playlist to start a queue.
            </div>
          )}
        </div>
      </section>
      ) : null}

      {activeTab === "history" ? (
      <section className="grid gap-3 border-t border-white/10 pt-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className={cn("text-xs font-semibold uppercase tracking-wide", theme.textMuted)}>Played</p>
            <h2 className="text-lg font-bold">History</h2>
          </div>
          <Radio size={20} />
        </div>

        <div className="grid max-h-72 gap-2 overflow-y-auto pr-1">
          {room.youtubeHistory.length ? (
            room.youtubeHistory.map((item) => (
              <div key={item.id} className={cn("grid grid-cols-[36px_minmax(0,1fr)] items-center gap-2 rounded-md border p-2", theme.chip)}>
                <button
                  className={cn("grid h-8 w-8 place-items-center rounded-md border transition", theme.softButton)}
                  type="button"
                  onClick={() => onPlayHistoryItem(item)}
                  title="Play from history"
                >
                  <Play size={14} />
                </button>
                <button className="min-w-0 text-left" type="button" onClick={() => onPlayHistoryItem(item)}>
                  <span className="block truncate text-sm font-bold">{item.title}</span>
                  <span className={cn("block truncate text-xs", theme.textMuted)}>
                    {new Date(item.playedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · {item.videoId}
                  </span>
                </button>
              </div>
            ))
          ) : (
            <div className={cn("rounded-lg border border-dashed px-3 py-6 text-center text-sm font-semibold", theme.chip)}>
              Loaded songs will land here with names.
            </div>
          )}
        </div>
      </section>
      ) : null}
    </aside>
  );
}
