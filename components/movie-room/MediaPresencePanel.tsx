"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Camera, CameraOff, Gauge, Mic, MicOff, MonitorUp, MoreHorizontal, Music, Phone, PhoneIncoming, PhoneOff, Radio, Settings2, Volume2, VolumeX, X } from "lucide-react";
import type { RoomVoiceChat } from "@/hooks/useRoomVoiceChat";
import type { PresenceUser } from "./types";
import { cn, type MovieRoomTheme } from "./theme";
import { FloatingVideoPanel } from "./FloatingVideoPanel";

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

const QUALITY_LABELS: Record<string, string> = {
  balanced: "Auto",
  hd: "Hight",
  saver: "Medium",
  "super-saver": "Low",
};

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function getPanelWidth() {
  if (typeof window === "undefined") return 210;
  return Math.min(window.innerWidth * 0.92, 210);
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
    <label className="grid gap-1">
      <span className={cn("flex items-center justify-between gap-1.5 text-[9px] font-bold", textClass)}>
        <span className="inline-flex items-center gap-1">{icon}{label}</span>
        <span className={cn("font-mono", mutedClass)}>{value}%</span>
      </span>
      <input
        className="h-1 accent-white"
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
  const moveDragRef = useRef<{
    startX: number; startY: number; origLeft: number; origTop: number;
  } | null>(null);

  const usersById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const remoteByUser = useMemo(() => new Map(voice.remoteMedia.map((m) => [m.userId, m])), [voice.remoteMedia]);
  const self = currentUserId ? usersById.get(currentUserId) : null;
  const isLightTheme = theme.page.includes("text-slate-950");
  const modalTextClass = isLightTheme ? "text-slate-950" : "text-white";
  const modalMutedClass = isLightTheme ? theme.textMuted : "text-white/70";
  const modalInsetClass = isLightTheme ? "border-slate-900/10 bg-slate-900/5" : "border-white/10 bg-black/15";

  const tileUsers = users.filter((u) => u.id !== currentUserId);
  const hasOthers = tileUsers.length > 0;
  const effectiveVoiceVolume = voice.speakerMuted ? 0 : voice.voiceVolume;

  const callStatusLabel =
    voice.incomingCall
      ? `${voice.incomingCall.callerName} is calling`
      : voice.calling
      ? "Ringing..."
      : voice.callActive && voice.joining
      ? "Connecting..."
      : voice.callActive
      ? "In call"
      : hasOthers
      ? "Ready to call"
      : "No one else here";

  useEffect(() => {
    function onMove(e: PointerEvent) {
      const m = moveDragRef.current;
      if (!m) return;
      const w = panelRef.current?.offsetWidth ?? 210;
      const h = panelRef.current?.offsetHeight ?? 420;
      setMenuPos({
        left: clamp(m.origLeft + (e.clientX - m.startX), PANEL_MARGIN, window.innerWidth - w - PANEL_MARGIN),
        top:  clamp(m.origTop  + (e.clientY - m.startY), PANEL_MARGIN, window.innerHeight - h - PANEL_MARGIN),
      });
    }
    function onUp() { moveDragRef.current = null; }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => { window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp); };
  }, []);

  function startMove(e: React.PointerEvent) {
    if ((e.target as HTMLElement).closest("button, input, select")) return;
    e.preventDefault();
    moveDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origLeft: menuPos.left,
      origTop: menuPos.top,
    };
  }

  function openModal() {
    const panelWidth = getPanelWidth();
    const estimatedHeight = 365;
    const buttonRect = mediaButtonRef.current?.getBoundingClientRect();
    const fallbackLeft = Math.max(PANEL_MARGIN, (window.innerWidth - panelWidth) / 2);
    const fallbackTop = Math.max(PANEL_MARGIN, (window.innerHeight - estimatedHeight) / 2);

    if (!buttonRect) {
      setMenuPos({ top: fallbackTop, left: fallbackLeft });
    } else {
      const belowTop = buttonRect.bottom + PANEL_MARGIN;
      const aboveTop = buttonRect.top - estimatedHeight - PANEL_MARGIN;
      const top = belowTop + estimatedHeight <= window.innerHeight - PANEL_MARGIN ? belowTop : aboveTop;
      const left = clamp(buttonRect.right - panelWidth, PANEL_MARGIN, window.innerWidth - panelWidth - PANEL_MARGIN);
      setMenuPos({ top, left });
    }
    setOpen(true);
  }

  const dotColors = ["#6ee7b7", "#93c5fd", "#d8b4fe", "#fda4af"];
  const hasAlert = !!voice.incomingCall;

  return (
    <div id="online-media-panel" className="relative flex items-center gap-2 px-3 py-1">
      <FloatingVideoPanel voice={voice} />
      {voice.remoteMedia.map((media) => (
        <RemoteAudio key={media.userId} stream={media.stream} volume={effectiveVoiceVolume} />
      ))}

      {/* Incoming call full-screen overlay */}
      {hasAlert && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-99998 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <div className="relative flex flex-col items-center gap-5 rounded-2xl border border-white/10 bg-slate-900/95 px-10 py-8 shadow-2xl">
            {/* Animated ring indicator */}
            <div className="relative flex h-20 w-20 items-center justify-center">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-20" />
              <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/20">
                <PhoneIncoming size={28} className="text-emerald-400" />
              </span>
            </div>
            <div className="text-center">
              <p className="text-[10px] font-bold uppercase tracking-widest text-white/50">Incoming Call</p>
              <p className="mt-1 text-2xl font-black text-white">{voice.incomingCall?.callerName}</p>
            </div>
            <div className="flex gap-6">
              <button
                type="button"
                className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-500/40 transition hover:bg-emerald-400 active:scale-95"
                onClick={voice.acceptCall}
                title="Accept call"
              >
                <Phone size={22} />
              </button>
              <button
                type="button"
                className="flex h-14 w-14 items-center justify-center rounded-full bg-red-500 text-white shadow-lg shadow-red-500/40 transition hover:bg-red-400 active:scale-95"
                onClick={voice.declineCall}
                title="Decline call"
              >
                <PhoneOff size={22} />
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Left: settings button + quick hang-up */}
      <div className="flex shrink-0 items-center gap-1">
        <button
          ref={mediaButtonRef}
          className="relative inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/8 bg-white/4 text-white/50 transition hover:bg-white/10 hover:text-white active:scale-95"
          type="button"
          onClick={() => { if (open) { setOpen(false); } else { openModal(); } }}
          title="Call settings"
          aria-expanded={open}
        >
          <MoreHorizontal size={15} />
          {/* Red blinking badge when incoming call */}
          {hasAlert && (
            <span className="absolute -right-0.5 -top-0.5 flex h-3 w-3">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-red-500" />
            </span>
          )}
        </button>

        {(voice.callActive || voice.calling) && (
          <button
            className={cn(
              "inline-flex h-8 w-8 items-center justify-center rounded-xl text-white shadow-lg transition hover:opacity-90 active:scale-95",
              voice.callActive ? "bg-red-500" : "bg-amber-500"
            )}
            type="button"
            onClick={voice.callActive ? voice.endCall : voice.declineCall}
            title={voice.callActive ? "End call" : "Cancel call"}
          >
            <PhoneOff size={14} />
          </button>
        )}
      </div>

      {/* Avatar-only status row */}
      <div id="online-status-card" className="flex flex-1 items-center overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-2.5 py-1.5 backdrop-blur-sm">
        {self && (
          <div className="relative shrink-0">
            {self.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={self.avatarUrl} alt="You" className="h-7 w-7 rounded-full border-2 border-white/40 object-cover" />
            ) : (
              <div className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white/20 bg-white/20 text-[9px] font-black text-white">
                {self.name?.charAt(0).toUpperCase()}
              </div>
            )}
            <span className={cn(
              "absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-black/30",
              voice.micEnabled ? "bg-emerald-400" : "bg-white/20"
            )} />
          </div>
        )}

        {tileUsers.map((user, index) => {
          const remote = remoteByUser.get(user.id);
          const dot = dotColors[index % dotColors.length];
          return (
            <div key={user.id} className="relative shrink-0">
              {user.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={user.avatarUrl} alt={user.name} className="h-7 w-7 rounded-full border-2 object-cover" style={{ borderColor: dot }} />
              ) : (
                <div className="flex h-7 w-7 items-center justify-center rounded-full border-2 text-[9px] font-black text-white" style={{ backgroundColor: dot, borderColor: dot }}>
                  {user.name?.charAt(0).toUpperCase()}
                </div>
              )}
              <span className={cn(
                "absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-black/30",
                remote?.hasAudio ? "bg-emerald-400" : "bg-white/20"
              )} />
            </div>
          );
        })}
        </div>
      </div>

      <div className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide", theme.chip)}>
        <Radio size={9} />
        {users.length}
      </div>

      {/* Draggable call settings modal */}
      {open && typeof document !== "undefined" && createPortal(
        <>
          <div
            className="fixed z-9999"
            style={{ top: menuPos.top, left: menuPos.left }}
          >
            <div
              ref={panelRef}
              className={cn(
                "flex flex-col overflow-hidden rounded-xl border shadow-2xl backdrop-blur-xl w-[min(92vw,210px)]",
                theme.modalTranslucent,
              )}
            >
              {/* Draggable header */}
              <div
                className="flex shrink-0 cursor-move touch-none select-none items-center justify-between border-b border-white/10 px-3 py-2"
                onPointerDown={startMove}
              >
                <span className="text-[9px] font-black uppercase tracking-[0.15em] text-white/60">Video / Audio Call</span>
                <button
                  className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition hover:bg-white/25 active:scale-95"
                  type="button"
                  onClick={() => setOpen(false)}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <X size={9} />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">

              {/* Phone call section */}
              <div className="flex flex-col items-center gap-2 border-b border-white/10 px-3 py-3.5">
                <p className={cn(
                  "text-[9px] font-black uppercase tracking-[0.2em]",
                  voice.incomingCall ? "animate-pulse text-amber-400" :
                  voice.calling ? "animate-pulse text-amber-400" :
                  voice.callActive && voice.joining ? "animate-pulse text-emerald-400" :
                  voice.callActive ? "text-emerald-400" :
                  hasOthers ? "text-white/50" : "text-white/30"
                )}>
                  {callStatusLabel}
                </p>

                {(voice.calling || (voice.callActive && voice.joining)) && (
                  <div className="flex items-center gap-1">
                    {[0, 150, 300].map((delay) => (
                      <div
                        key={delay}
                        className={cn("h-1 w-1 animate-bounce rounded-full", voice.calling ? "bg-amber-400" : "bg-emerald-400")}
                        style={{ animationDelay: `${delay}ms` }}
                      />
                    ))}
                  </div>
                )}

                {voice.callActive ? (
                  <button
                    className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-red-500 text-white shadow-lg shadow-red-500/30 transition hover:bg-red-600 active:scale-95"
                    type="button"
                    onClick={voice.endCall}
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <PhoneOff size={18} />
                  </button>
                ) : voice.calling ? (
                  <button
                    className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-amber-500 text-white shadow-lg shadow-amber-500/30 transition hover:bg-amber-600 active:scale-95"
                    type="button"
                    onClick={voice.declineCall}
                    onPointerDown={(e) => e.stopPropagation()}
                    title="Cancel call"
                  >
                    <PhoneOff size={18} />
                  </button>
                ) : (
                  <button
                    className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-500/30 transition hover:bg-emerald-600 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
                    type="button"
                    onClick={voice.sendCallInvite}
                    onPointerDown={(e) => e.stopPropagation()}
                    disabled={!hasOthers}
                    title={hasOthers ? "Start call" : "No one else in the room"}
                  >
                    <Phone size={18} />
                  </button>
                )}

                {!hasOthers && !voice.callActive && !voice.calling && (
                  <p className="text-center text-[10px] font-semibold text-white/30">
                    Invite someone to the room first
                  </p>
                )}
              </div>

              <div className="grid gap-1.5 p-2">
                {/* 2×2 media toggles */}
                <div className="grid grid-cols-4 gap-1">
                  <button
                    className={cn("inline-flex h-7 w-full items-center justify-center rounded-md border transition active:scale-95", voice.micEnabled ? "border-emerald-300/40 bg-emerald-400/20 text-emerald-50" : "border-white/8 bg-white/4 text-white/50 hover:bg-white/10 hover:text-white")}
                    type="button"
                    onClick={voice.toggleMic}
                    onPointerDown={(e) => e.stopPropagation()}
                    title={voice.micEnabled ? "Mute mic" : "Unmute mic"}
                  >
                    {voice.micEnabled ? <Mic size={14} /> : <MicOff size={14} />}
                  </button>
                  <button
                    className={cn("inline-flex h-7 w-full items-center justify-center rounded-md border transition active:scale-95", voice.cameraEnabled ? "border-sky-300/40 bg-sky-400/20 text-sky-50" : "border-white/8 bg-white/4 text-white/50 hover:bg-white/10 hover:text-white")}
                    type="button"
                    onClick={voice.toggleCamera}
                    onPointerDown={(e) => e.stopPropagation()}
                    title={voice.cameraEnabled ? "Turn off camera" : "Turn on camera"}
                  >
                    {voice.cameraEnabled ? <Camera size={14} /> : <CameraOff size={14} />}
                  </button>
                  <button
                    className={cn("inline-flex h-7 w-full items-center justify-center rounded-md border transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40", voice.screenEnabled ? "border-violet-300/40 bg-violet-400/20 text-violet-50" : "border-white/8 bg-white/4 text-white/50 hover:bg-white/10 hover:text-white")}
                    type="button"
                    onClick={voice.toggleScreen}
                    onPointerDown={(e) => e.stopPropagation()}
                    disabled={!voice.canShareScreen}
                    title={voice.canShareScreen ? "Share screen" : "Screen share not available on this device"}
                  >
                    <MonitorUp size={14} />
                  </button>
                  <button
                    className={cn("inline-flex h-7 w-full items-center justify-center rounded-md border transition active:scale-95", voice.speakerMuted ? "border-red-300/40 bg-red-400/20 text-red-50" : "border-white/8 bg-white/4 text-white/50 hover:bg-white/10 hover:text-white")}
                    type="button"
                    onClick={() => voice.setSpeakerMuted(!voice.speakerMuted)}
                    onPointerDown={(e) => e.stopPropagation()}
                    title={voice.speakerMuted ? "Unmute speaker" : "Mute speaker"}
                  >
                    {voice.speakerMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                  </button>
                </div>

                {voice.permissionError ? (
                  <p className="rounded-lg border border-red-300/20 bg-red-500/10 px-1.5 py-1 text-[9px] font-semibold text-red-100">
                    {voice.permissionError}
                  </p>
                ) : null}

                <div className={cn("grid gap-1.5 rounded-lg border p-1.5", modalInsetClass)}>
                  <SliderRow label="Media vol" value={localVolume} onChange={onLocalVolumeChange} onCommit={onCommitVolume} icon={<Music size={9} />} textClass={modalTextClass} mutedClass={modalMutedClass} max={100} />
                  <SliderRow label="Mic sens" value={voice.micSensitivity} onChange={voice.setMicSensitivity} icon={<Settings2 size={9} />} textClass={modalTextClass} mutedClass={modalMutedClass} />
                  <SliderRow label="Voice vol" value={voice.voiceVolume} onChange={voice.setVoiceVolume} icon={<Volume2 size={9} />} textClass={modalTextClass} mutedClass={modalMutedClass} max={100} />
                </div>

                <div className={cn("grid gap-1 rounded-lg border p-1.5", modalInsetClass)}>
                  <span className={cn("inline-flex items-center gap-1 text-[8px] uppercase tracking-wide", modalMutedClass)}>
                    <Gauge size={8} /> Quality
                  </span>
                  <div className="grid grid-cols-4 rounded-xl bg-black/20 p-0.5 text-[8px]">
                    {(["balanced", "hd", "saver", "super-saver"] as const).map((item) => (
                      <button
                        key={item}
                        className={cn("rounded-lg px-1 py-0.5 transition", voice.quality === item && "bg-white text-black")}
                        type="button"
                        onClick={() => voice.setQuality(item)}
                        onPointerDown={(e) => e.stopPropagation()}
                      >
                        {QUALITY_LABELS[item]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              </div>{/* end scrollable body */}
            </div>{/* end panel */}
          </div>{/* end fixed anchor */}
        </>,
        document.body
      )}
    </div>
  );
}
