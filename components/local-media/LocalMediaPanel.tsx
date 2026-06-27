"use client";

import type { RefObject } from "react";
import { useRef } from "react";
import { FileVideo, Gauge, Pause, Play, Radio, RotateCcw, Square, Upload, Volume2, VolumeX, Wifi } from "lucide-react";
import { cn, type MovieRoomTheme } from "@/components/movie-room/theme";
import type { LocalMediaController } from "@/hooks/useLocalMedia";

interface LocalMediaPanelProps {
  controller: LocalMediaController;
  canHost: boolean;
  theme: MovieRoomTheme;
}

const ACCEPT = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-matroska",
  "audio/mpeg",
  "audio/wav",
  "audio/mp4",
  "audio/aac",
  "audio/ogg",
  ".mp4",
  ".webm",
  ".mov",
  ".mkv",
  ".mp3",
  ".wav",
  ".m4a",
  ".aac",
  ".ogg",
].join(",");

function formatTime(value: number) {
  if (!Number.isFinite(value) || value <= 0) return "0:00";
  const total = Math.floor(value);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
    : `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function formatSize(bytes: number) {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function LocalMediaPanel({ controller, canHost, theme }: LocalMediaPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const {
    active,
    buffering,
    connectedPeerCount,
    currentTime,
    duration,
    error,
    hostMediaRef,
    isHost,
    isPlaying,
    localUrl,
    loop,
    metadata,
    muted,
    peerStatuses,
    playbackRate,
    remoteMediaRef,
    selectFile,
    startCaptureFromHostElement,
    status,
    volume,
  } = controller;

  const progress = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;
  const route = peerStatuses.some((peer) => peer.route === "turn")
    ? "TURN"
    : peerStatuses.some((peer) => peer.route === "p2p")
    ? "P2P"
    : "Waiting";
  const totalBitrate = peerStatuses.reduce((sum, peer) => sum + peer.bitrateKbps, 0);
  const avgLatency = peerStatuses.filter((peer) => peer.latencyMs !== null);
  const latency = avgLatency.length
    ? Math.round(avgLatency.reduce((sum, peer) => sum + (peer.latencyMs ?? 0), 0) / avgLatency.length)
    : null;

  return (
    <section className={cn("mt-2 overflow-hidden rounded-2xl border shadow-xl backdrop-blur-xl", theme.panel)}>
      <input
        ref={fileInputRef}
        className="hidden"
        type="file"
        accept={ACCEPT}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void selectFile(file);
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white">
            <FileVideo size={16} />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-black text-white">{metadata?.name ?? "Local Media Stream"}</p>
            <p className="truncate text-[10px] font-semibold text-white/45">
              {isHost ? "You are hosting" : active ? `${metadata?.hostName ?? "Host"} is controlling playback` : "No upload. P2P streaming only."}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {canHost ? (
            <button
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-2.5 text-[11px] font-black text-white transition hover:bg-white/20 active:scale-95"
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Play local media"
            >
              <Upload size={13} />
              Play Local
            </button>
          ) : null}
          {active && isHost ? (
            <button
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-red-500 text-white transition hover:bg-red-400 active:scale-95"
              type="button"
              onClick={controller.stop}
              title="Stop stream"
            >
              <Square size={13} />
            </button>
          ) : null}
        </div>
      </div>

      {active && metadata ? (
        <div className="grid gap-2 p-2 lg:grid-cols-[minmax(0,1fr)_220px]">
          <div className="relative min-h-40 overflow-hidden rounded-xl bg-black">
            {isHost && localUrl ? (
              metadata.kind === "video" ? (
                <video
                  ref={hostMediaRef as RefObject<HTMLVideoElement>}
                  className="h-full max-h-[42svh] w-full object-contain"
                  src={localUrl}
                  playsInline
                  muted={muted}
                  loop={loop}
                  preload="metadata"
                  onLoadedMetadata={startCaptureFromHostElement}
                  onTimeUpdate={(event) => controller.noteTimeUpdate(event.currentTarget.currentTime)}
                  onWaiting={controller.markBuffering}
                  onPlaying={controller.markPlaying}
                  onEnded={controller.stop}
                />
              ) : (
                <div className="grid h-40 place-items-center bg-linear-to-br from-slate-950 to-zinc-900 px-4 text-center">
                  <Radio size={38} className="text-white/35" />
                  <audio
                    ref={hostMediaRef as RefObject<HTMLAudioElement>}
                    src={localUrl}
                    muted={muted}
                    loop={loop}
                    preload="metadata"
                    onLoadedMetadata={startCaptureFromHostElement}
                    onTimeUpdate={(event) => controller.noteTimeUpdate(event.currentTarget.currentTime)}
                    onWaiting={controller.markBuffering}
                    onPlaying={controller.markPlaying}
                    onEnded={controller.stop}
                  />
                </div>
              )
            ) : metadata.kind === "video" ? (
              <video
                ref={remoteMediaRef as RefObject<HTMLVideoElement>}
                className="h-full max-h-[42svh] w-full object-contain"
                autoPlay
                playsInline
                muted={muted}
              />
            ) : (
              <div className="grid h-40 place-items-center bg-linear-to-br from-slate-950 to-zinc-900 px-4 text-center">
                <Radio size={38} className="text-white/35" />
                <audio ref={remoteMediaRef as RefObject<HTMLAudioElement>} autoPlay muted={muted} />
              </div>
            )}

            {buffering ? (
              <div className="absolute inset-0 grid place-items-center bg-black/45 text-xs font-black uppercase tracking-widest text-white">
                Buffering
              </div>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-2 gap-1.5 text-[10px] font-semibold text-white/60">
              <span className="rounded-lg bg-white/8 px-2 py-1">{formatTime(duration)}</span>
              <span className="rounded-lg bg-white/8 px-2 py-1">{metadata.width && metadata.height ? `${metadata.width}x${metadata.height}` : metadata.kind.toUpperCase()}</span>
              <span className="rounded-lg bg-white/8 px-2 py-1">{formatSize(metadata.size)}</span>
              <span className="rounded-lg bg-white/8 px-2 py-1">{metadata.bitrateKbps ? `${metadata.bitrateKbps} kbps` : "Bitrate n/a"}</span>
            </div>

            <div className="rounded-xl border border-white/10 bg-black/20 p-2">
              <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-white/55">
                <span>{formatTime(currentTime)}</span>
                <span>{Math.round(progress)}%</span>
              </div>
              <input
                className="h-1 w-full accent-white"
                type="range"
                min={0}
                max={Math.max(1, duration)}
                step={0.1}
                value={Math.min(currentTime, Math.max(1, duration))}
                disabled={!isHost}
                onChange={(event) => controller.seek(Number(event.target.value))}
              />
            </div>

            <div className="grid grid-cols-5 gap-1">
              <button className="flex h-8 items-center justify-center rounded-lg bg-white/10 text-white disabled:opacity-35" type="button" disabled={!isHost} onClick={isPlaying ? controller.pause : controller.play} title={isPlaying ? "Pause" : "Play"}>
                {isPlaying ? <Pause size={14} /> : <Play size={14} />}
              </button>
              <button className={cn("flex h-8 items-center justify-center rounded-lg text-white", muted ? "bg-red-500/40" : "bg-white/10")} type="button" onClick={controller.toggleMute} title={muted ? "Unmute" : "Mute"}>
                {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
              </button>
              <button className={cn("flex h-8 items-center justify-center rounded-lg text-white disabled:opacity-35", loop ? "bg-emerald-500/35" : "bg-white/10")} type="button" disabled={!isHost} onClick={controller.toggleLoop} title="Loop">
                <RotateCcw size={14} />
              </button>
              <select
                className="col-span-2 h-8 rounded-lg border border-white/10 bg-black/35 px-2 text-[11px] font-bold text-white"
                value={playbackRate}
                disabled={!isHost}
                onChange={(event) => controller.setRate(Number(event.target.value))}
                aria-label="Playback speed"
              >
                {[0.5, 0.75, 1, 1.25, 1.5, 2].map((rate) => (
                  <option key={rate} value={rate}>{rate}x</option>
                ))}
              </select>
            </div>

            <label className="grid gap-1 text-[10px] font-bold text-white/55">
              <span>Volume {volume}%</span>
              <input className="h-1 accent-white" type="range" min={0} max={100} value={volume} onChange={(event) => controller.setVolume(Number(event.target.value))} />
            </label>

            <div className="grid grid-cols-2 gap-1.5 text-[10px] font-semibold text-white/60">
              <span className="inline-flex items-center gap-1 rounded-lg bg-white/8 px-2 py-1"><Wifi size={10} /> {route}</span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-white/8 px-2 py-1"><Gauge size={10} /> {connectedPeerCount}/{peerStatuses.length}</span>
              <span className="rounded-lg bg-white/8 px-2 py-1">{totalBitrate} kbps</span>
              <span className="rounded-lg bg-white/8 px-2 py-1">{latency === null ? "Latency n/a" : `${latency} ms`}</span>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs font-semibold text-white/45">
          <span>{status === "selecting" ? "Reading media metadata..." : "Host can stream a local file directly to this room."}</span>
          <span className="rounded-full bg-white/8 px-2 py-0.5">No server upload</span>
        </div>
      )}

      {error ? (
        <p className="border-t border-red-300/20 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-100">{error}</p>
      ) : null}
    </section>
  );
}
