"use client";

import { ErrorBoundary } from "@/components/ErrorBoundary";

export default function RoomErrorPage({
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
      title="Room Failed to Load"
      description="We couldn't load this room. It may have been deleted or you may not have access."
      showDetails={process.env.NODE_ENV === "development"}
    />
  );
}
