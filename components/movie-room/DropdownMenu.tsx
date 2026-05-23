"use client";

import { createPortal } from "react-dom";
import { cn } from "./theme";

interface DropdownMenuProps {
  open: boolean;
  onClose: () => void;
  position: { top: number; right?: number; left?: number };
  label?: string;
  labelClass?: string;
  className?: string;
  panelClass?: string;
  /** When true, renders no styled wrapper — children must provide their own container styling. */
  unstyled?: boolean;
  children: React.ReactNode;
}

export function DropdownMenu({
  open,
  onClose,
  position,
  label,
  labelClass,
  className,
  panelClass,
  unstyled,
  children,
}: DropdownMenuProps) {
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <>
      <div
        className="fixed inset-0 z-9998 cursor-default"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={cn(
          "absolute z-9999",
          !unstyled && "animate-slide-down overflow-hidden rounded-xl border shadow-2xl backdrop-blur-xl",
          !unstyled && panelClass,
          className
        )}
        style={position}
      >
        {!unstyled && label ? (
          <p
            className={cn(
              "border-b border-white/10 px-3 py-2 text-[10px] font-semibold uppercase tracking-wider",
              labelClass
            )}
          >
            {label}
          </p>
        ) : null}
        {children}
      </div>
    </>,
    document.body
  );
}
