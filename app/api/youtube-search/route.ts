import { NextResponse } from "next/server";
import { extractYouTubeVideoId } from "@/lib/youtube";
import { searchYouTube } from "@/lib/youtube-search";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") ?? "").trim();
  const limit = Math.min(8, Math.max(1, Number(url.searchParams.get("limit") ?? 6) || 6));

  if (query.length < 2 || extractYouTubeVideoId(query)) {
    return NextResponse.json({ results: [] });
  }

  return NextResponse.json({ results: await searchYouTube(query, limit) });
}
