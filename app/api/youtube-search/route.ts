import { NextResponse } from "next/server";
import { extractYouTubeVideoId, getYouTubeWatchUrl } from "@/lib/youtube";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface YouTubeSearchResult {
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
    return data.runs.map((run) => (typeof run.text === "string" ? run.text : "")).join("").trim();
  }
  return "";
}

function collectVideoRenderers(value: unknown, results: YouTubeSearchResult[], seen: Set<string>, limit: number) {
  if (results.length >= limit || !value || typeof value !== "object") return;

  if (Array.isArray(value)) {
    for (const item of value) {
      collectVideoRenderers(item, results, seen, limit);
      if (results.length >= limit) return;
    }
    return;
  }

  const obj = value as Record<string, unknown>;
  const renderer = obj.videoRenderer as Record<string, unknown> | undefined;

  if (renderer && typeof renderer.videoId === "string" && !seen.has(renderer.videoId)) {
    const title = textFromRuns(renderer.title).trim();

    if (title) {
      const thumbnails = (renderer.thumbnail as { thumbnails?: Array<{ url?: string }> } | undefined)?.thumbnails ?? [];
      const channel = textFromRuns(renderer.ownerText || renderer.shortBylineText);
      const duration = textFromRuns(renderer.lengthText);

      seen.add(renderer.videoId);
      results.push({
        title: title.slice(0, 120),
        videoId: renderer.videoId,
        url: getYouTubeWatchUrl(renderer.videoId),
        channel: channel || undefined,
        thumbnail: thumbnails.at(-1)?.url,
        duration: duration || undefined,
      });
    }
  }

  for (const child of Object.values(obj)) {
    collectVideoRenderers(child, results, seen, limit);
    if (results.length >= limit) return;
  }
}

function parseInitialData(html: string) {
  const marker = "var ytInitialData = ";
  const start = html.indexOf(marker);
  if (start < 0) return null;

  let index = start + marker.length;
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (; index < html.length; index += 1) {
    const char = html[index];

    if (inString) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (char === "\\") {
        escaped = true;
        continue;
      }
      if (char === '"') inString = false;
      continue;
    }

    if (char === '"') {
      inString = true;
      continue;
    }

    if (char === "{") depth += 1;
    if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        return JSON.parse(html.slice(start + marker.length, index + 1)) as unknown;
      }
    }
  }

  return null;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") ?? "").trim();
  const limit = Math.min(8, Math.max(1, Number(url.searchParams.get("limit") ?? 6) || 6));

  if (query.length < 2 || extractYouTubeVideoId(query)) {
    return NextResponse.json({ results: [] });
  }

  try {
    const searchUrl = new URL("https://www.youtube.com/results");
    searchUrl.searchParams.set("search_query", query);

    const response = await fetch(searchUrl, {
      headers: {
        Accept: "text/html",
        "Accept-Language": "en-US,en;q=0.9",
        "User-Agent": "Mozilla/5.0",
      },
      next: { revalidate: 300 },
    });

    if (!response.ok) {
      return NextResponse.json({ results: [] });
    }

    const html = await response.text();
    const initialData = parseInitialData(html);
    const results: YouTubeSearchResult[] = [];
    collectVideoRenderers(initialData, results, new Set(), limit);

    return NextResponse.json({ results });
  } catch {
    return NextResponse.json({ results: [] });
  }
}
