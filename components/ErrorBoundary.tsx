"use client";

import { useEffect } from "react";
import Link from "next/link";

interface ErrorBoundaryProps {
  error: Error & { digest?: string };
  reset: () => void;
  title?: string;
  description?: string;
  showDetails?: boolean;
}

export function ErrorBoundary({
  error,
  reset,
  title = "Something went wrong",
  description = "An unexpected error occurred. Please try again.",
  showDetails = false,
}: ErrorBoundaryProps) {
  useEffect(() => {
    // Log error to monitoring service in production
    if (process.env.NODE_ENV === "production") {
      console.error(
        JSON.stringify({
          level: "error",
          message: error.message,
          digest: error.digest,
          stack: error.stack,
          timestamp: new Date().toISOString(),
        })
      );
    } else {
      console.error(error);
    }
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-slate-950 px-4 py-8 text-center text-white">
      <div className="space-y-2">
        <p className="text-5xl">⚠️</p>
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="max-w-md text-sm text-white/70">{description}</p>
      </div>

      {showDetails && error.message && (
        <details className="max-w-md text-left">
          <summary className="cursor-pointer text-xs text-white/50 hover:text-white/70">
            Error details
          </summary>
          <pre className="mt-2 overflow-auto rounded-lg bg-slate-900 p-2 text-xs text-white/60">
            {error.message}
          </pre>
        </details>
      )}

      <div className="flex gap-3">
        <button
          onClick={reset}
          className="rounded-lg bg-teal-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-teal-400 transition-colors"
        >
          Try again
        </button>
        <Link
          href="/rooms"
          className="rounded-lg border border-white/20 px-5 py-2.5 text-sm font-bold hover:bg-white/5 transition-colors"
        >
          Go to rooms
        </Link>
      </div>
    </div>
  );
}

export function ErrorFallback() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-950 px-4 text-center text-white">
      <p className="text-5xl">⚠️</p>
      <h1 className="text-2xl font-bold">Unable to load content</h1>
      <p className="max-w-sm text-sm text-white/60">
        Please refresh the page or contact support if the issue persists.
      </p>
      <button
        onClick={() => window.location.reload()}
        className="mt-4 rounded-lg bg-teal-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-teal-400 transition-colors"
      >
        Refresh page
      </button>
    </div>
  );
}
