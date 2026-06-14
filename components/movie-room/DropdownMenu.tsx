"use client";

import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "./theme";

interface DropdownMenuProps {
  id?: string;
  open: boolean;
  onClose: () => void;
  position: { top: number; right?: number; left?: number };
  label?: string;
  description?: string;
  labelClass?: string;
  className?: string;
  panelClass?: string;
  showCloseButton?: boolean;
  /** When true, renders no styled wrapper — children must provide their own container styling. */
  unstyled?: boolean;
  children: React.ReactNode;
}

const MARGIN = 8;

function clamp(v: number, min: number, max: number) {
  return Math.min(Math.max(v, min), max);
}

export function DropdownMenu({
  id,
  open,
  onClose,
  position,
  label,
  description,
  labelClass,
  className,
  panelClass,
  showCloseButton,
  unstyled,
  children,
}: DropdownMenuProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  function handleDragStart(event: ReactPointerEvent<HTMLElement>) {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("button, input, select, textarea, a")) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: offset.x,
      originY: offset.y,
    };
  }

  function handleDragMove(event: ReactPointerEvent<HTMLElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const panel = panelRef.current;
    const width = panel?.offsetWidth ?? 280;
    const height = panel?.offsetHeight ?? 300;
    const baseTop = position.top;
    const baseLeft =
      position.right !== undefined
        ? window.innerWidth - position.right - width
        : (position.left ?? 0);
    const newAbsTop = baseTop + drag.originY + (event.clientY - drag.startY);
    const newAbsLeft = baseLeft + drag.originX + (event.clientX - drag.startX);
    setOffset({
      x: clamp(newAbsLeft, MARGIN, window.innerWidth - width - MARGIN) - baseLeft,
      y: clamp(newAbsTop, MARGIN, window.innerHeight - height - MARGIN) - baseTop,
    });
  }

  function handleDragEnd(event: ReactPointerEvent<HTMLElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <>
      <div
        className="fixed inset-0 z-9998 cursor-default"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        id={id}
        ref={panelRef}
        className={cn(
          "fixed z-9999",
          !unstyled && "animate-slide-down overflow-hidden rounded-xl border shadow-2xl backdrop-blur-xl",
          !unstyled && panelClass,
          className
        )}
        style={{ ...position, transform: `translate(${offset.x}px, ${offset.y}px)` }}
      >
        {!unstyled && (label || showCloseButton) ? (
          <div
            className={cn(
              "flex cursor-move touch-none select-none items-center justify-between gap-3 border-b border-white/10 px-3 py-2",
              labelClass
            )}
            onPointerDown={handleDragStart}
            onPointerMove={handleDragMove}
            onPointerUp={handleDragEnd}
            onPointerCancel={handleDragEnd}
          >
            <span className="min-w-0">
              {label ? (
                <span className="block truncate text-[10px] font-semibold uppercase tracking-wider">
                  {label}
                </span>
              ) : null}
              {description ? (
                <span className="mt-0.5 block truncate text-[11px] font-semibold opacity-70">
                  {description}
                </span>
              ) : null}
            </span>
            {showCloseButton ? (
              <button
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/10 transition hover:bg-white/15"
                type="button"
                onClick={onClose}
                onPointerDown={(event) => event.stopPropagation()}
                title="Close"
              >
                <X size={14} />
              </button>
            ) : null}
          </div>
        ) : null}
        {children}
      </div>
    </>,
    document.body
  );
}
