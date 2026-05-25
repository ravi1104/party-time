"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-950 px-4 text-center text-white">
      <p className="text-5xl">⚠️</p>
      <h1 className="text-2xl font-bold">Something went wrong</h1>
      <p className="max-w-sm text-sm text-white/60">
        An unexpected error occurred. Try refreshing the page — if the issue
        persists, sign out and sign back in.
      </p>
      <button
        className="mt-2 rounded-lg bg-teal-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-teal-400"
        onClick={reset}
        type="button"
      >
        Try again
      </button>
    </div>
  );
}
