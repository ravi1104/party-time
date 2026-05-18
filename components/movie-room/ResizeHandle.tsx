"use client";

import { useCallback } from "react";
import { cn } from "./theme";

interface ResizeHandleProps {
  onDrag: (delta: number) => void;
  className?: string;
}

export function ResizeHandle({ onDrag, className }: ResizeHandleProps) {
  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      let lastX = e.clientX;

      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
      document.querySelectorAll("iframe").forEach((f) => {
        f.style.pointerEvents = "none";
      });

      const onMove = (ev: MouseEvent) => {
        const delta = ev.clientX - lastX;
        lastX = ev.clientX;
        onDrag(delta);
      };

      const onUp = () => {
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        document.querySelectorAll("iframe").forEach((f) => {
          f.style.pointerEvents = "";
        });
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      };

      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    },
    [onDrag]
  );

  return (
    <div
      className={cn(
        "group flex w-5 shrink-0 cursor-col-resize select-none items-center justify-center",
        className
      )}
      onMouseDown={handleMouseDown}
      role="separator"
      aria-orientation="vertical"
    >
      <div className="flex h-16 w-1 flex-col items-center justify-center gap-[3px] rounded-full bg-white/15 transition-colors group-hover:bg-white/50 group-active:bg-white/75">
        <div className="h-1 w-1 rounded-full bg-current opacity-50 group-hover:opacity-100" />
        <div className="h-1 w-1 rounded-full bg-current opacity-50 group-hover:opacity-100" />
        <div className="h-1 w-1 rounded-full bg-current opacity-50 group-hover:opacity-100" />
      </div>
    </div>
  );
}
