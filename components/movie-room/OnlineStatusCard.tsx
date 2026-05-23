"use client";

import type { PresenceUser } from "./types";

interface UserProfileCardProps {
  user: PresenceUser;
  color: {
    dot: string;
    bg: string;
    border: string;
  };
}

export default function UserProfileCard({
  user,
  color,
}: UserProfileCardProps) {
  return (
    <div
      className="flex items-center gap-3 rounded-2xl px-3 py-2 transition-all"
      style={{
        backgroundColor: color.bg,
        border: `1px solid ${color.border}`,
      }}
    >
      {user.avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={user.avatarUrl}
          alt={user.name}
          className="h-9 w-9 rounded-full object-cover"
        />
      ) : (
        <div
          className="flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold text-white"
          style={{ backgroundColor: color.dot }}
        >
          {user.name?.charAt(0).toUpperCase()}
        </div>
      )}

      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-white">
          {user.name}
        </p>
      </div>
    </div>
  );
}