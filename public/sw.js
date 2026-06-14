const CACHE = "party-time-v1";
const SHELL = [
  "/",
  "/manifest.webmanifest",
  "/icon-192.png",
  "/icon-512.png",
];

// Install — cache the app shell immediately
self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(SHELL))
  );
  self.skipWaiting();
});

// Activate — clean up old caches
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))
        )
      )
  );
  self.clients.claim();
});

// Fetch — cache-first for shell, network-only for everything else
self.addEventListener("fetch", (e) => {
  // Never intercept non-GET, YouTube, Google, Firebase, APIs, or sockets
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (
    url.hostname.includes("youtube") ||
    url.hostname.includes("ytimg") ||
    url.hostname.includes("googlevideo") ||
    url.hostname.includes("google") ||
    url.hostname.includes("firestore") ||
    url.hostname.includes("firebase") ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/_next/webpack-hmr")
  ) {
    return; // fall through to network — never cache media or auth
  }

  e.respondWith(
    caches
      .match(e.request)
      .then((cached) => cached ?? fetch(e.request))
  );
});
