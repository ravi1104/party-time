"use client";

import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { AnimatedEntryButton, type AnimatedEntryButtonProps } from "@/components/AnimatedEntryButton";

interface RoomActionButtonProps extends Omit<AnimatedEntryButtonProps, "children"> {
  label: ReactNode;
  pending?: boolean;
  pendingLabel?: ReactNode;
}

export function RoomActionButton({
  label,
  pending = false,
  pendingLabel = "Working...",
  disabled,
  ...props
}: RoomActionButtonProps) {
  return (
    <AnimatedEntryButton disabled={disabled || pending} {...props}>
      {pending ? (
        <>
          <Loader2 className="animate-spin" size={16} />
          {pendingLabel}
        </>
      ) : (
        label
      )}
    </AnimatedEntryButton>
  );
}
