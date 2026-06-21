"use client";

import { ErrorBoundary } from "@/components/ErrorBoundary";

export default function RoomsErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorBoundary
      error={error}
      reset={reset}
      title="Room Error"
      description="Failed to load your rooms. Please try again or contact support."
      showDetails={process.env.NODE_ENV === "development"}
    />
  );
}
