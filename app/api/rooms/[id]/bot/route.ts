import { NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { auth } from "@/auth";
import {
  addRoomMessage,
  getRoomAccess,
  getRoomDetails,
  normalizeRoomId,
  updateRoomDetails,
} from "@/lib/room-store";
import { searchYouTube } from "@/lib/youtube-search";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SYSTEM_PROMPT = `You are PartyBot, a music DJ assistant in a Party Time room.
Classify the user message into one of two intents:
- "play": user wants to play / queue / start music (e.g. "play hindi songs", "put on party tracks", "queue some lo-fi")
- "chat": anything else — questions, recommendations as text, small talk

Respond ONLY with valid JSON:
{"intent":"play","query":"<youtube search query>","reply":"<short fun confirmation, 1-2 sentences>"}
or
{"intent":"chat","query":"","reply":"<helpful reply, 2-3 sentences max>"}

Never add markdown fences. Never make up song details you are unsure about.`;

type BotJSON = { intent: "play" | "chat"; query: string; reply: string };

type BotRouteContext = { params: Promise<{ id: string }> };

const BOT_PLAYLIST_ID = "partybot-mix";

export async function POST(request: Request, context: BotRouteContext) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const { id: rawId } = await context.params;
  const roomId = normalizeRoomId(rawId);
  const access = await getRoomAccess(roomId, session.user.id ?? "");
  if (access === "none" || access === "pending") {
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as { text?: string };
  const userText = (body.text ?? "").trim();
  if (!userText) return NextResponse.json({ error: "No message." }, { status: 400 });

  const apiKey = process.env.GEMINI_API_KEY;
  const modelName = process.env.GEMINI_MODEL ?? "gemini-2.5-flash-lite";
  if (!apiKey) return NextResponse.json({ error: "Bot not configured." }, { status: 503 });

  try {
    const room = await getRoomDetails(roomId);
    const nowPlaying = room.youtubeHistory[0]?.title ?? null;
    const context2 = nowPlaying ? ` Currently playing: "${nowPlaying}".` : "";

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: modelName,
      systemInstruction: SYSTEM_PROMPT + context2,
    });

    const result = await model.generateContent(userText);
    const raw = result.response.text().trim().replace(/^```(?:json)?|```$/g, "").trim();

    let parsed: BotJSON;
    try {
      parsed = JSON.parse(raw) as BotJSON;
    } catch {
      // Fallback: treat as a plain chat reply
      parsed = { intent: "chat", query: "", reply: raw || "Sorry, I couldn't understand that." };
    }

    if (parsed.intent === "play" && parsed.query) {
      // Search YouTube for songs
      const tracks = await searchYouTube(parsed.query, 8);

      if (tracks.length === 0) {
        parsed = { ...parsed, reply: `Couldn't find songs for "${parsed.query}" on YouTube right now. Try a different search?` };
      } else {
        // Build/replace the PartyBot Mix playlist
        const playlistTracks = tracks.map((t) => ({
          id: t.videoId,
          title: t.title,
          url: t.url,
          videoId: t.videoId,
          addedAt: new Date().toISOString(),
        }));

        const existingPlaylists = room.playlists.filter((p) => p.id !== BOT_PLAYLIST_ID);
        const botPlaylist = { id: BOT_PLAYLIST_ID, name: "PartyBot Mix", tracks: playlistTracks };
        const updatedPlaylists = [botPlaylist, ...existingPlaylists];

        const firstTrack = playlistTracks[0];
        await updateRoomDetails(
          roomId,
          {
            playlists: updatedPlaylists,
            activePlaylistId: BOT_PLAYLIST_ID,
            activeTrackIndex: 0,
            youtubeUrl: firstTrack.url,
            isPlaying: true,
            positionSeconds: 0,
          },
          { name: "PartyBot", email: null },
          "playlist-play"
        );
      }
    }

    const finalRoom = await addRoomMessage(
      roomId,
      { text: parsed.reply },
      { name: "PartyBot", email: null }
    );

    return NextResponse.json({ room: finalRoom }, { status: 201 });
  } catch (err) {
    console.error("[partybot]", err);
    return NextResponse.json({ error: "Bot failed to respond." }, { status: 500 });
  }
}
