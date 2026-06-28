"use client";

import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { DropdownMenu } from "./DropdownMenu";
import type { ChangeEvent, CSSProperties, FormEvent, KeyboardEvent, PointerEvent, RefObject } from "react";
import { GiphyFetch } from "@giphy/js-fetch-api";
import type { IGif } from "@giphy/js-types";

const Grid = dynamic(() => import("@giphy/react-components").then((m) => m.Grid), { ssr: false, loading: () => <div className="flex h-20 items-center justify-center text-xs text-white/40">Loading GIFs…</div> });
import { Check, ChevronLeft, ChevronRight, FileText, ImagePlus, Loader2, MessageCircle, Paintbrush, Paperclip, Play, Plus, Bot, Send, Settings, Trash2, Upload, X } from "lucide-react";
import type { GameChatMessage } from "@/hooks/useDrawingGame";
import type { RoomDetails, RoomMessage } from "@/lib/room-schema";
import type { EphemeralMediaMessage, PendingRoomMessage, TypingUser } from "./types";
import { cn, type MovieRoomTheme } from "./theme";
import { TypingIndicator } from "./TypingIndicator";
import { CapybaraLoader } from "./CapybaraLoader";

const EmojiPicker = dynamic(() => import("emoji-picker-react"), { ssr: false });

const BOT_SUGGESTIONS = [
  "@bot play punjabi party songs",
  "@bot add old bollywood classics",
  "@bot what's playing",
  "@bot suggest a party playlist",
];

const MOOD_SUGGESTIONS = [
  { label: "🎉 Party", text: "@bot play punjabi party songs" },
  { label: "😌 Chill", text: "@bot play lo-fi chill beats" },
  { label: "💖 Romantic", text: "@bot play romantic hindi songs" },
  { label: "🕰️ Nostalgic", text: "@bot play nostalgic bollywood songs" },
];

const gf = new GiphyFetch(process.env.NEXT_PUBLIC_GIPHY_API_KEY ?? "");

const URL_REGEX = /https?:\/\/[^\s<>"]+/g;

const EMOJI_SHORTCODES: [string, string][] = [
  ["smile", "😊"], ["grin", "😁"], ["joy", "😂"], ["rofl", "🤣"], ["lol", "😂"],
  ["heart_eyes", "😍"], ["wink", "😉"], ["blush", "😊"], ["sunglasses", "😎"],
  ["thinking", "🤔"], ["nerd", "🤓"], ["cool", "😎"], ["rage", "😡"],
  ["cry", "😢"], ["sob", "😭"], ["sad", "😢"], ["pleading", "🥺"],
  ["scared", "😨"], ["flushed", "😳"], ["shocked", "😲"], ["exploding", "🤯"],
  ["unamused", "😒"], ["neutral", "😐"], ["expressionless", "😑"],
  ["sweat", "😅"], ["nervous", "😬"], ["yawn", "🥱"], ["sleep", "😴"],
  ["sick", "🤒"], ["vomit", "🤮"], ["party", "🥳"], ["love", "❤️"],
  ["heart", "❤️"], ["broken_heart", "💔"], ["purple_heart", "💜"],
  ["blue_heart", "💙"], ["green_heart", "💚"], ["yellow_heart", "💛"],
  ["white_heart", "🤍"], ["fire", "🔥"], ["star", "⭐"], ["sparkles", "✨"],
  ["thumbsup", "👍"], ["thumbsdown", "👎"], ["clap", "👏"], ["pray", "🙏"],
  ["muscle", "💪"], ["wave", "👋"], ["point", "👉"], ["ok", "👌"],
  ["peace", "✌️"], ["salute", "🫁"], ["facepalm", "🤦"], ["shrug", "🤷"],
  ["dance", "💃"], ["robot", "🤖"], ["ghost", "👻"], ["skull", "💀"],
  ["cat", "🐱"], ["dog", "🐶"], ["pizza", "🍕"], ["cake", "🎂"],
  ["music", "🎵"], ["trophy", "🏆"], ["rocket", "🚀"], ["tada", "🎉"],
  ["confetti", "🎊"], ["balloon", "🎈"], ["gift", "🎁"], ["poop", "💩"],
  ["rainbow", "🌈"], ["sun", "☀️"], ["moon", "🌙"], ["snowflake", "❄️"],
  ["lightning", "⚡"], ["zap", "⚡"], ["100", "💯"], ["check", "✅"],
  ["x", "❌"], ["warning", "⚠️"], ["eyes", "👀"], ["money", "💰"],
  ["crown", "👑"], ["gem", "💎"], ["key", "🔑"], ["lock", "🔒"],
  ["book", "📚"], ["pencil", "✏️"], ["computer", "💻"], ["phone", "📱"],
  ["camera", "📷"], ["hourglass", "⏳"], ["gg", "🎮"],
  ["strong", "💪"], ["handshake", "🤝"], ["monocle", "🧐"], ["sigh", "😮‍💨"],
];

function parseTextParts(text: string): Array<{ kind: "text" | "url"; value: string }> {
  const parts: Array<{ kind: "text" | "url"; value: string }> = [];
  let last = 0;
  let match: RegExpExecArray | null;
  URL_REGEX.lastIndex = 0;
  while ((match = URL_REGEX.exec(text)) !== null) {
    if (match.index > last) parts.push({ kind: "text", value: text.slice(last, match.index) });
    parts.push({ kind: "url", value: match[0] });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ kind: "text", value: text.slice(last) });
  return parts;
}

function getDayLabel(dateStr: string): string {
  const d = new Date(dateStr);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (sameDay(d, today)) return "Today";
  if (sameDay(d, yesterday)) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
}

type ChatItem =
  | { kind: "text"; message: RoomMessage | PendingRoomMessage }
  | { kind: "media"; message: EphemeralMediaMessage };

interface ChatPanelProps {
  viewer?: {
    email?: string | null;
    name?: string | null;
  };
  theme: MovieRoomTheme;
  panelClass: string;
  inputClass: string;
  iconButtonClass: string;
  messages: Array<RoomMessage | PendingRoomMessage>;
  mediaMessages: EphemeralMediaMessage[];
  chatInput: string;
  emojiOpen: boolean;
  quickEmojiPack: string[];
  hasMoreMessages: boolean;
  loadingOlderMessages: boolean;
  chatScrollRef: RefObject<HTMLDivElement | null>;
  chatEndRef: RefObject<HTMLDivElement | null>;
  onChatInputChange: (value: string) => void;
  onEmojiOpenChange: (value: boolean) => void;
  onEmojiClick: (emoji: string) => void;
  onQuickEmojiClick: (emoji: string) => void;
  onReactEmoji: (messageId: string, emoji: string, remove?: boolean) => void;
  onSendMessage: (event: FormEvent<HTMLFormElement>) => void;
  onSendMedia: (file: File) => void;
  onSendGif: (gif: { url: string; title?: string | null }) => void;
  onCancelMedia: (mediaId: string) => void;
  onClearTemporaryItems: () => void;
  onClearMessages: () => void;
  onClearNotifications: () => void;
  clearingMedia?: boolean;
  onPlayInPlayer: (dataUrl: string, mimeType: string) => void;
  onLoadUrlInPlayer: (url: string) => void;
  onLoadOlderMessages: () => void;
  onChatScroll: () => void;
  typingUsers?: TypingUser[];
  onTypingStart?: () => void;
  onTypingStop?: () => void;
  userProfile?: { displayName?: string | null; decoratorEmoji?: string | null; avatarUrl?: string | null } | null;
  avatarsByEmail?: Record<string, string>;
  room: RoomDetails;
  onChatBackgroundUpload: (file: File) => Promise<void>;
  onChatBackgroundSelect: (url: string | null) => void;
  onChatBackgroundRemove: (url: string) => void;
  onProfileSave: (displayName: string | null, decoratorEmoji: string | null) => Promise<void>;
  onAvatarUpload: (file: File) => Promise<void>;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  // Game mode
  gameMode?: boolean;
  gameChatMessages?: GameChatMessage[];
  onSendGameGuess?: (text: string) => void;
  isDrawingInGame?: boolean;
  guessedWordInGame?: boolean;
  isGameStarted?: boolean;
  showWordsInGame?: boolean;
}

export function ChatPanel({
  viewer,
  theme,
  panelClass,
  inputClass,
  iconButtonClass,
  messages,
  mediaMessages,
  chatInput,
  emojiOpen,
  quickEmojiPack,
  hasMoreMessages,
  loadingOlderMessages,
  chatScrollRef,
  chatEndRef,
  onChatInputChange,
  onEmojiOpenChange,
  onEmojiClick,
  onQuickEmojiClick,
  onReactEmoji,
  onSendMessage,
  onSendMedia,
  onSendGif,
  onClearTemporaryItems,
  onClearMessages,
  onClearNotifications,
  clearingMedia = false,
  onPlayInPlayer,
  onLoadUrlInPlayer,
  onLoadOlderMessages,
  onChatScroll,
  typingUsers,
  onTypingStart,
  onTypingStop,
  userProfile,
  avatarsByEmail,
  room,
  onProfileSave,
  onAvatarUpload,
  collapsed = false,
  onToggleCollapse,
  gameMode = false,
  gameChatMessages = [],
  onSendGameGuess,
  isDrawingInGame = false,
  guessedWordInGame = false,
  isGameStarted = false,
  showWordsInGame = false,
}: ChatPanelProps) {
  const [activeReactionMessageId, setActiveReactionMessageId] = useState<string | null>(null);
  const [reactionMenuPos, setReactionMenuPos] = useState({ top: 0, left: 0 });
  const pendingLongPressRef = useRef<{ id: string; rect: DOMRect } | null>(null);
  // Tracks when the reaction menu was opened; prevents the synthesized click
  // from lifting a long-press finger from immediately closing the popup.
  const menuOpenedAtRef = useRef(0);
  const [chatSettingsOpen, setChatSettingsOpen] = useState(false);
  const [emojiSuggestions, setEmojiSuggestions] = useState<[string, string][]>([]);
  const [activeEmojiIdx, setActiveEmojiIdx] = useState(0);
  const [emojiQueryStart, setEmojiQueryStart] = useState(0);
  const [pendingCursor, setPendingCursor] = useState<number | null>(null);
  const [gifOpen, setGifOpen] = useState(false);
  const [gifSearch, setGifSearch] = useState("");
  const [deleteMenuOpen, setDeleteMenuOpen] = useState(false);
  const [deleteMenuPos, setDeleteMenuPos] = useState({ top: 0, right: 0 });
  const [settingsMenuPos, setSettingsMenuPos] = useState({ top: 0, right: 0 });
  const [botMenuOpen, setBotMenuOpen] = useState(false);
  const [botMenuPos, setBotMenuPos] = useState({ top: 0, right: 0 });
  const [pickerPos, setPickerPos] = useState({ top: 0, left: 0 });
  const deleteButtonRef = useRef<HTMLButtonElement | null>(null);
  const settingsButtonRef = useRef<HTMLButtonElement | null>(null);
  const botButtonRef = useRef<HTMLButtonElement | null>(null);
  const bottomBarRef = useRef<HTMLDivElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const [nameDraft, setNameDraft] = useState(userProfile?.displayName ?? viewer?.name ?? "");
  const [profileSaving, setProfileSaving] = useState(false);

  useEffect(() => {
    setNameDraft(userProfile?.displayName ?? viewer?.name ?? "");
  }, [userProfile?.displayName, viewer?.name]);

  // Scroll to the latest message immediately after ChatPanel mounts.
  // We do this here (not in the parent) because ChatPanel is dynamically
  // imported â€" the parent's useEffect fires while chatScrollRef is still null.
  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // run once on mount

  useEffect(() => {
    if (pendingCursor !== null && chatInputRef.current) {
      chatInputRef.current.setSelectionRange(pendingCursor, pendingCursor);
      setPendingCursor(null);
    }
  }, [pendingCursor]);


  function selectEmojiSuggestion(emoji: string) {
    const cursor = chatInputRef.current?.selectionStart ?? chatInput.length;
    const before = chatInput.slice(0, emojiQueryStart);
    const after = chatInput.slice(cursor);
    const newVal = `${before}${emoji} ${after}`;
    onChatInputChange(newVal);
    setEmojiSuggestions([]);
    setPendingCursor(before.length + emoji.length + 1);
    chatInputRef.current?.focus();
  }

  function handleQuickBotSuggestion(text: string) {
    onChatInputChange(text);
    requestAnimationFrame(() => chatInputRef.current?.focus());
  }

  function handleGifSelect(gif: IGif) {
    const url = gif.images.downsized?.url ?? gif.images.original.url;
    setGifOpen(false);
    setGifSearch("");
    onSendGif({ url, title: gif.title });
  }

  function handleChatInputChange(event: ChangeEvent<HTMLInputElement>) {
    const newVal = event.target.value;
    const cursor = event.target.selectionStart ?? newVal.length;
    onChatInputChange(newVal);
    onTypingStart?.();

    const textBeforeCursor = newVal.slice(0, cursor);
    const match = textBeforeCursor.match(/:(\w+)$/);
    if (match && match[1].length >= 1) {
      const query = match[1].toLowerCase();
      const matches = EMOJI_SHORTCODES
        .filter(([name]) => name.startsWith(query) || name.includes(query))
        .sort((a, b) => (a[0].startsWith(query) ? 0 : 1) - (b[0].startsWith(query) ? 0 : 1))
        .slice(0, 8);
      if (matches.length > 0) {
        setEmojiSuggestions(matches);
        setEmojiQueryStart(match.index!);
        setActiveEmojiIdx(0);
        return;
      }
    }
    setEmojiSuggestions([]);
  }

  function handleChatInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (emojiSuggestions.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveEmojiIdx((i) => Math.min(i + 1, emojiSuggestions.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveEmojiIdx((i) => Math.max(i - 1, 0));
    } else if (event.key === "Enter" || event.key === "Tab") {
      event.preventDefault();
      selectEmojiSuggestion(emojiSuggestions[activeEmojiIdx][1]);
    } else if (event.key === "Escape") {
      setEmojiSuggestions([]);
    }
  }
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [settingsError, setSettingsError] = useState("");
  const longPressTimer = useRef<number | null>(null);
  const longPressStartPos = useRef<{ x: number; y: number } | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  // Only show media/emoji messages that fall within the loaded text window.
  // Without this filter, ALL historical temp items (up to 80) are fetched unfiltered
  // while only 30 text messages are loaded, so old emoji messages appear scattered
  // far above the visible conversation.
  const oldestTextTime = messages[0]?.createdAt ?? null;
  const windowedMedia = oldestTextTime
    ? mediaMessages.filter((m) => m.createdAt >= oldestTextTime)
    : mediaMessages;

  const chatItems: ChatItem[] = [
    ...messages.map((message) => ({ kind: "text" as const, message })),
    ...windowedMedia.map((message) => ({ kind: "media" as const, message })),
  ].sort((left, right) => left.message.createdAt.localeCompare(right.message.createdAt));
  const renderItems: Array<ChatItem | { kind: "day-separator"; label: string; key: string }> = [];
  let lastDayLabel: string | null = null;
  for (const item of chatItems) {
    const dayLabel = getDayLabel(item.message.createdAt);
    if (dayLabel !== lastDayLabel) {
      renderItems.push({ kind: "day-separator", label: dayLabel, key: `sep-${dayLabel}` });
      lastDayLabel = dayLabel;
    }
    renderItems.push(item);
  }

  // Only the very last message I sent gets a tick; all older ones are silent.
  const lastMineId = [...chatItems].reverse().find(
    (item) => item.message.authorEmail && viewer?.email && item.message.authorEmail === viewer.email
  )?.message.id ?? null;

  function cancelLongPress() {
    if (longPressTimer.current) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
    pendingLongPressRef.current = null;
    longPressStartPos.current = null;
  }

  function openReactionMenu(messageId: string, rect: DOMRect) {
    cancelLongPress();
    // Position below the message if there's room, otherwise above
    const spaceBelow = window.innerHeight - rect.bottom;
    const top = spaceBelow >= 100 ? rect.bottom + 6 : rect.top - 6;
    // Anchor to message left, clamped so it doesn't start off-screen
    const left = Math.max(4, Math.min(rect.left, window.innerWidth - 180));
    setReactionMenuPos({ top, left });
    menuOpenedAtRef.current = performance.now();
    setActiveReactionMessageId(messageId);
  }

  // Touch-based long press â€" touch events don't fire touchcancel on scroll,
  // unlike pointer events which fire pointercancel as soon as the browser
  // detects a potential scroll gesture, killing the timer before 520ms.
  function startTouchLongPress(messageId: string, event: React.TouchEvent<HTMLDivElement>) {
    // Skip if the touch target is an interactive child (link, button, input)
    const target = event.target as HTMLElement;
    if (target.closest("a, button, input, select, textarea, audio, video")) return;
    // Prevent iOS text-selection magnifier / native context callout from
    // competing with our 500ms timer (works when the React handler is non-passive)
    event.preventDefault();
    cancelLongPress();
    const touch = event.touches[0];
    if (!touch) return;
    const rect = event.currentTarget.getBoundingClientRect();
    longPressStartPos.current = { x: touch.clientX, y: touch.clientY };
    pendingLongPressRef.current = { id: messageId, rect };
    longPressTimer.current = window.setTimeout(() => {
      if (pendingLongPressRef.current) {
        openReactionMenu(pendingLongPressRef.current.id, pendingLongPressRef.current.rect);
      }
    }, 500);
  }

  function handleTouchLongPressMove(event: React.TouchEvent<HTMLDivElement>) {
    if (!longPressStartPos.current || !longPressTimer.current) return;
    const touch = event.touches[0];
    if (!touch) return;
    const dx = touch.clientX - longPressStartPos.current.x;
    const dy = touch.clientY - longPressStartPos.current.y;
    if (Math.sqrt(dx * dx + dy * dy) > 8) cancelLongPress();
  }

  // Keep pointer-based long press for stylus / non-touch devices
  function startLongPress(messageId: string, event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "pen") return; // touch handled by onTouchStart; mouse uses context menu
    cancelLongPress();
    const rect = event.currentTarget.getBoundingClientRect();
    longPressStartPos.current = { x: event.clientX, y: event.clientY };
    pendingLongPressRef.current = { id: messageId, rect };
    longPressTimer.current = window.setTimeout(() => {
      if (pendingLongPressRef.current) {
        openReactionMenu(pendingLongPressRef.current.id, pendingLongPressRef.current.rect);
      }
    }, 500);
  }

  function handleLongPressMove(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "pen") return;
    if (!longPressStartPos.current || !longPressTimer.current) return;
    const dx = event.clientX - longPressStartPos.current.x;
    const dy = event.clientY - longPressStartPos.current.y;
    if (Math.sqrt(dx * dx + dy * dy) > 8) cancelLongPress();
  }

  function closeReactionMenu() {
    cancelLongPress();
    setActiveReactionMessageId(null);
  }

  function getReactionSummary(reactions: Array<{ emoji: string }> | undefined) {
    const summary = new Map<string, number>();

    for (const reaction of reactions ?? []) {
      summary.set(reaction.emoji, (summary.get(reaction.emoji) ?? 0) + 1);
    }

    return Array.from(summary.entries());
  }


  if (collapsed) {
    return (
      <aside className={cn("relative order-2 min-h-0 overflow-hidden lg:order-3 lg:h-full hidden lg:flex lg:flex-col lg:items-center lg:justify-center lg:gap-3 lg:p-2", panelClass)}>
        <button
          className={cn(iconButtonClass)}
          onClick={onToggleCollapse}
          title="Expand chat"
          type="button"
        >
          <ChevronLeft size={16} />
        </button>
        <span className={cn("text-[10px] font-bold [writing-mode:vertical-rl]", theme.textMuted)}>Chat</span>
      </aside>
    );
  }

  return (
    <aside
      id="chat-panel"
      className={cn(
        "relative order-2 flex min-h-0 flex-col overflow-hidden p-2 sm:p-3 lg:order-3 lg:h-full lg:max-h-none",
        gameMode
          ? "h-[43svh] max-h-[43svh] sm:h-[36svh] sm:max-h-[36svh]"
          : "h-[72svh] max-h-[72svh] sm:h-[61svh] sm:max-h-[61svh]",
        panelClass
      )}
      style={room.activeChatBackgroundUrl ? {
        backgroundImage: `url("${room.activeChatBackgroundUrl.replaceAll('"', '%22')}")`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      } : undefined}
    >
      {room.activeChatBackgroundUrl ? <div className="pointer-events-none absolute inset-0 z-0 bg-black/50" /> : null}
      <div id="chat-header" className="relative z-10 flex items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold leading-tight">Chat</h2>
            {gameMode && (
              <span className={cn("flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold", theme.chip)}>
                <Paintbrush size={9} />
                Game
              </span>
            )}
          </div>
          <p className={cn("text-xs font-semibold leading-tight", theme.textMuted)}>
            {gameMode
              ? isDrawingInGame ? "Draw the word!"
                : !isGameStarted ? "Waiting for players…"
                  : guessedWordInGame ? "You guessed it!"
                    : "Type your guess below"
              : chatItems.length ? `${chatItems.length} recent messages` : "Say hello"}
          </p>
        </div>
        <div className="relative flex items-center gap-1">
          <button
            className={cn(iconButtonClass, "max-lg:hidden")}
            onClick={onToggleCollapse}
            title="Collapse chat"
            type="button"
          >
            <ChevronRight size={16} />
          </button>
          <button
            ref={botButtonRef}
            className={cn(iconButtonClass, botMenuOpen ? theme.button : "")}
            title="Open PartyBot"
            type="button"
            onClick={() => {
              if (!botMenuOpen && botButtonRef.current) {
                const r = botButtonRef.current.getBoundingClientRect();
                setBotMenuPos({ top: r.bottom + 8, right: window.innerWidth - r.right });
              }
              setBotMenuOpen((open) => !open);
            }}
            aria-expanded={botMenuOpen}
          >
            <Bot size={16} />
          </button>
          <button
            ref={settingsButtonRef}
            className={cn(iconButtonClass, chatSettingsOpen ? theme.button : "")}
            title="Chat settings"
            type="button"
            onClick={() => {
              if (!chatSettingsOpen && settingsButtonRef.current) {
                const r = settingsButtonRef.current.getBoundingClientRect();
                setSettingsMenuPos({ top: r.bottom + 8, right: window.innerWidth - r.right });
              }
              setChatSettingsOpen((open) => !open);
            }}
            aria-expanded={chatSettingsOpen}
          >
            <Settings size={16} />
          </button>
          <button
            ref={deleteButtonRef}
            className={iconButtonClass}
            title="Delete options"
            type="button"
            onClick={() => {
              if (!deleteMenuOpen && deleteButtonRef.current) {
                const r = deleteButtonRef.current.getBoundingClientRect();
                setDeleteMenuPos({ top: r.bottom + 8, right: window.innerWidth - r.right });
              }
              setDeleteMenuOpen((open) => !open);
            }}
            aria-expanded={deleteMenuOpen}
          >
            <Trash2 size={16} />
          </button>
          <DropdownMenu
            id="modal-message-actions"
            open={deleteMenuOpen}
            onClose={() => setDeleteMenuOpen(false)}
            position={deleteMenuPos}
            label="Actions"
            labelClass={theme.textMuted}
            className="w-52"
            panelClass={theme.modalTranslucent}
          >
            <button
              type="button"
              className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-semibold text-red-400 transition hover:bg-red-500/15 active:bg-red-500/25"
              onClick={() => { setDeleteMenuOpen(false); onClearMessages(); }}
            >
              <Trash2 size={14} className="shrink-0" />
              Delete chats
            </button>
            <button
              type="button"
              className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-semibold text-red-400 transition hover:bg-red-500/15 active:bg-red-500/25 disabled:opacity-40 disabled:cursor-not-allowed"
              onClick={() => { setDeleteMenuOpen(false); onClearTemporaryItems(); }}
              disabled={clearingMedia}
            >
              <Trash2 size={14} className="shrink-0" />
              Delete all media
            </button>
            <button
              type="button"
              className={cn("flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-semibold transition hover:bg-white/10 active:bg-white/15", theme.textMuted)}
              onClick={() => { setDeleteMenuOpen(false); onClearNotifications(); }}
            >
              <X size={14} className="shrink-0" />
              Clear notifications
            </button>
          </DropdownMenu>
          <DropdownMenu
            id="modal-bot-help"
            open={botMenuOpen}
            onClose={() => setBotMenuOpen(false)}
            position={botMenuPos}
            label="PartyBot"
            labelClass={theme.textMuted}
            className="w-72"
            panelClass={theme.modalTranslucent}
          >
            <div className="grid gap-3 p-3">
              <div>
                <p className={cn("text-[10px] font-semibold uppercase tracking-wide", theme.textMuted)}>PartyBot</p>
                <p className="mt-1 text-sm font-semibold text-white">Try @bot for music, room vibes, party ideas, and instant playlists.</p>
              </div>
              <div className="grid gap-2">
                {MOOD_SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion.label}
                    type="button"
                    className="w-full rounded-2xl border border-white/10 bg-white/5 px-3 py-2 text-left text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/10"
                    onClick={() => {
                      handleQuickBotSuggestion(suggestion.text);
                      setBotMenuOpen(false);
                    }}
                  >
                    <span className="mr-2">{suggestion.label}</span>
                    <span className="text-[11px] text-white/60">{suggestion.text}</span>
                  </button>
                ))}
              </div>
              <div className="grid gap-2">
                {BOT_SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    className="w-full rounded-2xl border border-white/10 bg-white/5 px-3 py-2 text-left text-sm font-semibold text-white transition hover:border-white/20 hover:bg-white/10"
                    onClick={() => {
                      handleQuickBotSuggestion(suggestion);
                      setBotMenuOpen(false);
                    }}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          </DropdownMenu>
        </div>
      </div>

      <DropdownMenu
        id="modal-chat-settings"
        open={chatSettingsOpen}
        onClose={() => setChatSettingsOpen(false)}
        position={settingsMenuPos}
        label="Settings"
        labelClass={theme.textMuted}
        className="w-72 max-h-[80vh] overflow-y-auto no-scrollbar"
        panelClass={theme.modalTranslucent}
      >
        <div className="grid gap-3 p-3">
          {settingsError ? (
            <p className="rounded-md bg-red-500/20 px-2 py-1.5 text-[10px] font-semibold text-red-300">{settingsError}</p>
          ) : null}

          {/* Profile section */}
          <div className="grid gap-2">
            <p className={cn("text-[10px] font-semibold uppercase tracking-wide", theme.textMuted)}>Your Profile</p>
            <div className="flex items-center gap-2">
              {/* Avatar */}
              <label className="relative shrink-0 cursor-pointer">
                <div className={cn("flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border text-sm font-bold", theme.chip)}>
                  {userProfile?.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className="h-full w-full object-cover" src={userProfile.avatarUrl} alt="Avatar" style={{ display: "block", width: "100%", height: "100%", objectFit: "cover" }} />
                  ) : (
                    <span>{(userProfile?.displayName ?? viewer?.name ?? nameDraft ?? "?")[0]?.toUpperCase()}</span>
                  )}
                </div>
                {avatarUploading ? (
                  <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50">
                    <Loader2 className="animate-spin" size={12} />
                  </div>
                ) : (
                  <div className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-black/60 text-white">
                    <Upload size={9} />
                  </div>
                )}
                <input
                  className="sr-only"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  disabled={avatarUploading}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    e.target.value = "";
                    setSettingsError("");
                    setAvatarUploading(true);
                    try { await onAvatarUpload(file); } catch (err) { setSettingsError(err instanceof Error ? err.message : "Avatar upload failed."); } finally { setAvatarUploading(false); }
                  }}
                />
              </label>\
              <div className="min-w-0 flex-1">
                <input
                  className={cn(inputClass, "min-h-8 w-full px-2 py-1 text-xs")}
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  placeholder={userProfile?.displayName ?? viewer?.name ?? "Your name"}
                  maxLength={40}
                />
              </div>
            </div>
            <button
              className={cn("inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-3 text-xs font-bold transition disabled:opacity-50", theme.button)}
              type="button"
              disabled={profileSaving}
              onClick={async () => {
                setSettingsError("");
                setProfileSaving(true);
                try {
                  await onProfileSave(nameDraft.trim() || null, null);
                } catch (err) {
                  setSettingsError(err instanceof Error ? err.message : "Save failed.");
                } finally {
                  setProfileSaving(false);
                }
              }}
            >
              {profileSaving ? <Loader2 className="animate-spin" size={12} /> : null}
              Save profile
            </button>
          </div>

        </div>
      </DropdownMenu>


      <div
        id="chat-messages"
        ref={chatScrollRef}
        className="relative z-10 min-h-0 flex-1 space-y-2 overflow-y-auto py-2 pr-1 no-scrollbar sm:space-y-3 sm:py-3"
        style={{ WebkitOverflowScrolling: "touch" }}
        onScroll={() => {
          // Guard: don't close the reaction menu if it just opened (finger-lift
          // after a long-press can cause a micro-scroll on mobile)
          if (performance.now() - menuOpenedAtRef.current > 400) closeReactionMenu();
          onChatScroll();
        }}
      >
        {!gameMode && (hasMoreMessages ? (
          loadingOlderMessages ? (
            <div className="flex justify-center py-1" style={{ fontSize: "0.6em" }}>
              <CapybaraLoader />
            </div>
          ) : (
            <button
              className="mx-auto flex min-h-8 items-center justify-center gap-2 rounded-xl border border-white/8 bg-white/4 px-3 text-xs font-bold text-white/60 transition hover:bg-white/10 hover:text-white"
              type="button"
              onClick={onLoadOlderMessages}
            >
              <MessageCircle size={16} />
              Older messages
            </button>
          )
        ) : chatItems.length ? (
          <div className={cn("text-center text-xs font-semibold", theme.textMuted)}>Beginning of chat</div>
        ) : null)}

        {gameMode ? (
          gameChatMessages.length === 0 ? (
            <div className={cn("grid h-full place-items-center rounded-lg border border-dashed p-6 text-center", theme.chip)}>
              <Paintbrush size={28} />
              <p className="mt-3 text-sm font-semibold">Guesses will appear here…</p>
            </div>
          ) : (
            <div className="space-y-1">
              {gameChatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={cn(
                    "rounded-lg px-2.5 py-1.5 text-xs",
                    msg.isRightGuess
                      ? "bg-green-500/20 font-bold text-green-300"
                      : "bg-white/5"
                  )}
                >
                  {!msg.isRightGuess && (
                    <span className={cn("mr-1 font-bold", theme.textMuted)}>{msg.sender}:</span>
                  )}
                  <span>{msg.message}</span>
                </div>
              ))}
            </div>
          )
        ) : chatItems.length ? (
          renderItems.map((item, index) => {
            if (item.kind === "day-separator") {
              return (
                <div key={item.key} className="flex items-center justify-center gap-3 py-2">
                  <div className="h-px flex-1 bg-white/15" />
                  <span className={cn(
                    "shrink-0 rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-wide",
                    theme.chip
                  )}>
                    {item.label}
                  </span>
                  <div className="h-px flex-1 bg-white/15" />
                </div>
              );
            }

            const itemAuthor = item.message.authorEmail ?? item.message.authorName;
            const prevItem = renderItems[index - 1];
            const nextItem = renderItems[index + 1];
            const prevAuthor = prevItem && prevItem.kind !== "day-separator" ? (prevItem.message.authorEmail ?? prevItem.message.authorName) : null;
            const nextAuthor = nextItem && nextItem.kind !== "day-separator" ? (nextItem.message.authorEmail ?? nextItem.message.authorName) : null;
            const isFirstInGroup = itemAuthor !== prevAuthor;
            const isLastInGroup = itemAuthor !== nextAuthor;

            if (item.kind === "media") {
              const message = item.message;
              const mine = message.authorEmail && viewer?.email && message.authorEmail === viewer.email;
              const isImage = message.mimeType.startsWith("image/");
              const isVideo = message.mimeType.startsWith("video/");
              const isAudio = message.mimeType.startsWith("audio/");
              const avatarUrl = mine
                ? (userProfile?.avatarUrl ?? undefined)
                : (message.authorEmail ? avatarsByEmail?.[message.authorEmail] : undefined);
              return (
                <div key={message.id} className={cn("flex items-end gap-1.5", mine ? "flex-row-reverse" : "flex-row")}>
                  {/* Avatar — only for last message in a run */}
                  <div className="mb-1 shrink-0 w-7">
                    {isLastInGroup && (avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={avatarUrl} alt={message.authorName} className="h-7 w-7 rounded-full object-cover ring-1 ring-white/20" />
                    ) : (
                      <div className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15 text-[10px] font-black text-white ring-1 ring-white/20">
                        {(message.authorName?.[0] ?? "?").toUpperCase()}
                      </div>
                    ))}
                  </div>
                  {/* Bubble column */}
                  <div className={cn("flex min-w-0 flex-col", mine ? "items-end" : "items-start")}>
                    {isFirstInGroup && (
                    <div className={cn("mb-1 flex items-center gap-2 px-1", mine ? "flex-row-reverse" : "")}>
                      <span className="text-[11px] font-bold leading-none">{message.authorName}</span>
                      <span className={cn("text-[10px] leading-none", theme.textMuted)}>
                        {new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </div>
                    )}
                    <div
                      className={cn(
                        "relative max-w-full px-3 py-2.5 pb-5",
                        mine
                          ? "rounded-2xl rounded-tr-sm bg-white/[0.14] shadow-sm shadow-black/20"
                          : "rounded-2xl rounded-tl-sm bg-white/[0.07] shadow-sm shadow-black/10",
                      )}
                      onTouchStart={(event) => startTouchLongPress(message.id, event)}
                      onTouchEnd={cancelLongPress}
                      onTouchCancel={cancelLongPress}
                      onTouchMove={handleTouchLongPressMove}
                      onPointerDown={(event) => startLongPress(message.id, event)}
                      onPointerUp={(event) => { if (event.pointerType === "pen") cancelLongPress(); }}
                      onPointerCancel={(event) => { if (event.pointerType === "pen") cancelLongPress(); }}
                      onPointerMove={handleLongPressMove}
                      onContextMenu={(event) => {
                        event.preventDefault();
                        openReactionMenu(message.id, event.currentTarget.getBoundingClientRect());
                      }}
                      style={{ touchAction: "manipulation", userSelect: "none", WebkitTouchCallout: "none" } as CSSProperties}
                    >
                      {message.deliveryStatus === "preparing" ? (
                        <div className="flex min-h-16 items-center gap-2 rounded-md border border-white/10 bg-black/15 px-3 py-2 text-sm">
                          <Loader2 className="animate-spin" size={16} />
                          Preparing {message.fileName}
                        </div>
                      ) : isImage ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img className={cn("w-auto max-w-full rounded-md object-contain", message.mimeType === "image/gif" ? "max-h-36" : "max-h-64")} src={message.dataUrl} alt={message.fileName} draggable={false} style={{ WebkitTouchCallout: "none", userSelect: "none" } as CSSProperties} />
                      ) : isVideo ? (
                        <video className="max-h-64 max-w-full rounded-md" controls playsInline src={message.dataUrl} preload="metadata" style={{ WebkitTouchCallout: "none" } as CSSProperties} />
                      ) : isAudio ? (
                        <audio className="w-full min-w-56" src={message.dataUrl} controls preload="metadata" style={{ WebkitTouchCallout: "none" } as CSSProperties} />
                      ) : (
                        <div className="flex items-center gap-2 rounded-md border border-white/10 bg-black/15 px-3 py-2">
                          <FileText size={18} />
                          <span className="truncate text-sm">{message.fileName}</span>
                        </div>
                      )}
                      <div className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2 z-10 flex items-center justify-center gap-1">
                        {message.mimeType !== "image/gif" && (
                          message.dataUrl ? (
                            <a className="truncate text-xs font-semibold underline decoration-white/35 underline-offset-4" href={message.dataUrl} download={message.fileName}>
                              {message.fileName}
                            </a>
                          ) : (
                            <span className="truncate text-xs font-semibold">{message.fileName}</span>
                          )
                        )}
                        {(isImage || isVideo) && message.dataUrl && (
                          <button
                            className={cn(iconButtonClass, "h-6! w-auto! shrink-0 px-2! py-0! bg-white-900/90 border-white/20! transition hover:-translate-y-0.5 hover:bg-slate-800")}
                            type="button"
                            title="Play in main player"
                            onClick={() => onPlayInPlayer(message.dataUrl!, message.mimeType)}
                          >
                            <Play size={10} />
                          </button>
                        )}
                        {getReactionSummary(message.reactions).length > 0 && (
                          <div className="inline-flex shrink-0 h-8 items-center gap-0.5 rounded-full border border-white/20 bg-slate-900/80 px-1 py-[0.2rem]">
                            {getReactionSummary(message.reactions).map(([emoji, count]) => (
                              <button
                                key={emoji}
                                className="inline-flex items-center gap-0.5 px-0.5 text-xs font-bold transition hover:scale-110"
                                type="button"
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => { e.stopPropagation(); onReactEmoji(message.id, emoji, true); closeReactionMenu(); }}
                                title={`Remove ${emoji} reaction`}
                              >
                                <span className="text-sm leading-none">{emoji}</span>
                                {count > 1 && <span className="text-[10px] opacity-75">{count}</span>}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                    {mine && message.id === lastMineId ? (
                      <div className={cn("mt-0.5 flex items-center px-1", theme.textMuted)}>
                        {message.deliveryStatus === "preparing" || message.deliveryStatus === "sending" ? (
                          <Check size={12} />
                        ) : (
                          <><Check size={12} /><Check size={12} className="-ml-1.5" /></>
                        )}
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            }

            const message = item.message;
            const isLocalNotice = message.id.startsWith("local-notice");
            const isSystemNotice = message.authorName === "Room" && message.authorEmail === null;
            const mine = message.authorEmail && viewer?.email && message.authorEmail === viewer.email;
            const reactionSummary = getReactionSummary("reactions" in message ? message.reactions : undefined);

            if (isLocalNotice || isSystemNotice) {
              return (
                <div key={message.id} className="flex justify-center">
                  <div className={cn("max-w-[88%] rounded-full border px-3 py-1.5 text-center text-xs font-bold transition shadow-lg shadow-black/15", theme.softButton)}>
                    {message.text}
                  </div>
                </div>
              );
            }

            const avatarUrl = mine
              ? (userProfile?.avatarUrl ?? undefined)
              : (message.authorEmail ? avatarsByEmail?.[message.authorEmail] : undefined);
            const initials = (message.authorName?.[0] ?? "?").toUpperCase();
            return (
              <div key={message.id} className={cn("flex items-end gap-1.5", mine ? "flex-row-reverse" : "flex-row")}>
                {/* Avatar — only for last message in a run */}
                <div className="mb-1 shrink-0 w-7">
                  {isLastInGroup && (avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={avatarUrl} alt={message.authorName} className="h-7 w-7 rounded-full object-cover ring-1 ring-white/20" />
                  ) : (
                    <div className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15 text-[10px] font-black text-white ring-1 ring-white/20">
                      {message.authorName === "PartyBot" ? "🤖" : initials}
                    </div>
                  ))}
                </div>
                {/* Bubble column */}
                <div className={cn("flex min-w-0 flex-col", mine ? "items-end" : "items-start")}>
                  {isFirstInGroup && (
                  <div className={cn("mb-1 flex items-center gap-2 px-1", mine ? "flex-row-reverse" : "")}>
                    <span className="text-[11px] font-bold leading-none">{message.authorName}</span>
                    <span className={cn("text-[10px] leading-none", theme.textMuted)}>
                      {new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                  )}
                  <div
                    className={cn(
                      "relative max-w-full px-3.5 py-2.5 transition",
                      reactionSummary.length ? "pb-5" : "",
                      mine
                        ? "rounded-2xl rounded-tr-sm bg-white/[0.14] shadow-sm shadow-black/20"
                        : "rounded-2xl rounded-tl-sm bg-white/[0.07] shadow-sm shadow-black/10",
                    )}
                    onTouchStart={(event) => startTouchLongPress(message.id, event)}
                    onTouchEnd={cancelLongPress}
                    onTouchCancel={cancelLongPress}
                    onTouchMove={handleTouchLongPressMove}
                    onPointerDown={(event) => startLongPress(message.id, event)}
                    onPointerUp={(event) => { if (event.pointerType === "pen") cancelLongPress(); }}
                    onPointerCancel={(event) => { if (event.pointerType === "pen") cancelLongPress(); }}
                    onPointerMove={handleLongPressMove}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      openReactionMenu(message.id, event.currentTarget.getBoundingClientRect());
                    }}
                    style={{ touchAction: "manipulation", WebkitTouchCallout: "none" } as CSSProperties}
                  >
                    <p className="wrap-break-word text-sm leading-relaxed">
                      {parseTextParts(message.text).map((part, i) =>
                        part.kind === "url" ? (
                          <span key={i} className="inline-flex items-baseline gap-1">
                            <a
                              href={part.value}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="break-all underline decoration-white/40 underline-offset-2 hover:decoration-white/70"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {part.value}
                            </a>
                            <button
                              className="inline-flex h-6 w-6 shrink-0 translate-y-0.5 items-center justify-center rounded-md border border-cyan-200/30 bg-cyan-300/20 text-cyan-100 transition hover:bg-cyan-300/30 hover:text-white"
                              type="button"
                              title="Load link in player"
                              aria-label="Load link in player"
                              onClick={(event) => { event.stopPropagation(); onLoadUrlInPlayer(part.value); }}
                            >
                              <span aria-hidden="true" className="text-[11px] font-black leading-none">▶</span>
                            </button>
                          </span>
                        ) : (
                          <span key={i}>{part.value}</span>
                        )
                      )}
                    </p>
                    {reactionSummary.length ? (
                      <div className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2 z-10 inline-flex h-7 items-center gap-1 rounded-full border border-white/15 bg-black/70 px-1.5 backdrop-blur-sm">
                        {reactionSummary.map(([emoji, count]) => (
                          <button
                            key={emoji}
                            className="inline-flex items-center gap-0.5 px-0.5 text-xs font-bold transition hover:scale-110"
                            type="button"
                            onPointerDown={(event) => event.stopPropagation()}
                            onClick={(event) => { event.stopPropagation(); onReactEmoji(message.id, emoji, true); closeReactionMenu(); }}
                            title={`Remove ${emoji} reaction`}
                          >
                            <span className="text-sm leading-none">{emoji}</span>
                            {count > 1 ? <span className="text-[9px] opacity-75">{count}</span> : null}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                  {mine && message.id === lastMineId ? (
                    <div className={cn("mt-0.5 flex items-center px-1", theme.textMuted)}>
                      {"deliveryStatus" in message && message.deliveryStatus === "sending" ? (
                        <Check size={12} />
                      ) : (
                        <><Check size={12} /><Check size={12} className="-ml-1.5" /></>
                      )}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })
        ) : (
          <div className={cn("grid h-full place-items-center rounded-lg border border-dashed p-6 text-center", theme.chip)}>
            <MessageCircle size={28} />
            <p className="mt-3 text-sm font-semibold">Start the room chat</p>
          </div>
        )}
        <div ref={chatEndRef} />
      </div>

      <div id="chat-input-area" ref={bottomBarRef} className="relative z-10 border-t border-white/10 pt-2 sm:pt-3">
        {emojiOpen ? createPortal(
          <>
            <button
              className="fixed inset-0 z-48 cursor-default bg-transparent"
              type="button"
              aria-label="Close emoji picker"
              onClick={() => onEmojiOpenChange(false)}
            />
            <div className="fixed z-50 overflow-hidden rounded-lg shadow-2xl" style={{ top: pickerPos.top, left: pickerPos.left, width: 320 }}>
              <EmojiPicker
                height={320}
                width={320}
                lazyLoadEmojis
                previewConfig={{ showPreview: false }}
                onEmojiClick={(emojiData: { emoji: string }) => onEmojiClick(emojiData.emoji)}
              />
            </div>
          </>,
          document.body
        ) : null}

        <DropdownMenu
          id="modal-gif-picker"
          open={gifOpen}
          onClose={() => { setGifOpen(false); setGifSearch(""); }}
          position={pickerPos}
          panelClass={theme.modalTranslucent}
          className="flex h-[350px] w-80 flex-col"
          label="GIFs"
          labelClass={theme.textMuted}
          showCloseButton
        >
          <div className="shrink-0 border-b border-white/10 p-2">
            <input
              className="w-full rounded-md bg-white/10 px-3 py-1.5 text-sm text-white placeholder:text-white/50 outline-none focus:bg-white/15"
              placeholder="Search GIFs…"
              value={gifSearch}
              onChange={(e) => setGifSearch(e.target.value)}
              autoFocus
            />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <Grid
              key={gifSearch}
              width={318}
              columns={3}
              gutter={6}
              user={{}}
              fetchGifs={(offset) =>
                gifSearch.trim()
                  ? gf.search(gifSearch, { offset, limit: 20 })
                  : gf.trending({ offset, limit: 20 })
              }
              noLink
              onGifClick={(gif, e) => { e.preventDefault(); handleGifSelect(gif); }}
            />
          </div>
        </DropdownMenu>

        <div id="quick-emoji-row" className="mb-2 flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar" style={{ WebkitOverflowScrolling: "touch", touchAction: "pan-x" }}>
          {quickEmojiPack.map((emoji) => (
            <button
              key={emoji}
              className="flex h-10 w-10 min-h-0 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 p-0 text-xl leading-none transition hover:scale-110 hover:bg-white/20 active:scale-95"
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onQuickEmojiClick(emoji)}
              title={`Play ${emoji}`}
            >
              <span className="leading-none">{emoji}</span>
            </button>
          ))}
        </div>

        <TypingIndicator users={typingUsers ?? []} />

        <form
          className="relative flex items-center gap-1.5 rounded-full border border-white/15 bg-black/30 backdrop-blur-sm px-2 py-1.5"
          onSubmit={(e) => {
            onTypingStop?.();
            if (gameMode && onSendGameGuess) {
              e.preventDefault();
              const text = chatInput.trim();
              if (text) { onSendGameGuess(text); onChatInputChange(""); }
            } else {
              onSendMessage(e);
            }
          }}
        >
          {/* Three action buttons — grouped tight */}
          <div className="flex shrink-0 gap-0.5">
            <button
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-white/60 transition hover:bg-white/10 hover:text-white active:scale-90"
              title="More emojis"
              type="button"
              onClick={() => {
                if (!emojiOpen && bottomBarRef.current) {
                  const r = bottomBarRef.current.getBoundingClientRect();
                  setPickerPos({ top: r.top - 332, left: Math.min(r.left, window.innerWidth - 328) });
                }
                onEmojiOpenChange(!emojiOpen);
              }}
            >
              <Plus size={17} />
            </button>
            <button
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-white/60 transition hover:bg-white/10 hover:text-white active:scale-90"
              title="Attach media"
              type="button"
              onClick={() => mediaInputRef.current?.click()}
            >
              <Paperclip size={17} />
            </button>
            <button
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-white/60 transition hover:bg-white/10 hover:text-white active:scale-90"
              title="Pick a GIF"
              type="button"
              onClick={() => {
                if (!gifOpen && bottomBarRef.current) {
                  const r = bottomBarRef.current.getBoundingClientRect();
                  setPickerPos({ top: r.top - 332, left: Math.min(r.left, window.innerWidth - 328) });
                }
                setGifOpen((open) => !open);
                onEmojiOpenChange(false);
              }}
            >
              <ImagePlus size={17} />
            </button>
          </div>

          <input
            ref={mediaInputRef}
            className="hidden"
            type="file"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onSendMedia(file);
              event.target.value = "";
            }}
          />

          <div className="relative min-w-0 flex-1">
            {emojiSuggestions.length > 0 ? (
              <div className="absolute bottom-[calc(100%+0.4rem)] left-0 right-0 z-30 overflow-hidden rounded-lg border border-white/15 bg-slate-950/95 shadow-2xl shadow-black/40 backdrop-blur-xl">
                {emojiSuggestions.map(([name, emoji], idx) => (
                  <button
                    key={name}
                    type="button"
                    className={cn(
                      "flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-sm text-white transition",
                      idx === activeEmojiIdx ? "bg-white/15" : "hover:bg-white/10"
                    )}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => selectEmojiSuggestion(emoji)}
                  >
                    <span className="text-xl leading-none">{emoji}</span>
                    <span className="text-xs text-white/70">:{name}:</span>
                  </button>
                ))}
              </div>
            ) : null}
            <input
              ref={chatInputRef}
              className="w-full bg-transparent px-2 py-1.5 text-sm text-white outline-none placeholder:text-white/40"
              value={chatInput}
              onChange={handleChatInputChange}
              onKeyDown={handleChatInputKeyDown}
              onBlur={() => setTimeout(() => setEmojiSuggestions([]), 120)}
              onPaste={(event) => {
                const items = Array.from(event.clipboardData?.items ?? []);
                const imageItem = items.find((item) => item.type.startsWith("image/"));
                if (imageItem) {
                  event.preventDefault();
                  const file = imageItem.getAsFile();
                  if (file) onSendMedia(file);
                }
              }}
              placeholder={
                gameMode
                  ? isDrawingInGame ? "You're drawing…"
                    : showWordsInGame ? "Choosing word…"
                      : !isGameStarted ? "Waiting for game…"
                        : guessedWordInGame ? "You guessed it ✓"
                          : "Type your guess…"
                  : "Try @bot play punjabi party songs"
              }
              disabled={gameMode && (isDrawingInGame || showWordsInGame || !isGameStarted || guessedWordInGame)}
              maxLength={500}
              aria-label="Chat message"
            />
          </div>
          <button
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/20 text-white transition hover:bg-white/30 active:scale-90"
            title="Send message"
            type="submit"
          >
            <Send size={13} />
          </button>
        </form>
      </div>

      {activeReactionMessageId ? createPortal(
        <>
          <button
            className="fixed inset-0 z-48 cursor-default bg-transparent"
            type="button"
            aria-label="Close reactions"
            onClick={() => {
              // Guard: ignore the synthesized click that fires when the user
              // lifts their finger after a long press that opened this menu.
              if (performance.now() - menuOpenedAtRef.current > 400) closeReactionMenu();
            }}
          />
          <div
            className={cn("fixed z-50 grid gap-2 rounded-lg border p-2 shadow-2xl shadow-black/35 animate-pop-spring", theme.modal)}
            style={{ top: reactionMenuPos.top, left: reactionMenuPos.left }}
          >
            <div className="grid grid-cols-5 gap-1.5">
              {[
                { label: "Love", emoji: "❤️" },
                { label: "Kiss", emoji: "😘" },
                { label: "Lip Kiss", emoji: "💋" },
                { label: "Heart Eyes", emoji: "😍" },
                { label: "Blush", emoji: "🥰" },
                { label: "Cute", emoji: "😊" },
                { label: "Fire", emoji: "🔥" },
                { label: "Laugh", emoji: "😂" },
                { label: "Wow", emoji: "😲" },
                { label: "Crying", emoji: "😭" },
              ].map((item) => (
                <button
                  key={item.label}
                  className={cn("flex h-9 w-9 min-h-0 items-center justify-center rounded-md border p-0 text-lg leading-none transition hover:-translate-y-0.5", theme.softButton)}
                  type="button"
                  onClick={() => {
                    onReactEmoji(activeReactionMessageId, item.emoji);
                    closeReactionMenu();
                  }}
                  title={item.label}
                >
                  <span className="leading-none">{item.emoji}</span>
                </button>
              ))}
            </div>
          </div>
        </>,
        document.body
      ) : null}
    </aside>
  );
}
