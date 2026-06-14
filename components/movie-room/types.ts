export type PresenceUser = {
  id: string;
  name: string;
  email?: string | null;
  avatarUrl?: string | null;
};

export type TypingUser = {
  userId: string;
  name: string;
  avatarUrl?: string | null;
};

export type ScreenEmoji = {
  id: string;
  emoji: string;
  left: number;
  top: number;
  startLeft?: number;
  startTop?: number;
  variant?: "projectile" | "fragment";
  animation?: "explode" | "zigzag" | "fountain" | "spiral" | "meteor" | "rain" | "sides" | "nova";
  delay: number;
  duration: number;
  size: number;
  drift: number;
  spin: number;
};

export type EphemeralMediaMessage = {
  id: string;
  authorName: string;
  authorEmail: string | null;
  fileName: string;
  mimeType: string;
  size: number;
  dataUrl: string;
  createdAt: string;
  deliveryStatus?: "preparing" | "sending" | "sent";
  reactions?: Array<{ id: string; emoji: string; authorName: string; authorEmail: string | null; createdAt: string }>;
};

export type PendingRoomMessage = {
  id: string;
  authorName: string;
  authorEmail: string | null;
  text: string;
  createdAt: string;
  reactions: [];
  deliveryStatus: "sending" | "failed";
};
