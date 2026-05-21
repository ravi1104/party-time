"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

export function NavigationProgress() {
  const pathname = usePathname();
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState(false);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const doneRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevPathname = useRef(pathname);

  function start() {
    if (tickRef.current) clearInterval(tickRef.current);
    if (doneRef.current) clearTimeout(doneRef.current);
    setActive(true);
    let w = 18;
    setWidth(w);
    tickRef.current = setInterval(() => {
      w = Math.min(w + Math.random() * 9, 82);
      setWidth(w);
    }, 350);
  }

  function finish() {
    if (tickRef.current) clearInterval(tickRef.current);
    tickRef.current = null;
    setWidth(100);
    doneRef.current = setTimeout(() => {
      setActive(false);
      setWidth(0);
    }, 320);
  }

  // Start bar on any internal link click
  useEffect(() => {
    function onLinkClick(e: MouseEvent) {
      const anchor = (e.target as Element).closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute("href") ?? "";
      if (
        !href ||
        href.startsWith("http") ||
        href.startsWith("//") ||
        href.startsWith("#") ||
        href.startsWith("mailto:") ||
        href.startsWith("tel:")
      ) return;
      start();
    }
    document.addEventListener("click", onLinkClick);
    return () => document.removeEventListener("click", onLinkClick);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Finish bar when pathname changes (navigation complete)
  useEffect(() => {
    if (pathname !== prevPathname.current) {
      prevPathname.current = pathname;
      finish();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  if (!active) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 z-[9999] h-[3px] bg-teal-400"
      style={{
        width: `${width}%`,
        boxShadow: "0 0 10px rgba(45,212,191,0.7)",
        transition: "width 0.32s ease-out",
      }}
    />
  );
}
