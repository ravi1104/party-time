function cleanVideoId(value: string) {
  const match = value.match(/^[a-zA-Z0-9_-]{11}/);
  return match?.[0] ?? "";
}

const EMBED_URL_PREFIX = "embed:";

function isSafeEmbedUrl(url: URL) {
  return ["http:", "https:"].includes(url.protocol);
}

export function extractIframeSrc(value: string) {
  const trimmed = value.trim();

  if (!/^<iframe[\s>]/i.test(trimmed)) {
    return "";
  }

  const srcMatch = trimmed.match(/\ssrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
  const src = (srcMatch?.[1] ?? srcMatch?.[2] ?? srcMatch?.[3] ?? "").trim();

  if (!src) {
    return "";
  }

  try {
    const url = new URL(src);
    return isSafeEmbedUrl(url) ? url.toString() : "";
  } catch {
    return "";
  }
}

export function normalizeEmbedUrl(value: string) {
  const iframeSrc = extractIframeSrc(value);
  const candidate = iframeSrc || value.trim();

  if (!candidate || candidate.startsWith("<")) {
    return "";
  }

  try {
    const url = new URL(candidate);
    return isSafeEmbedUrl(url) ? url.toString() : "";
  } catch {
    return "";
  }
}

export function toStoredEmbedUrl(url: string) {
  return `${EMBED_URL_PREFIX}${url}`;
}

export function getStoredEmbedUrl(value: string) {
  return value.startsWith(EMBED_URL_PREFIX) ? value.slice(EMBED_URL_PREFIX.length) : "";
}

export function extractYouTubeVideoId(value: string) {
  const trimmed = value.trim();

  if (!trimmed) {
    return "";
  }

  if (getStoredEmbedUrl(trimmed)) {
    return "";
  }

  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const url = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`);
    const host = url.hostname.replace(/^www\./i, "").replace(/^m\./i, "");

    if (host === "youtu.be") {
      return cleanVideoId(url.pathname.split("/").filter(Boolean)[0] ?? "");
    }

    if (host === "youtube.com" || host.endsWith(".youtube.com")) {
      const watchId = url.searchParams.get("v");

      if (watchId) {
        return cleanVideoId(watchId);
      }

      const segments = url.pathname.split("/").filter(Boolean);
      const videoPathIndex = segments.findIndex((segment) =>
        ["embed", "shorts", "live"].includes(segment)
      );

      if (videoPathIndex >= 0) {
        return cleanVideoId(segments[videoPathIndex + 1] ?? "");
      }
    }
  } catch {
    return "";
  }

  return "";
}

export function getYouTubeWatchUrl(videoId: string) {
  return videoId ? `https://www.youtube.com/watch?v=${videoId}` : "";
}

const STREAM_URL_PREFIX = "stream:";

export function toStoredStreamUrl(url: string) {
  return `${STREAM_URL_PREFIX}${url}`;
}

export function getStoredStreamUrl(value: string) {
  return value.startsWith(STREAM_URL_PREFIX) ? value.slice(STREAM_URL_PREFIX.length) : "";
}

export type StreamMediaType = "vimeo" | "dailymotion" | "twitch" | "direct-video" | "iframe";

export function resolveStreamUrl(rawUrl: string): { type: StreamMediaType; resolvedUrl: string } | null {
  if (!rawUrl) return null;
  try {
    const u = new URL(rawUrl);
    const path = u.pathname.toLowerCase();

    if (/\.(mp4|webm|ogg|m3u8|mov)(\?|#|$)/.test(path)) {
      return { type: "direct-video", resolvedUrl: rawUrl };
    }

    const host = u.hostname.replace(/^www\./i, "").replace(/^m\./i, "");

    if (host === "vimeo.com") {
      const id = u.pathname.split("/").filter(Boolean)[0];
      if (id && /^\d+$/.test(id)) {
        return { type: "vimeo", resolvedUrl: `https://player.vimeo.com/video/${id}?autoplay=1&byline=0&title=0` };
      }
    }

    if (host === "dailymotion.com" || host === "dai.ly") {
      const segs = u.pathname.split("/").filter(Boolean);
      const vidIdx = segs.indexOf("video");
      const id = vidIdx >= 0 ? segs[vidIdx + 1] : segs[segs.length - 1];
      if (id) return { type: "dailymotion", resolvedUrl: `https://www.dailymotion.com/embed/video/${id}?autoplay=1` };
    }

    if (host === "twitch.tv") {
      const channel = u.pathname.split("/").filter(Boolean)[0];
      if (channel) {
        const parent = typeof window !== "undefined" ? window.location.hostname : "localhost";
        return { type: "twitch", resolvedUrl: `https://player.twitch.tv/?channel=${channel}&parent=${parent}&autoplay=true` };
      }
    }

    return { type: "iframe", resolvedUrl: rawUrl };
  } catch {
    return null;
  }
}
