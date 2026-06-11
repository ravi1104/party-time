export interface YouTubeSearchResult {
  title: string;
  videoId: string;
  url: string;
  channel?: string;
  thumbnail?: string;
  duration?: string;
}

function textFromRuns(value: unknown): string {
  if (!value || typeof value !== "object") return "";
  const data = value as { simpleText?: unknown; runs?: Array<{ text?: unknown }> };
  if (typeof data.simpleText === "string") return data.simpleText;
  if (Array.isArray(data.runs)) {
    return data.runs.map((r) => (typeof r.text === "string" ? r.text : "")).join("").trim();
  }
  return "";
}

function collect(value: unknown, out: YouTubeSearchResult[], seen: Set<string>, limit: number) {
  if (out.length >= limit || !value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const item of value) {
      collect(item, out, seen, limit);
      if (out.length >= limit) return;
    }
    return;
  }
  const obj = value as Record<string, unknown>;
  const r = obj.videoRenderer as Record<string, unknown> | undefined;
  if (r && typeof r.videoId === "string" && !seen.has(r.videoId)) {
    const title = textFromRuns(r.title).trim();
    if (title) {
      const thumbs = (r.thumbnail as { thumbnails?: Array<{ url?: string }> } | undefined)?.thumbnails ?? [];
      seen.add(r.videoId);
      out.push({
        title: title.slice(0, 120),
        videoId: r.videoId,
        url: `https://www.youtube.com/watch?v=${r.videoId}`,
        channel: textFromRuns(r.ownerText || r.shortBylineText) || undefined,
        thumbnail: thumbs.at(-1)?.url,
        duration: textFromRuns(r.lengthText) || undefined,
      });
    }
  }
  for (const child of Object.values(obj)) {
    collect(child, out, seen, limit);
    if (out.length >= limit) return;
  }
}

export async function searchYouTube(query: string, limit = 6): Promise<YouTubeSearchResult[]> {
  try {
    const url = new URL("https://www.youtube.com/results");
    url.searchParams.set("search_query", query);
    const res = await fetch(url, {
      headers: { Accept: "text/html", "Accept-Language": "en-US,en;q=0.9", "User-Agent": "Mozilla/5.0" },
      next: { revalidate: 300 },
    });
    if (!res.ok) return [];
    const html = await res.text();
    const marker = "var ytInitialData = ";
    const start = html.indexOf(marker);
    if (start < 0) return [];
    let idx = start + marker.length, depth = 0, inStr = false, esc = false;
    for (; idx < html.length; idx++) {
      const c = html[idx];
      if (inStr) { if (esc) { esc = false; continue; } if (c === "\\") { esc = true; continue; } if (c === '"') inStr = false; continue; }
      if (c === '"') { inStr = true; continue; }
      if (c === "{") depth++;
      if (c === "}") { depth--; if (depth === 0) { const data = JSON.parse(html.slice(start + marker.length, idx + 1)) as unknown; const results: YouTubeSearchResult[] = []; collect(data, results, new Set(), limit); return results; } }
    }
    return [];
  } catch {
    return [];
  }
}
