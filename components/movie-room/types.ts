export type PresenceUser = {
  id: string;
  name: string;
};

export type ScreenEmoji = {
  id: string;
  emoji: string;
  left: number;
  top: number;
  startLeft?: number;
  startTop?: number;
  variant?: "projectile" | "fragment";
  animation?: "explode" | "zigzag" | "fountain" | "spiral" | "meteor";
  delay: number;
  duration: number;
  size: number;
  drift: number;
  spin: number;
};
