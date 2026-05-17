"use client";

import dynamic from "next/dynamic";
import type { FormEvent, RefObject } from "react";
import { Loader2, MessageCircle, Send, Sparkles, Trash2 } from "lucide-react";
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
  chatSavesToDb: boolean;
  emojiOpen: boolean;
  emojiBursts: Array<{ id: string; emoji: string }>;
  quickEmojiPack: string[];
  hasMoreMessages: boolean;
  loadingOlderMessages: boolean;
  chatScrollRef: RefObject<HTMLDivElement | null>;
  chatEndRef: RefObject<HTMLDivElement | null>;
  onChatInputChange: (value: string) => void;
  onChatSavesToDbChange: (value: boolean) => void;
  onEmojiOpenChange: (value: boolean) => void;
  onEmojiClick: (emoji: string) => void;
  onQuickEmojiClick: (emoji: string) => void;
  onSendMessage: (event: FormEvent<HTMLFormElement>) => void;
  onClearChat: () => void;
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
  chatSavesToDb,
  emojiOpen,
  emojiBursts,
  quickEmojiPack,
  hasMoreMessages,
  loadingOlderMessages,
  chatScrollRef,
  chatEndRef,
  onChatInputChange,
  onChatSavesToDbChange,
  onEmojiOpenChange,
  onEmojiClick,
  onQuickEmojiClick,
  onSendMessage,
  onClearChat,
  onLoadOlderMessages,
  onChatScroll,
}: ChatPanelProps) {
  return (
    <aside className={cn("order-2 flex h-[430px] min-h-0 flex-col overflow-hidden p-3 sm:h-[460px] lg:order-1 lg:h-[520px] xl:h-[calc(100vh-160px)]", panelClass)}>
      <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
        <div>
          <h2 className="text-lg font-bold">Chat</h2>
          <p className={cn("mt-1 text-xs font-semibold", theme.textMuted)}>
            {messages.length ? `${messages.length} recent messages` : "Say hello"}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            className={cn(
              "inline-flex h-10 items-center justify-center gap-2 rounded-md border px-2.5 text-xs font-black uppercase tracking-wide transition sm:h-11",
              chatSavesToDb ? "border-emerald-300/35 bg-emerald-300/15 text-emerald-100" : "border-rose-300/35 bg-rose-400/15 text-rose-100"
            )}
            title={chatSavesToDb ? "Chats save to database" : "Chats stay local"}
            type="button"
            onClick={() => onChatSavesToDbChange(!chatSavesToDb)}
            aria-pressed={chatSavesToDb}
          >
            <span className={cn("h-2.5 w-2.5 rounded-full shadow-lg", chatSavesToDb ? "bg-emerald-300 shadow-emerald-300/60" : "bg-rose-400 shadow-rose-400/60")} />
            {chatSavesToDb ? "Vault" : "Local"}
          </button>
          <button className={iconButtonClass} title="Clear chat" type="button" onClick={onClearChat} disabled={chatSaving || !messages.length}>
            {chatSaving ? <Loader2 className="animate-spin" size={18} /> : <Trash2 size={18} />}
          </button>
        </div>
      </div>

      <div ref={chatScrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto py-3 pr-1" onScroll={onChatScroll}>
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
            const mine = message.authorEmail && viewer?.email && message.authorEmail === viewer.email;

            return (
              <div key={message.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                <div className={cn("max-w-[88%] rounded-lg border px-3 py-2", mine ? theme.panelStrong : theme.chip)}>
                  <div className="mb-1 flex items-center justify-between gap-3">
                    <span className="truncate text-xs font-bold">{message.authorName}</span>
                    <span className={cn("text-[11px]", theme.textMuted)}>
                      {new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                  <p className="break-words text-sm leading-6">{message.text}</p>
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
              disabled={chatSaving}
              title={`Send ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>

        <form className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-2" onSubmit={onSendMessage}>
          <button className={iconButtonClass} title="Emoji picker" type="button" onClick={() => onEmojiOpenChange(!emojiOpen)}>
            <Sparkles size={18} />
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

