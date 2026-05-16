function cleanVideoId(value: string) {
  const match = value.match(/^[a-zA-Z0-9_-]{11}/);
  return match?.[0] ?? "";
}

export function extractYouTubeVideoId(value: string) {
  const trimmed = value.trim();

  if (!trimmed) {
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
