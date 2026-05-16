import { NextResponse } from "next/server";
import { extractYouTubeVideoId, getYouTubeWatchUrl } from "@/lib/youtube";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const rawUrl = url.searchParams.get("url") ?? "";
  const videoId = extractYouTubeVideoId(rawUrl) || url.searchParams.get("videoId") || "";

  if (!videoId) {
    return NextResponse.json({ title: "" }, { status: 400 });
  }

  const watchUrl = getYouTubeWatchUrl(videoId);
  const oembedUrl = new URL("https://www.youtube.com/oembed");
  oembedUrl.searchParams.set("url", watchUrl);
  oembedUrl.searchParams.set("format", "json");

  try {
    const response = await fetch(oembedUrl, {
      headers: { Accept: "application/json" },
      next: { revalidate: 86400 },
    });
    const data = (await response.json().catch(() => ({}))) as { title?: string };

    if (!response.ok || !data.title?.trim()) {
      return NextResponse.json({ title: `YouTube ${videoId}` });
    }

    return NextResponse.json({ title: data.title.trim().slice(0, 120) });
  } catch {
    return NextResponse.json({ title: `YouTube ${videoId}` });
  }
}
