"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronRight, ChevronLeft, ChevronDown, ChevronUp } from "lucide-react";
import type { RoomVoiceChat } from "@/hooks/useRoomVoiceChat";

const MARGIN = 12;
const DEFAULT_W = 280;
const DEFAULT_H = 200;
const MIN_W = 120;
const MIN_H = 90;
// Minimum px of panel that must remain visible before the tab appears
const PEEK = 32;
const FLOATING_VIDEO_Z = 100000;

function clamp(v: number, lo: number, hi: number) {
  return Math.min(Math.max(v, lo), hi);
}

/** Returns which screen edge the panel is hiding behind, or null if fully on-screen */
function getHiddenEdge(
  left: number, top: number, w: number, h: number
): "left" | "right" | "top" | "bottom" | null {
  if (left + w < PEEK) return "left";
  if (left > window.innerWidth - PEEK) return "right";
  if (top + h < PEEK) return "top";
  if (top > window.innerHeight - PEEK) return "bottom";
  return null;
}

function VideoEl({ stream, mirror }: { stream: MediaStream; mirror?: boolean }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.srcObject = stream;
    void el.play().catch(() => undefined);
    return () => { el.srcObject = null; };
  }, [stream]);
  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted
      className="h-full w-full object-cover"
      style={mirror ? { transform: "scaleX(-1)" } : undefined}
    />
  );
}

interface FloatingVideoPanelProps {
  voice: Pick<RoomVoiceChat, "remoteMedia" | "localPreviewStream" | "cameraEnabled" | "callActive">;
}

export function FloatingVideoPanel({ voice }: FloatingVideoPanelProps) {
  const [pos, setPos] = useState<{ left: number; top: number } | null>(() =>
    typeof window === "undefined"
      ? null
      : { left: MARGIN, top: window.innerHeight - DEFAULT_H - MARGIN }
  );
  const [size, setSize] = useState({ width: DEFAULT_W, height: DEFAULT_H });
  const [snapping, setSnapping] = useState(false);

  const panelRef = useRef<HTMLDivElement | null>(null);
  const resizeDragRef = useRef<{
    edge: string; startX: number; startY: number;
    startW: number; startH: number; startLeft: number; startTop: number;
  } | null>(null);
  const moveDragRef = useRef<{
    startX: number; startY: number; origLeft: number; origTop: number;
  } | null>(null);
  // Track drag origin for the pull tab so we can distinguish tap vs drag
  const tabDragOrigRef = useRef<{ left: number; top: number } | null>(null);

  const remoteWithVideo = voice.remoteMedia.find((m) => m.hasVideo && m.stream) ?? null;
  const showSelf = !remoteWithVideo && voice.cameraEnabled && !!voice.localPreviewStream;
  const hasVideo = !!remoteWithVideo || showSelf;

  useEffect(() => {
    function onMove(e: PointerEvent) {
      const r = resizeDragRef.current;
      if (r) {
        const dx = e.clientX - r.startX;
        const dy = e.clientY - r.startY;
        const maxW = window.innerWidth - MARGIN * 2;
        const maxH = window.innerHeight - MARGIN * 2;
        let w = r.startW, h = r.startH, left = r.startLeft, top = r.startTop;
        if (r.edge.includes("e")) w = clamp(r.startW + dx, MIN_W, maxW);
        if (r.edge.includes("s")) h = clamp(r.startH + dy, MIN_H, maxH);
        if (r.edge.includes("w")) { const nw = clamp(r.startW - dx, MIN_W, maxW); left = r.startLeft + r.startW - nw; w = nw; }
        if (r.edge.includes("n")) { const nh = clamp(r.startH - dy, MIN_H, maxH); top = r.startTop + r.startH - nh; h = nh; }
        setSize({ width: w, height: h });
        setPos({ left, top });
        return;
      }
      const m = moveDragRef.current;
      if (m) {
        // Free drag — no clamping, panel can slide behind any edge
        setPos({
          left: m.origLeft + (e.clientX - m.startX),
          top:  m.origTop  + (e.clientY - m.startY),
        });
      }
    }
    function onUp() { resizeDragRef.current = null; moveDragRef.current = null; }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [size]);

  function startMove(e: React.PointerEvent) {
    e.preventDefault();
    if (!pos) return;
    setSnapping(false);
    e.currentTarget.setPointerCapture(e.pointerId);
    moveDragRef.current = { startX: e.clientX, startY: e.clientY, origLeft: pos.left, origTop: pos.top };
  }

  function startResize(e: React.PointerEvent, edge: string) {
    e.preventDefault();
    e.stopPropagation();
    if (!pos) return;
    setSnapping(false);
    e.currentTarget.setPointerCapture(e.pointerId);
    resizeDragRef.current = {
      edge,
      startX: e.clientX, startY: e.clientY,
      startW: panelRef.current?.offsetWidth ?? size.width,
      startH: panelRef.current?.offsetHeight ?? size.height,
      startLeft: pos.left, startTop: pos.top,
    };
  }

  function snapBack() {
    if (!pos) return;
    const w = panelRef.current?.offsetWidth ?? size.width;
    const h = panelRef.current?.offsetHeight ?? size.height;
    const edge = getHiddenEdge(pos.left, pos.top, w, h);
    if (!edge) return;
    setSnapping(true);
    if (edge === "left")   setPos({ left: MARGIN, top: clamp(pos.top, MARGIN, window.innerHeight - h - MARGIN) });
    if (edge === "right")  setPos({ left: window.innerWidth - w - MARGIN, top: clamp(pos.top, MARGIN, window.innerHeight - h - MARGIN) });
    if (edge === "top")    setPos({ left: clamp(pos.left, MARGIN, window.innerWidth - w - MARGIN), top: MARGIN });
    if (edge === "bottom") setPos({ left: clamp(pos.left, MARGIN, window.innerWidth - w - MARGIN), top: window.innerHeight - h - MARGIN });
    setTimeout(() => setSnapping(false), 350);
  }

  // Pull tab: pointer down starts a drag (same as panel move), click (no drag) snaps back
  function onTabPointerDown(e: React.PointerEvent) {
    e.preventDefault();
    if (!pos) return;
    setSnapping(false);
    tabDragOrigRef.current = { left: pos.left, top: pos.top };
    moveDragRef.current = { startX: e.clientX, startY: e.clientY, origLeft: pos.left, origTop: pos.top };
  }

  function onTabClick() {
    if (!pos || !tabDragOrigRef.current) return;
    const dx = pos.left - tabDragOrigRef.current.left;
    const dy = pos.top - tabDragOrigRef.current.top;
    // If the pointer barely moved, treat as a tap → snap back
    if (Math.sqrt(dx * dx + dy * dy) < 8) snapBack();
    tabDragOrigRef.current = null;
  }

  if (!hasVideo || !pos || typeof document === "undefined") return null;

  const w = size.width;
  const h = size.height;
  const hiddenEdge = getHiddenEdge(pos.left, pos.top, w, h);

  const TAB_LONG = 52;
  const TAB_SHORT = 24;
  let tabStyle: React.CSSProperties = {};
  let TabIcon = ChevronRight;

  if (hiddenEdge === "left") {
    const cy = clamp(pos.top + h / 2 - TAB_LONG / 2, MARGIN, window.innerHeight - TAB_LONG - MARGIN);
    tabStyle = { left: 0, top: cy, width: TAB_SHORT, height: TAB_LONG, borderRadius: "0 8px 8px 0" };
    TabIcon = ChevronRight;
  } else if (hiddenEdge === "right") {
    const cy = clamp(pos.top + h / 2 - TAB_LONG / 2, MARGIN, window.innerHeight - TAB_LONG - MARGIN);
    tabStyle = { right: 0, top: cy, width: TAB_SHORT, height: TAB_LONG, borderRadius: "8px 0 0 8px" };
    TabIcon = ChevronLeft;
  } else if (hiddenEdge === "top") {
    const cx = clamp(pos.left + w / 2 - TAB_LONG / 2, MARGIN, window.innerWidth - TAB_LONG - MARGIN);
    tabStyle = { top: 0, left: cx, width: TAB_LONG, height: TAB_SHORT, borderRadius: "0 0 8px 8px" };
    TabIcon = ChevronDown;
  } else if (hiddenEdge === "bottom") {
    const cx = clamp(pos.left + w / 2 - TAB_LONG / 2, MARGIN, window.innerWidth - TAB_LONG - MARGIN);
    tabStyle = { bottom: 0, left: cx, width: TAB_LONG, height: TAB_SHORT, borderRadius: "8px 8px 0 0" };
    TabIcon = ChevronUp;
  }

  return createPortal(
    <>
      {/* Pull tab — grab or tap to bring panel back */}
      {hiddenEdge && (
        <button
          type="button"
          className="fixed flex items-center justify-center bg-black/75 text-white backdrop-blur-sm cursor-grab active:cursor-grabbing active:bg-black/95 transition-colors"
          style={{ ...tabStyle, zIndex: FLOATING_VIDEO_Z + 1, touchAction: "none" }}
          onPointerDown={onTabPointerDown}
          onClick={onTabClick}
          title="Drag or tap to pull video back"
        >
          <TabIcon size={14} strokeWidth={3} />
        </button>
      )}

      {/* Video panel — free drag, slides behind edges */}
      <div
        className="fixed select-none"
        style={{
          left: pos.left,
          top: pos.top,
          zIndex: FLOATING_VIDEO_Z,
          transition: snapping ? "left 300ms cubic-bezier(0.34,1.56,0.64,1), top 300ms cubic-bezier(0.34,1.56,0.64,1)" : undefined,
        }}
      >
        {/* Resize handles — desktop only (too small for touch) */}
        <div className="relative" style={{ width: size.width, height: size.height }}>
          {([
            { edge: "n",  cls: "hidden lg:block absolute -top-1 left-3 right-3 h-2 cursor-n-resize" },
            { edge: "s",  cls: "hidden lg:block absolute -bottom-1 left-3 right-3 h-2 cursor-s-resize" },
            { edge: "w",  cls: "hidden lg:block absolute -left-1 top-3 bottom-3 w-2 cursor-w-resize" },
            { edge: "e",  cls: "hidden lg:block absolute -right-1 top-3 bottom-3 w-2 cursor-e-resize" },
            { edge: "nw", cls: "hidden lg:block absolute -top-1 -left-1 h-4 w-4 cursor-nw-resize" },
            { edge: "ne", cls: "hidden lg:block absolute -top-1 -right-1 h-4 w-4 cursor-ne-resize" },
            { edge: "sw", cls: "hidden lg:block absolute -bottom-1 -left-1 h-4 w-4 cursor-sw-resize" },
            { edge: "se", cls: "hidden lg:block absolute -bottom-1 -right-1 h-4 w-4 cursor-se-resize" },
          ] as const).map(({ edge, cls }) => (
            <div key={edge} className={cls} onPointerDown={(e) => startResize(e, edge)} />
          ))}

        </div>

        {/* Video — drag anywhere to move (including off screen) */}
        <div
          ref={panelRef}
          className="absolute top-0 left-0 cursor-grab overflow-hidden rounded-xl shadow-2xl active:cursor-grabbing"
          style={{ width: size.width, height: size.height, zIndex: 1, touchAction: "none", transform: "translateZ(0)" }}
          onPointerDown={startMove}
        >
          {remoteWithVideo ? (
            <VideoEl stream={remoteWithVideo.stream} />
          ) : showSelf && voice.localPreviewStream ? (
            <VideoEl stream={voice.localPreviewStream} mirror />
          ) : null}
        </div>

        {/* Mobile resize grip — after the video div so it sits on top of it */}
        <div
          className="lg:hidden absolute flex items-end justify-end cursor-se-resize"
          style={{ bottom: -8, right: -8, width: 40, height: 40, touchAction: "none" }}
          onPointerDown={(e) => startResize(e, "se")}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" className="opacity-60">
            <circle cx="15" cy="15" r="1.5" fill="white" />
            <circle cx="10" cy="15" r="1.5" fill="white" />
            <circle cx="15" cy="10" r="1.5" fill="white" />
            <circle cx="5"  cy="15" r="1.5" fill="white" />
            <circle cx="10" cy="10" r="1.5" fill="white" />
            <circle cx="15" cy="5"  r="1.5" fill="white" />
          </svg>
        </div>
      </div>
    </>,
    document.body
  );
}
