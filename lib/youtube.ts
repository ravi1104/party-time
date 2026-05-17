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
