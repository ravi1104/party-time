"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Camera, CameraOff, Gauge, Mic, MicOff, MonitorUp, MoreHorizontal, Music, Radio, Settings2, Volume2 } from "lucide-react";
import type { RoomVoiceChat } from "@/hooks/useRoomVoiceChat";
import type { PresenceUser } from "./types";
import { DropdownMenu } from "./DropdownMenu";
import { cn, type MovieRoomTheme } from "./theme";

interface MediaPresencePanelProps {
  users: PresenceUser[];
  currentUserId?: string | null;
  theme: MovieRoomTheme;
  voice: RoomVoiceChat;
  localVolume: number;
  onLocalVolumeChange: (value: number) => void;
  onCommitVolume: () => void;
}

const PANEL_MARGIN = 8;

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function getPanelWidth() {
  if (typeof window === "undefined") return 380;
  return Math.min(window.innerWidth * 0.92, 380);
}

function clampPanelPosition(position: { top: number; left: number }, panel?: HTMLElement | null) {
  if (typeof window === "undefined") return position;
  const width = panel?.offsetWidth || getPanelWidth();
  const height = panel?.offsetHeight || 430;
  return {
    left: clamp(position.left, PANEL_MARGIN, Math.max(PANEL_MARGIN, window.innerWidth - width - PANEL_MARGIN)),
    top: clamp(position.top, PANEL_MARGIN, Math.max(PANEL_MARGIN, window.innerHeight - height - PANEL_MARGIN)),
  };
}

function StreamVideo({ stream, muted, className }: { stream: MediaStream; muted?: boolean; className?: string }) {
  const ref = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.srcObject = stream;
    const play = () => void video.play().catch(() => undefined);
    play();
    window.addEventListener("pointerdown", play);
    window.addEventListener("keydown", play);
    return () => {
      window.removeEventListener("pointerdown", play);
      window.removeEventListener("keydown", play);
      video.srcObject = null;
    };
  }, [stream]);

  return <video ref={ref} className={className} autoPlay playsInline muted={muted} />;
}

function RemoteAudio({ stream, volume }: { stream: MediaStream; volume: number }) {
  const ref = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const audio = ref.current;
    if (!audio) return;
    audio.srcObject = stream;
    audio.muted = false;
    audio.volume = Math.max(0, Math.min(1, volume / 100));
    const play = () => void audio.play().catch(() => undefined);
    play();
    window.addEventListener("pointerdown", play);
    window.addEventListener("keydown", play);
    return () => {
      window.removeEventListener("pointerdown", play);
      window.removeEventListener("keydown", play);
      audio.srcObject = null;
    };
  }, [stream, volume]);

  return <audio ref={ref} autoPlay playsInline />;
}

function SliderRow({
  label,
  value,
  onChange,
  onCommit,
  icon,
  textClass,
  mutedClass,
  max = 160,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  onCommit?: () => void;
  icon: ReactNode;
  textClass: string;
  mutedClass: string;
  max?: number;
}) {
  return (
    <label className="grid gap-1.5">
      <span className={cn("flex items-center justify-between gap-2 text-[11px] font-bold", textClass)}>
        <span className="inline-flex items-center gap-1.5">{icon}{label}</span>
        <span className={cn("font-mono", mutedClass)}>{value}%</span>
      </span>
      <input
        className="h-1.5 accent-white"
        type="range"
        min={0}
        max={max}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        onMouseUp={onCommit}
        onTouchEnd={onCommit}
      />
    </label>
  );
}

export function MediaPresencePanel({ users, currentUserId, theme, voice, localVolume, onLocalVolumeChange, onCommitVolume }: MediaPresencePanelProps) {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState({ top: PANEL_MARGIN, left: PANEL_MARGIN });
  const mediaButtonRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const usersById = useMemo(() => new Map(users.map((user) => [user.id, user])), [users]);
  const remoteByUser = useMemo(() => new Map(voice.remoteMedia.map((media) => [media.userId, media])), [voice.remoteMedia]);
  const self = currentUserId ? usersById.get(currentUserId) : null;
  const isLightTheme = theme.page.includes("text-slate-950");
  const modalTextClass = isLightTheme ? "text-slate-950" : "text-white";
  const modalMutedClass = isLightTheme ? theme.textMuted : "text-white/70";
  const modalInsetClass = isLightTheme ? "border-slate-900/10 bg-slate-900/5" : "border-white/10 bg-black/15";

  const tileUsers = users.filter((user) => user.id !== currentUserId);

  useEffect(() => {
    if (!open) return;
    setMenuPos((position) => clampPanelPosition(position, panelRef.current));

    function handleResize() {
      setMenuPos((position) => clampPanelPosition(position, panelRef.current));
    }

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [open]);

  function openMediaMenu() {
    const panelWidth = getPanelWidth();
    const estimatedHeight = 430;
    const buttonRect = mediaButtonRef.current?.getBoundingClientRect();
    const fallbackLeft = Math.max(PANEL_MARGIN, (window.innerWidth - panelWidth) / 2);
    const fallbackTop = Math.max(PANEL_MARGIN, (window.innerHeight - estimatedHeight) / 2);

    if (!buttonRect) {
      setMenuPos(clampPanelPosition({ top: fallbackTop, left: fallbackLeft }));
      setOpen(true);
      return;
    }

    const belowTop = buttonRect.bottom + PANEL_MARGIN;
    const aboveTop = buttonRect.top - estimatedHeight - PANEL_MARGIN;
    const top = belowTop + estimatedHeight <= window.innerHeight - PANEL_MARGIN ? belowTop : aboveTop;
    const left = buttonRect.right - panelWidth;
    setMenuPos(clampPanelPosition({ top, left }));
    setOpen(true);
  }

  return (
    <div id="online-media-panel" className="relative flex items-center gap-2 px-3 py-2">
      {voice.remoteMedia.map((media) => (
        <RemoteAudio key={media.userId} stream={media.stream} volume={voice.voiceVolume} />
      ))}

      {/* Left: controls */}
      <div className="flex shrink-0 flex-col items-center gap-1">
        <button
          ref={mediaButtonRef}
          className={cn("inline-flex h-8 w-8 items-center justify-center rounded-xl transition active:scale-95", theme.softButton)}
          type="button"
          onClick={() => { if (open) { setOpen(false); } else { openMediaMenu(); } }}
          title="Voice, video, and screen share"
          aria-expanded={open}
        >
          <MoreHorizontal size={15} />
        </button>
        <div className={cn("inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide", theme.chip)}>
          <Radio size={9} />
          {users.length}
        </div>
      </div>

      {/* Right: tiles */}
      <div className="flex flex-1 gap-2 overflow-x-auto no-scrollbar">
        {self ? (
          <div className="relative grid h-16 min-w-24 overflow-hidden rounded-xl border border-white/10 bg-black/25">
            {voice.localPreviewStream ? (
              <StreamVideo stream={voice.localPreviewStream} muted className="absolute inset-0 h-full w-full object-cover" />
            ) : (
              <div className="absolute inset-0 grid place-items-center bg-white/5">
                {self.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={self.avatarUrl} alt="You" className="h-9 w-9 rounded-full border border-white/40 object-cover" />
                ) : (
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-xs font-black text-white">
                    {self.name?.charAt(0).toUpperCase()}
                  </div>
                )}
              </div>
            )}
            <div className="relative z-10 flex h-full flex-col justify-between bg-linear-to-t from-black/75 via-transparent to-transparent p-1">
              <div className="flex justify-end gap-0.5">
                <span className={cn("rounded-full p-0.5", voice.micEnabled ? "bg-emerald-400 text-black" : "bg-black/55 text-white/60")}>
                  {voice.micEnabled ? <Mic size={8} /> : <MicOff size={8} />}
                </span>
                <span className={cn("rounded-full p-0.5", voice.cameraEnabled ? "bg-sky-300 text-black" : "bg-black/55 text-white/60")}>
                  {voice.cameraEnabled ? <Camera size={8} /> : <CameraOff size={8} />}
                </span>
              </div>
              <p className="truncate text-[9px] font-black text-white">You</p>
            </div>
          </div>
        ) : null}

        {tileUsers.map((user, index) => {
          const remote = remoteByUser.get(user.id);
          const dotColors = ["#6ee7b7", "#93c5fd", "#d8b4fe", "#fda4af"];
          const dot = dotColors[index % dotColors.length];

          return (
            <div key={user.id} className="relative grid h-16 min-w-24 overflow-hidden rounded-xl border border-white/10 bg-black/25">
              {remote?.hasVideo ? (
                <StreamVideo stream={remote.stream} muted className="absolute inset-0 h-full w-full object-cover" />
              ) : (
                <div className="absolute inset-0 grid place-items-center bg-white/5">
                  {user.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={user.avatarUrl} alt={user.name} className="h-7 w-7 rounded-full border object-cover" style={{ borderColor: dot }} />
                  ) : (
                    <div className="flex h-9 w-9 items-center justify-center rounded-full text-xs font-black text-white" style={{ backgroundColor: dot }}>
                      {user.name?.charAt(0).toUpperCase()}
                    </div>
                  )}
                </div>
              )}
              <div className="relative z-10 flex h-full flex-col justify-between bg-linear-to-t from-black/75 via-transparent to-transparent p-1">
                <div className="flex justify-end gap-0.5">
                  <span className={cn("rounded-full p-0.5", remote?.hasAudio ? "bg-emerald-400 text-black" : "bg-black/55 text-white/60")}>
                    {remote?.hasAudio ? <Mic size={8} /> : <MicOff size={8} />}
                  </span>
                  {remote?.hasVideo ? <span className="rounded-full bg-sky-300 p-0.5 text-black"><Camera size={8} /></span> : null}
                </div>
                <p className="truncate text-[9px] font-black text-white">{user.name}</p>
              </div>
            </div>
          );
        })}
      </div>

      <DropdownMenu
        id="modal-room-media"
        open={open}
        onClose={() => setOpen(false)}
        position={menuPos}
        label="Room media"
        description="Your mic, camera, screen and listening mix"
        labelClass={modalMutedClass}
        panelClass={theme.modalTranslucent}
        className="w-[min(92vw,300px)]"
        showCloseButton
      >
        <div ref={panelRef}>
          <div className="grid gap-2 p-3">
            <div className="grid grid-cols-3 gap-1.5">
              <button
                className={cn("grid gap-0.5 rounded-md border px-2 py-2 text-center text-[10px] font-black transition active:scale-95", voice.micEnabled ? "border-emerald-300/40 bg-emerald-400/20 text-emerald-50" : theme.softButton)}
                type="button"
                onClick={voice.toggleMic}
              >
                {voice.micEnabled ? <Mic className="mx-auto" size={14} /> : <MicOff className="mx-auto" size={14} />}
                {voice.micEnabled ? "Mic on" : "Muted"}
              </button>
              <button
                className={cn("grid gap-0.5 rounded-md border px-2 py-2 text-center text-[10px] font-black transition active:scale-95", voice.cameraEnabled ? "border-sky-300/40 bg-sky-400/20 text-sky-50" : theme.softButton)}
                type="button"
                onClick={voice.toggleCamera}
              >
                {voice.cameraEnabled ? <Camera className="mx-auto" size={14} /> : <CameraOff className="mx-auto" size={14} />}
                {voice.cameraEnabled ? "Video on" : "Video"}
              </button>
              <button
                className={cn("grid gap-0.5 rounded-md border px-2 py-2 text-center text-[10px] font-black transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40", voice.screenEnabled ? "border-violet-300/40 bg-violet-400/20 text-violet-50" : theme.softButton)}
                type="button"
                onClick={voice.toggleScreen}
                disabled={!voice.canShareScreen}
                title={voice.canShareScreen ? "Share a screen, window, or tab" : "Screen share is not available on this device"}
              >
                <MonitorUp className="mx-auto" size={14} />
                {voice.canShareScreen ? (voice.screenEnabled ? "Sharing" : "Share") : "Desktop only"}
              </button>
            </div>

            {voice.permissionError ? (
              <p className="rounded-lg border border-red-300/20 bg-red-500/10 px-2 py-1.5 text-[10px] font-semibold text-red-100">
                {voice.permissionError}
              </p>
            ) : null}

            <div className={cn("grid gap-2 rounded-lg border p-2", modalInsetClass)}>
              <SliderRow label="Media volume" value={localVolume} onChange={onLocalVolumeChange} onCommit={onCommitVolume} icon={<Music size={11} />} textClass={modalTextClass} mutedClass={modalMutedClass} max={100} />
              <SliderRow label="Mic sensitivity" value={voice.micSensitivity} onChange={voice.setMicSensitivity} icon={<Settings2 size={11} />} textClass={modalTextClass} mutedClass={modalMutedClass} />
              <SliderRow label="Voice volume" value={voice.voiceVolume} onChange={voice.setVoiceVolume} icon={<Volume2 size={11} />} textClass={modalTextClass} mutedClass={modalMutedClass} />
            </div>

            <div className={cn("grid gap-1.5 rounded-lg border p-2", modalInsetClass)}>
              <div className="flex items-center justify-between gap-2">
                <span className={cn("inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wide", modalMutedClass)}>
                  <Gauge size={11} /> Quality
                </span>
                <div className="grid grid-cols-3 rounded-xl bg-black/20 p-0.5 text-[10px] font-black">
                  {(["auto", "hd", "data-saver"] as const).map((item) => (
                    <button
                      key={item}
                      className={cn("rounded-lg px-1.5 py-0.5 capitalize transition", voice.quality === item && "bg-white text-black")}
                      type="button"
                      onClick={() => voice.setQuality(item)}
                    >
                      {item === "data-saver" ? "Saver" : item}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-row gap-1.5 w-full">
                <label className="flex items-center justify-between gap-2 rounded-lg border border-white/10 px-2 py-1.5 text-[10px] font-bold w-1/2">
                  Echo cancellation
                  <input type="checkbox" checked={voice.echoCancellation} onChange={(event) => voice.setEchoCancellation(event.target.checked)} />
                </label>
                <label className="flex items-center justify-between gap-2 rounded-lg border border-white/10 px-2 py-1.5 text-[10px] font-bold w-1/2">
                  Noise suppression
                  <input type="checkbox" checked={voice.noiseSuppression} onChange={(event) => voice.setNoiseSuppression(event.target.checked)} />
                </label>
              </div>
            </div>
          </div>
        </div>
      </DropdownMenu>
    </div>
  );
}
