"use client";
import { useEffect } from "react";

export function SWRegister() {
  useEffect(() => {
    // Remove the legacy cache-first worker. It could retain an old page after
    // a deployment, even when the browser was normally refreshed.
    if (!("serviceWorker" in navigator)) return;

    void navigator.serviceWorker.getRegistrations().then((registrations) =>
      Promise.all(registrations.map((registration) => registration.unregister()))
    );

    if ("caches" in window) {
      void caches.keys().then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("party-time-"))
            .map((key) => caches.delete(key))
        )
      );
    }
  }, []);
  return null;
}
