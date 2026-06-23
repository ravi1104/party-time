// Cleanup worker for browsers that installed the legacy cache-first worker.
// It intentionally never intercepts network requests.
self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("party-time-"))
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.registration.unregister())
  );
});
