"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log error to monitoring service in production
    if (process.env.NODE_ENV === "production") {
      console.error(
        JSON.stringify({
          level: "error",
          message: error.message,
          digest: error.digest,
          timestamp: new Date().toISOString(),
        })
      );
    } else {
      console.error(error);
    }
  }, [error]);

  return (
    <html lang="en">
      <body className="bg-slate-950 text-white">
        <div className="flex min-h-screen flex-col items-center justify-center gap-6 px-4 py-8 text-center">
          <div className="space-y-3 max-w-md">
            <p className="text-6xl">⚠️</p>
            <h1 className="text-3xl font-bold">Something went wrong</h1>
            <p className="text-sm text-white/70">
              An unexpected error occurred. We&apos;ve logged this incident. Please try refreshing the page — if the issue persists, sign out and sign back in.
            </p>
            {process.env.NODE_ENV === "development" && error.message && (
              <details className="mt-4 text-left">
                <summary className="cursor-pointer text-xs text-white/50 hover:text-white/70">
                  Error details (dev only)
                </summary>
                <pre className="mt-2 overflow-auto rounded-lg bg-slate-900 p-2 text-xs text-white/60 max-h-64">
                  {error.message}
                </pre>
              </details>
            )}
          </div>

          <div className="flex gap-3 flex-wrap justify-center">
            <button
              onClick={reset}
              className="rounded-lg bg-teal-500 px-6 py-2.5 text-sm font-bold text-slate-950 hover:bg-teal-400 transition-colors"
            >
              Try again
            </button>
            <Link
              href="/"
              className="rounded-lg border border-white/20 px-6 py-2.5 text-sm font-bold hover:bg-white/5 transition-colors"
            >
              Go home
            </Link>
          </div>
        </div>
      </body>
    </html>
  );
}
