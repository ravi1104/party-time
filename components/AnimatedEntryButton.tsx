"use client";

import type { ButtonHTMLAttributes, MouseEventHandler, ReactNode } from "react";

export interface AnimatedEntryButtonProps {
  children: ReactNode;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  full?: boolean;
  className?: string;
  asSpan?: boolean;
  title?: string;
  "aria-label"?: string;
}

function Arrow({ pos }: { pos: "left" | "right" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className={pos === "right" ? "aeb-arr aeb-arr-1" : "aeb-arr aeb-arr-2"}
      viewBox="0 0 24 24"
    >
      <path d="M16.1716 10.9999L10.8076 5.63589L12.2218 4.22168L20 11.9999L12.2218 19.778L10.8076 18.3638L16.1716 12.9999H4V10.9999H16.1716Z" />
    </svg>
  );
}

export function AnimatedEntryButton({
  children,
  type = "button",
  disabled,
  onClick,
  full,
  className,
  asSpan,
  ...buttonProps
}: AnimatedEntryButtonProps & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children" | "type" | "disabled" | "onClick">) {
  const cls = ["aeb", full ? "aeb-full" : "", className ?? ""].filter(Boolean).join(" ");

  const inner = (
    <>
      <Arrow pos="left" />
      <span className="aeb-text">{children}</span>
      <span className="aeb-circle" />
      <Arrow pos="right" />
    </>
  );

  if (asSpan) {
    return <span className={cls}>{inner}</span>;
  }

  return (
    <button className={cls} type={type} disabled={disabled} onClick={onClick} {...buttonProps}>
      {inner}
    </button>
  );
}
