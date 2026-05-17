"use client";

import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import type { FormEvent, PointerEvent, RefObject } from "react";
import { Loader2, MessageCircle, Plus, Send } from "lucide-react";
import type { RoomMessage } from "@/lib/room-schema";
import { cn, type MovieRoomTheme } from "./theme";

const EmojiPicker = dynamic(() => import("emoji-picker-react"), { ssr: false });

interface ChatPanelProps {
  viewer?: {
    email?: string | null;
  };
  theme: MovieRoomTheme;
  panelClass: string;
  inputClass: string;
  iconButtonClass: string;
  messages: RoomMessage[];
  chatInput: string;
  chatSaving: boolean;
  emojiOpen: boolean;
  emojiBursts: Array<{ id: string; emoji: string }>;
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
  onLoadOlderMessages: () => void;
  onChatScroll: () => void;
}

export function ChatPanel({
  viewer,
  theme,
  panelClass,
  inputClass,
  iconButtonClass,
  messages,
  chatInput,
  chatSaving,
  emojiOpen,
  emojiBursts,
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
  onLoadOlderMessages,
  onChatScroll,
}: ChatPanelProps) {
  const [activeReactionMessageId, setActiveReactionMessageId] = useState<string | null>(null);
  const longPressTimer = useRef<number | null>(null);

  function cancelLongPress() {
    if (longPressTimer.current) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  }

  function startLongPress(messageId: string, event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse") {
      return;
    }

    cancelLongPress();
    longPressTimer.current = window.setTimeout(() => {
      setActiveReactionMessageId(messageId);
    }, 520);
  }

  function openReactionMenu(messageId: string) {
    cancelLongPress();
    setActiveReactionMessageId(messageId);
  }

  function closeReactionMenu() {
    cancelLongPress();
    setActiveReactionMessageId(null);
  }

  function getReactionSummary(message: RoomMessage) {
    const summary = new Map<string, number>();

    for (const reaction of message.reactions ?? []) {
      summary.set(reaction.emoji, (summary.get(reaction.emoji) ?? 0) + 1);
    }

    return Array.from(summary.entries());
  }

  return (
    <aside className={cn("relative order-2 flex h-[80vh] max-h-[80vh] min-h-0 flex-col overflow-hidden p-3 sm:h-[460px] lg:order-1 lg:h-[520px] xl:h-[calc(100vh-160px)]", panelClass)}>
      <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
        <div>
          <h2 className="text-lg font-bold">Chat</h2>
          <p className={cn("mt-1 text-xs font-semibold", theme.textMuted)}>
            {messages.length ? `${messages.length} recent messages` : "Say hello"}
          </p>
        </div>
      </div>

      {activeReactionMessageId ? (
        <button
          className="fixed inset-0 z-20 cursor-default bg-transparent"
          type="button"
          aria-label="Close reactions"
          onClick={closeReactionMenu}
        />
      ) : null}

      <div
        ref={chatScrollRef}
        className="min-h-0 flex-1 space-y-3 overflow-y-auto py-3 pr-1 no-scrollbar"
        style={{ WebkitOverflowScrolling: "touch" }}
        onScroll={() => {
          closeReactionMenu();
          onChatScroll();
        }}
      >
        {hasMoreMessages ? (
          <button
            className={cn("mx-auto flex min-h-9 items-center justify-center gap-2 rounded-md border px-3 text-xs font-bold transition", theme.softButton)}
            type="button"
            onClick={onLoadOlderMessages}
            disabled={loadingOlderMessages}
          >
            {loadingOlderMessages ? <Loader2 className="animate-spin" size={15} /> : <MessageCircle size={15} />}
            Older messages
          </button>
        ) : messages.length ? (
          <div className={cn("text-center text-xs font-semibold", theme.textMuted)}>Beginning of chat</div>
        ) : null}

        {messages.length ? (
          messages.map((message) => {
            const isLocalNotice = message.id.startsWith("local-notice");
            const mine = message.authorEmail && viewer?.email && message.authorEmail === viewer.email;
            const reactionSummary = getReactionSummary(message);

            if (isLocalNotice) {
              return (
                <div key={message.id} className="flex justify-center">
                  <div className="max-w-[88%] rounded-full border border-white/10 bg-black/20 px-3 py-1.5 text-center text-xs font-bold text-white/70 shadow-lg shadow-black/10">
                    {message.text}
                  </div>
                </div>
              );
            }

            return (
              <div key={message.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                <div
                  className={cn(
                    "relative max-w-[88%] rounded-lg border px-3 py-2 transition hover:shadow-xl hover:shadow-black/10",
                    mine ? theme.panelStrong : theme.chip
                  )}
                  onPointerDown={(event) => startLongPress(message.id, event)}
                  onPointerUp={cancelLongPress}
                  onPointerLeave={cancelLongPress}
                  onPointerCancel={cancelLongPress}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    openReactionMenu(message.id);
                  }}
                  style={{ touchAction: "manipulation" }}
                >
                  <div className="mb-1 flex items-center justify-between gap-3">
                    <span className="truncate text-xs font-bold">{message.authorName}</span>
                    <span className={cn("text-[11px]", theme.textMuted)}>
                      {new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                  <p className="wrap-break-word text-sm leading-6">{message.text}</p>

                  {reactionSummary.length ? (
                    <div className={cn("mt-2 flex flex-wrap gap-1.5", mine ? "justify-end" : "justify-start")}>
                      {reactionSummary.map(([emoji, count]) => (
                        <button
                          key={emoji}
                          className="inline-flex min-h-6 items-center gap-1 rounded-full border border-white/10 bg-black/20 px-2 text-xs font-bold shadow-lg shadow-black/10 transition hover:-translate-y-0.5 hover:bg-white/15"
                          type="button"
                          onPointerDown={(event) => event.stopPropagation()}
                          onClick={(event) => {
                            event.stopPropagation();
                            onReactEmoji(message.id, emoji, true);
                            closeReactionMenu();
                          }}
                          title={`Remove ${emoji} reaction`}
                        >
                          <span className="text-sm leading-none">{emoji}</span>
                          {count > 1 ? <span className="text-[10px] opacity-75">{count}</span> : null}
                        </button>
                      ))}
                    </div>
                  ) : null}

                  {activeReactionMessageId === message.id ? (
                    <div
                      className={cn(
                        "absolute top-[calc(100%+0.35rem)] z-30 grid gap-2 rounded-lg border border-white/10 bg-slate-950/95 p-2 text-white shadow-2xl shadow-black/35 backdrop-blur-xl",
                        mine ? "right-0" : "left-0"
                      )}
                      onPointerDown={(event) => event.stopPropagation()}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[10px] font-bold uppercase tracking-wide text-slate-300">React</span>
                        <button
                          className="grid h-6 w-6 place-items-center rounded-md text-xs font-black text-slate-300 transition hover:bg-white/10 hover:text-white"
                          type="button"
                          onClick={closeReactionMenu}
                          title="Close reactions"
                        >
                          x
                        </button>
                      </div>
                      <div className="flex gap-1.5">
                        {[
                          { label: "Happy", emoji: "😊" },
                          { label: "Fire", emoji: "🔥" },
                          { label: "Thumbs Up", emoji: "👍" },
                          { label: "Cry", emoji: "😢" },
                          { label: "Shocked", emoji: "😲" },
                        ].map((item) => (
                          <button
                            key={item.emoji}
                            className={cn("grid h-9 w-9 place-items-center rounded-md border text-lg transition hover:-translate-y-0.5", theme.softButton)}
                            type="button"
                            onClick={() => {
                              onReactEmoji(message.id, item.emoji);
                              closeReactionMenu();
                            }}
                            title={item.label}
                          >
                            {item.emoji}
                          </button>
                        ))}
                      </div>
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

      <div className="relative border-t border-white/10 pt-3">
        {emojiOpen ? (
          <div className="absolute bottom-[calc(100%+0.75rem)] left-0 z-20 max-w-full overflow-hidden rounded-lg shadow-2xl">
            <EmojiPicker
              height={360}
              width={320}
              lazyLoadEmojis
              previewConfig={{ showPreview: false }}
              onEmojiClick={(emojiData: { emoji: string }) => onEmojiClick(emojiData.emoji)}
            />
          </div>
        ) : null}

        {emojiBursts.length ? (
          <div className="pointer-events-none absolute bottom-16 left-0 right-0 z-10 flex justify-center gap-2">
            {emojiBursts.map((burst) => (
              <span key={burst.id} className="emoji-burst text-4xl">
                {burst.emoji}
              </span>
            ))}
          </div>
        ) : null}

        <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
          {quickEmojiPack.map((emoji) => (
            <button
              key={emoji}
              className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-md border text-lg transition hover:scale-105", theme.softButton)}
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onQuickEmojiClick(emoji)}
              title={`Play ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>

        <form className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-2" onSubmit={onSendMessage}>
          <button className={iconButtonClass} title="More emojis" type="button" onClick={() => onEmojiOpenChange(!emojiOpen)}>
            <Plus size={18} />
          </button>
          <input
            className={inputClass}
            value={chatInput}
            onChange={(event) => onChatInputChange(event.target.value)}
            placeholder="Message"
            maxLength={500}
            aria-label="Chat message"
          />
          <button className={iconButtonClass} title="Send message" type="submit" disabled={chatSaving}>
            {chatSaving ? <Loader2 className="animate-spin" size={18} /> : <Send size={18} />}
          </button>
        </form>
      </div>
    </aside>
  );
}
