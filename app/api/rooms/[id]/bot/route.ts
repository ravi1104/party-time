import { NextResponse } from "next/server";
import { auth } from "@/auth";
import type { RoomDetails } from "@/lib/room-schema";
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

const BOT_PLAYLIST_ID = "partybot-mix";
const SONGS_PER_REQUEST = 20;

type BotDecision =
  | { intent: "play_music"; query: string; append?: boolean }
  | { intent: "now_playing" }
  | { intent: "clarify"; reason?: string }
  | { intent: "assistant"; reply: string };

const TIPS = [
  "▶ @bot play hindi party songs\n➕ @bot add more punjabi songs\n🎵 @bot what's playing",
  "Try: @bot play lo-fi beats\nOr: @bot add old bollywood classics",
  "💡 @bot play <genre> — starts a fresh mix\n💡 @bot add <genre> — adds to current mix",
  "Commands: play, add, what's playing\nExample: @bot play 90s bollywood",
];

// Append a usage tip ~30% of the time (random 1-3 out of 10)
function maybeAppendTip(reply: string): string {
  if (Math.floor(Math.random() * 10) >= 3) return reply;
  const tip = TIPS[Math.floor(Math.random() * TIPS.length)];
  return `${reply}\n\n${tip}`;
}

// Calls the local Ollama chatbot for lightweight intent extraction.
// Falls back to deterministic parsing if the server is slow or unavailable.
async function llmExtractCommand(rawCommand: string, recentMessages: string[]): Promise<BotDecision | null> {
  try {
    const controller = new AbortController();
    const timerId = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(process.env.OLLAMA_URL ?? "http://161.118.176.235/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-API-Key": process.env.OLLAMA_API_KEY ?? "" },
      body: JSON.stringify({
        stream: false,
        messages: [
          {
            role: "system",
            content:
              "You are PartyBot for a music chat room. Understand the user's request and return compact JSON only. " +
              "If the user wants music, return {\"intent\":\"play_music\",\"query\":\"short search query\",\"append\":false}. " +
              "If they want to add songs to the current mix, return append:true. " +
              "If they ask what is playing, return {\"intent\":\"now_playing\"}. " +
              "If they ask a party-related question or want a friendly room assistant response, return {\"intent\":\"assistant\",\"reply\":\"short assistant text\"}. " +
              "If unclear, return {\"intent\":\"clarify\",\"reason\":\"short reason\"}. " +
              "Use recent chat context. Never invent songs or actions.",
          },
          {
            role: "user",
            content: recentMessages.length
              ? `Recent chat:\n${recentMessages.join("\n")}\n\nUser request: ${rawCommand}`
              : `User request: ${rawCommand}`,
          },
        ],
      }),
      signal: controller.signal,
    });
    clearTimeout(timerId);
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!data) return null;
    // Handle standard Ollama format and OpenAI-compatible wrappers
    const raw =
      (data.message as { content?: string } | undefined)?.content ??
      (data.choices as Array<{ message?: { content?: string } }> | undefined)?.[0]?.message?.content ??
      (typeof data.content === "string" ? data.content : "") ??
      (typeof data.reply === "string" ? data.reply : "");

    const cleaned = String(raw ?? "")
      .replace(/^```(?:json)?/i, "")
      .replace(/```$/i, "")
      .trim();

    if (!cleaned) return null;

    let parsed: unknown;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      return null;
    }

    if (!parsed || typeof parsed !== "object") return null;

    const candidate = parsed as { intent?: string; query?: unknown; append?: unknown; reason?: unknown; reply?: unknown };

    if (candidate.intent === "play_music" && typeof candidate.query === "string" && candidate.query.trim()) {
      return { intent: "play_music", query: candidate.query.trim(), append: candidate.append === true };
    }
    if (candidate.intent === "now_playing") return { intent: "now_playing" };
    if (candidate.intent === "assistant" && typeof candidate.reply === "string" && candidate.reply.trim()) {
      return { intent: "assistant", reply: candidate.reply.trim() };
    }
    if (candidate.intent === "clarify") {
      return {
        intent: "clarify",
        reason: typeof candidate.reason === "string" && candidate.reason.trim() ? candidate.reason.trim() : undefined,
      };
    }

    return null;
  } catch {
    return null;
  }
}

function extractAssistantContent(data: Record<string, unknown> | null): string | null {
  if (!data) return null;
  const rawContent =
    (data.message as { content?: string } | undefined)?.content ??
    (data.choices as Array<{ message?: { content?: string } }> | undefined)?.[0]?.message?.content ??
    (typeof data.content === "string" ? data.content : "") ??
    (typeof data.reply === "string" ? data.reply : "");
  if (!rawContent || typeof rawContent !== "string") return null;
  return String(rawContent)
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/i, "")
    .trim();
}

async function llmAnswerAssistant(rawCommand: string, recentMessages: string[]): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timerId = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(process.env.OLLAMA_URL ?? "http://161.118.176.235/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-API-Key": process.env.OLLAMA_API_KEY ?? "" },
      body: JSON.stringify({
        stream: false,
        messages: [
          {
            role: "system",
            content:
              "You are PartyBot, an AI room assistant for a shared music party. Answer the user's request concisely and in a friendly tone. " +
              "If the user asks about music, playlists, room vibes, or party ideas, provide a helpful response. " +
              "If the user asks a question that isn't a direct music command, just answer naturally. " +
              "Do not invent hidden commands or unrelated content.",
          },
          {
            role: "user",
            content: recentMessages.length
              ? `Recent chat:\n${recentMessages.join("\n")}\n\nUser request: ${rawCommand}`
              : `User request: ${rawCommand}`,
          },
        ],
      }),
      signal: controller.signal,
    });
    clearTimeout(timerId);
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    return extractAssistantContent(data);
  } catch {
    return null;
  }
}

// Words stripped from the front of the message after @bot
const COMMAND_PREFIX_RE = /^(?:play|queue|put\s+on|start|load|add(?:\s+more)?|more)\s+/i;

// Words that add zero value to a YouTube search query — removed from anywhere
const FILLER = new Set([
  "please", "can", "you", "will", "i", "we", "me", "us", "my", "our",
  "some", "few", "a", "an", "the", "just", "only", "really", "very",
  "from", "for", "of", "and", "also", "to", "or", "in", "on",
  "want", "let", "get", "give", "more", "any", "now",
]);

function extractQuery(raw: string): { query: string; append: boolean } {
  // strip @bot prefix
  let s = raw.replace(/^@bot\s*/i, "").trim();

  // detect "add" intent → append to existing playlist
  const append = /^add\b/i.test(s);

  // remove command verb(s) from the front
  s = s.replace(COMMAND_PREFIX_RE, "").trim();

  // split → deduplicate → remove fillers → rejoin
  const seen = new Set<string>();
  const words = s
    .split(/\s+/)
    .filter((w) => {
      const lower = w.toLowerCase();
      if (!lower || seen.has(lower)) return false;
      if (FILLER.has(lower)) return false;
      seen.add(lower);
      return true;
    });

  return { query: words.join(" "), append };
}

function normalizeMoodQuery(query: string): string {
  const lower = query.toLowerCase();
  if (/(party|dance|bhangra)/.test(lower)) return "punjabi party songs";
  if (/(chill|lofi|lo-fi|relax|calm)/.test(lower)) return "lo-fi chill beats";
  if (/(romantic|love|soft|flirty)/.test(lower)) return "romantic hindi songs";
  if (/(nostalgic|old|classic|90s|2000s)/.test(lower)) return "nostalgic bollywood songs";
  if (/(sad|emotional|ghazal)/.test(lower)) return "sad hindi songs";
  return query;
}

function getFallbackDecision(raw: string): BotDecision {
  if (NOW_RE.test(raw)) return { intent: "now_playing" };

  const { query, append } = extractQuery(raw);
  const normalizedQuery = normalizeMoodQuery(query);
  return normalizedQuery
    ? { intent: "play_music", query: normalizedQuery, append }
    : { intent: "clarify", reason: "Try a short music request." };
}

// "what's playing" variants
const NOW_RE = /^@bot\s+(?:what(?:'s|\s+is)\s+(?:playing|on)|now\s+playing|current(?:\s+song)?)/i;

type BotRouteContext = { params: Promise<{ id: string }> };

type NowPlayingPayload = {
  activePlaylistId: string | null;
  activeTrackIndex: number | null;
  playlists: Array<{ id: string; name: string; tracks: Array<{ title: string }> }>;
  youtubeHistory: Array<{ title: string }>;
  youtubeUrl: string;
  youtubeVideoId: string;
  isPlaying: boolean;
  positionSeconds: number;
  updatedAt: string;
  name: string;
};

function resolveNowPlayingTitle(roomState?: NowPlayingPayload | null, room?: RoomDetails) {
  const state = roomState;

  if (state?.activePlaylistId && typeof state.activeTrackIndex === "number" && state.activeTrackIndex >= 0) {
    const playlist = state.playlists.find((item) => item.id === state.activePlaylistId);
    const track = playlist?.tracks[state.activeTrackIndex];
    if (track?.title) return track.title;
  }

  if (state?.youtubeHistory?.[0]?.title) {
    return state.youtubeHistory[0].title;
  }

  if (room?.activePlaylistId && room.activeTrackIndex !== null) {
    const playlist = room.playlists.find((item) => item.id === room.activePlaylistId);
    const track = playlist?.tracks[room.activeTrackIndex];
    if (track?.title) return track.title;
  }

  return room?.youtubeHistory[0]?.title ?? null;
}

export async function POST(request: Request, context: BotRouteContext) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const { id: rawId } = await context.params;
  const roomId = normalizeRoomId(rawId);
  const access = await getRoomAccess(roomId, session.user.id ?? "");
  if (access === "none" || access === "pending") {
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as { text?: string; roomState?: NowPlayingPayload };
  const userText = (body.text ?? "").trim();
  if (!userText) return NextResponse.json({ error: "No message." }, { status: 400 });

  try {
    const room = await getRoomDetails(roomId);
    const { roomState } = body;
    let reply = "";

    // ── what's playing ──────────────────────────────────────────────────────
    if (NOW_RE.test(userText)) {
      const title = resolveNowPlayingTitle(roomState, room);
      reply = title ? `Now playing: ${title}` : "Nothing is playing right now.";

    // ── play / add ──────────────────────────────────────────────────────────
    } else {
      const rawCommand = userText.replace(/^@bot\s*/i, "").trim();
      const recentMessages = room.messages.slice(-10).map((message) => `${message.authorName}: ${message.text}`);
      const parsedDecision = rawCommand
        ? await llmExtractCommand(rawCommand, recentMessages)
        : null;
      const decision = parsedDecision ?? getFallbackDecision(rawCommand);

      if (decision.intent === "now_playing") {
        const title = resolveNowPlayingTitle(roomState, room);
        reply = title ? `Now playing: ${title}` : "Nothing is playing right now.";
      } else if (decision.intent === "assistant") {
        reply = decision.reply;
      } else if (decision.intent === "play_music" && decision.query) {
        const query = normalizeMoodQuery(decision.query);
        const append = decision.append ?? false;
        const results = await searchYouTube(query, SONGS_PER_REQUEST);

        if (results.length === 0) {
          reply = `No results found for "${query}". Try a different search.`;
        } else {
          const existing = room.playlists.find((p) => p.id === BOT_PLAYLIST_ID);
          const existingIds = new Set(existing?.tracks.map((t) => t.videoId) ?? []);

          // filter out songs already in the playlist when appending
          const fresh = append
            ? results.filter((t) => !existingIds.has(t.videoId))
            : results;

          if (append && fresh.length === 0) {
            reply = `All results for "${query}" are already in the playlist.`;
          } else {
            const newTracks = fresh.map((t) => ({
              id: t.videoId,
              title: t.title.slice(0, 80),
              url: t.url,
              videoId: t.videoId,
              addedAt: new Date().toISOString(),
            }));

            const mergedTracks = append && existing
              ? [...existing.tracks, ...newTracks]
              : newTracks;

            const botPlaylist = { id: BOT_PLAYLIST_ID, name: "Bot Mix", tracks: mergedTracks };
            const updatedPlaylists = [botPlaylist, ...room.playlists.filter((p) => p.id !== BOT_PLAYLIST_ID)];

            const patch = append && existing
              ? { playlists: updatedPlaylists }                       // keep current song playing
              : {
                  playlists: updatedPlaylists,
                  activePlaylistId: BOT_PLAYLIST_ID,
                  activeTrackIndex: 0,
                  youtubeUrl: newTracks[0].url,
                  isPlaying: true,
                  positionSeconds: 0,
                };

            await updateRoomDetails(roomId, patch, { name: "PartyBot", email: null }, "playlist-play");

            reply = append
              ? `Added ${fresh.length} songs for "${query}" to Bot Mix (${mergedTracks.length} total).`
              : `Playing ${fresh.length} results for "${query}".`;
          }
        }
      } else {
        const assistantReply = await llmAnswerAssistant(rawCommand, recentMessages);
        reply = assistantReply ?? [
          "Here's how to use me:",
          "",
          "▶ @bot play hindi party songs",
          "▶ @bot play lo-fi beats",
          "▶ @bot play arijit singh sad songs",
          "▶ @bot play 90s bollywood",
          "▶ @bot play english pop new",
          "",
          "➕ @bot add more punjabi songs  (adds to current playlist)",
          "➕ @bot add old hindi classics",
          "",
          "🎵 @bot what's playing",
          "",
          "Or ask me for party ideas, playlist recommendations, or room vibes.",
        ].join("\n");
      }
    }

    const finalRoom = await addRoomMessage(
      roomId,
      { text: maybeAppendTip(reply) },
      { name: "PartyBot", email: null }
    );

    return NextResponse.json({ room: finalRoom }, { status: 201 });
  } catch (err) {
    console.error("[partybot]", err);
    return NextResponse.json({ error: "Bot failed to respond." }, { status: 500 });
  }
}
