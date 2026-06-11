import { NextResponse } from "next/server";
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

const BOT_PLAYLIST_ID = "partybot-mix";
const SONGS_PER_REQUEST = 10;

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

// "what's playing" variants
const NOW_RE = /^@bot\s+(?:what(?:'s|\s+is)\s+(?:playing|on)|now\s+playing|current(?:\s+song)?)/i;

type BotRouteContext = { params: Promise<{ id: string }> };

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

  try {
    const room = await getRoomDetails(roomId);
    let reply = "";

    // ── what's playing ──────────────────────────────────────────────────────
    if (NOW_RE.test(userText)) {
      const title = room.youtubeHistory[0]?.title;
      reply = title ? `Now playing: ${title}` : "Nothing is playing right now.";

    // ── play / add ──────────────────────────────────────────────────────────
    } else {
      const { query, append } = extractQuery(userText);

      if (!query) {
        reply = [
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
        ].join("\n");
      } else {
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
