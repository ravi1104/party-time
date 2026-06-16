// Persistent background-image cache.
//
// Layer 1 — in-memory Map: instant on same page session (object URLs).
// Layer 2 — Cache API: survives page refresh, persists until cleared.
// Falls back to the original Cloudinary URL if everything fails.

const CACHE_NAME = "party-time-bg-v1";
const SESSION: Map<string, string> = new Map(); // cloudinary url → object URL

export async function getCachedBgUrl(url: string): Promise<string> {
  if (!url) return url;

  // Already resolved this session — return the blob URL immediately.
  const hit = SESSION.get(url);
  if (hit) return hit;

  let blob: Blob | undefined;

  // Try the persistent Cache API first (no network needed after first visit).
  if (typeof caches !== "undefined") {
    try {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(url);
      if (cached) blob = await cached.blob();
    } catch {
      // cache unavailable — fall through to fetch
    }
  }

  // Not in cache — fetch from network.
  if (!blob) {
    try {
      const res = await fetch(url, { cache: "force-cache" });
      if (res.ok) {
        blob = await res.blob();
        // Persist for next session.
        if (typeof caches !== "undefined") {
          try {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(
              url,
              new Response(blob, {
                headers: {
                  "Content-Type": blob.type,
                  "Cache-Control": "max-age=31536000, immutable",
                },
              })
            );
          } catch {
            // best-effort
          }
        }
      }
    } catch {
      // network failed — return original URL as fallback
    }
  }

  if (blob) {
    const objUrl = URL.createObjectURL(blob);
    SESSION.set(url, objUrl);
    return objUrl;
  }

  return url; // fallback: let browser fetch directly
}

// Call this when the url will never be displayed again to free memory.
export function revokeCachedBgUrl(url: string) {
  const objUrl = SESSION.get(url);
  if (objUrl) {
    URL.revokeObjectURL(objUrl);
    SESSION.delete(url);
  }
}
