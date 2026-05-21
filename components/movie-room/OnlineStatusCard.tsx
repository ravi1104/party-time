"use client";

import type { PresenceUser } from "./types";

interface UserProfileCardProps {
  user: PresenceUser;
  color: { dot: string; glow: string; bg: string; border: string };
}

export default function UserProfileCard({ user, color }: UserProfileCardProps) {
  return (
    <div
      className="inline-flex min-w-0 shrink items-center gap-3 rounded-3xl px-4 py-3 transition"
      style={{
        backgroundColor: color.bg,
        borderLeft: `2px solid ${color.border}`,
        boxShadow: `
          rgba(0, 0, 0, 0.17) 0px -23px 25px 0px inset,
          rgba(0, 0, 0, 0.15) 0px -36px 30px 0px inset,
          rgba(0, 0, 0, 0.1) 0px -79px 40px 0px inset,
          rgba(0, 0, 0, 0.06) 0px 2px 1px,
          rgba(0, 0, 0, 0.09) 0px 4px 2px,
          rgba(0, 0, 0, 0.09) 0px 8px 4px,
          rgba(0, 0, 0, 0.09) 0px 16px 8px,
          rgba(0, 0, 0, 0.09) 0px 32px 16px
        `,
      }}
    >
      <div className="relative flex shrink-0 items-center justify-center">
        {user.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className="h-7 w-7 rounded-full border-2 object-cover"
            src={user.avatarUrl}
            alt={user.name}
            style={{ display: "block", width: 28, height: 28, objectFit: "cover", borderColor: color.dot }}
          />
        ) : (
          <>
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: color.dot, boxShadow: `0 0 8px ${color.glow}` }}
            />
            <span
              className="absolute h-4 w-4 rounded-full"
              style={{ border: `1px solid ${color.dot}`, opacity: 0.5 }}
            />
          </>
        )}
      </div>
      <span className="max-w-28 truncate text-sm font-semibold">{user.name}</span>
    </div>
  );
}
