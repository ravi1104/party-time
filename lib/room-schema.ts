import { z } from "zod";

export const roomThemeSchema = z.enum(["midnight", "sunset", "forest", "studio", "custom"]).catch("midnight");

export const roomButtonColorSchema = z
  .enum(["cyan", "amber", "lime", "pink", "emerald", "sky", "custom"])
  .nullable()
  .default(null);

export const roomMessageReactionSchema = z.object({
  id: z.string().min(1),
  emoji: z.string().trim().min(1).max(16),
  authorName: z.string().min(1),
  authorEmail: z.string().nullable(),
  createdAt: z.string().datetime(),
});

export const roomMessageSchema = z.object({
  id: z.string().min(1),
  authorName: z.string().min(1),
  authorEmail: z.string().nullable(),
  text: z.string().min(1).max(500),
  createdAt: z.string().datetime(),
  reactions: z.array(roomMessageReactionSchema).max(20).default([]),
});

export const roomTemporaryItemSchema = z.discriminatedUnion("kind", [
  z.object({
    id: z.string().min(1),
    kind: z.literal("media"),
    authorName: z.string().min(1),
    authorEmail: z.string().nullable(),
    fileName: z.string().min(1).max(180),
    mimeType: z.string().min(1).max(120),
    size: z.number().int().positive().max(100 * 1024 * 1024),
    dataUrl: z.string().min(1),
    createdAt: z.string().datetime(),
    reactions: z.array(roomMessageReactionSchema).max(20).default([]),
  }),
  z.object({
    id: z.string().min(1),
    kind: z.literal("emoji"),
    authorName: z.string().min(1),
    authorEmail: z.string().nullable(),
    emoji: z.string().trim().min(1).max(16),
    createdAt: z.string().datetime(),
  }),
]);

export const roomPlaylistTrackSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(80),
  url: z.string().min(1).max(500),
  videoId: z.string().min(1),
});

export const roomPlaylistSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(40),
  tracks: z.array(roomPlaylistTrackSchema).max(80).default([]),
});

export const roomHistoryItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(120),
  url: z.string().min(1).max(500),
  videoId: z.string().min(1),
  playedAt: z.string().datetime(),
});

export const roomMemberSchema = z.object({
  userId: z.string().min(1),
  email: z.string().nullable().default(null),
  name: z.string().min(1),
  joinedAt: z.string().datetime(),
  role: z.enum(["owner", "member"]).default("member"),
});

export const roomPendingRequestSchema = z.object({
  requestId: z.string().min(1),
  userId: z.string().min(1),
  email: z.string().nullable().default(null),
  name: z.string().min(1),
  requestedAt: z.string().datetime(),
});

const colorOrGradientSchema = z.string().refine(
  (v) => /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(v) || /^(linear|radial)-gradient\(/.test(v),
  { message: "Must be a hex color or CSS gradient" }
);

export const roomDetailsSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(2).max(44),
  theme: roomThemeSchema,
  buttonColor: roomButtonColorSchema,
  youtubeUrl: z.string(),
  youtubeVideoId: z.string(),
  isPlaying: z.boolean(),
  positionSeconds: z.number().finite().nonnegative(),
  volume: z.number().finite().min(0).max(100).default(70),
  playlists: z.array(roomPlaylistSchema).max(24).default([]),
  youtubeHistory: z.array(roomHistoryItemSchema).max(60).default([]),
  activePlaylistId: z.string().nullable().default(null),
  activeTrackIndex: z.number().int().nonnegative().nullable().default(null),
  ownerId: z.string().default(""),
  ownerName: z.string().default(""),
  members: z.array(roomMemberSchema).default([]),
  pendingRequests: z.array(roomPendingRequestSchema).default([]),
  memberIds: z.array(z.string()).default([]),
  revision: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  updatedByName: z.string().nullable(),
  updatedByEmail: z.string().nullable(),
  temporaryItemsRevision: z.number().int().nonnegative().default(0),
  messages: z.array(roomMessageSchema).default([]),
  temporaryItems: z.array(roomTemporaryItemSchema).default([]),
  backgroundImages: z.array(z.string().min(1)).max(10).default([]),
  activeBackgroundUrl: z.string().nullable().default(null),
  chatBackgroundImages: z.array(z.string().min(1)).max(5).default([]),
  activeChatBackgroundUrl: z.string().nullable().default(null),
  customColor: colorOrGradientSchema.nullable().default(null),
  customThemeColor: colorOrGradientSchema.nullable().default(null),
});

export const updateRoomDetailsSchema = z
  .object({
    name: z.string().trim().min(2, "Room name needs at least 2 characters.").max(44).optional(),
    theme: roomThemeSchema.optional(),
    buttonColor: roomButtonColorSchema.optional(),
    customColor: colorOrGradientSchema.nullable().optional(),
    customThemeColor: colorOrGradientSchema.nullable().optional(),
    youtubeUrl: z.string().trim().max(500).optional(),
    isPlaying: z.boolean().optional(),
    positionSeconds: z.number().finite().min(0).max(86400).optional(),
    volume: z.number().finite().min(0).max(100).optional(),
    playlists: z.array(roomPlaylistSchema).max(24).optional(),
    youtubeHistory: z.array(roomHistoryItemSchema).max(60).optional(),
    activePlaylistId: z.string().nullable().optional(),
    activeTrackIndex: z.number().int().nonnegative().nullable().optional(),
    activeBackgroundUrl: z.string().nullable().optional(),
    activeChatBackgroundUrl: z.string().nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one room setting is required.",
  });

export const createRoomMessageSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Message cannot be empty.")
    .max(500, "Message must be 500 characters or fewer."),
});

export const createRoomMessageReactionSchema = z.object({
  messageId: z.string().min(1),
  emoji: z.string().trim().min(1, "Reaction cannot be empty.").max(16, "Reaction is too long."),
  remove: z.boolean().optional().default(false),
});

export const createRoomTemporaryItemReactionSchema = z.object({
  itemId: z.string().min(1),
  emoji: z.string().trim().min(1, "Reaction cannot be empty.").max(16, "Reaction is too long."),
  remove: z.boolean().optional().default(false),
});

export const createRoomTemporaryMediaSchema = z.object({
  kind: z.literal("media"),
  fileName: z.string().trim().min(1).max(180),
  mimeType: z.string().trim().min(1).max(120),
  size: z.number().int().positive().max(100 * 1024 * 1024),
  dataUrl: z.string().min(1),
});

export const createRoomTemporaryEmojiSchema = z.object({
  kind: z.literal("emoji"),
  emoji: z.string().trim().min(1).max(16),
});

export const createRoomTemporaryItemSchema = z.discriminatedUnion("kind", [
  createRoomTemporaryMediaSchema,
  createRoomTemporaryEmojiSchema,
]);

export const createRoomSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Room name needs at least 2 characters.")
    .max(44, "Room name must be 44 characters or fewer."),
  id: z
    .string()
    .trim()
    .max(48, "Room id must be 48 characters or fewer.")
    .optional()
    .transform((value) => value || ""),
});

export type RoomMember = z.infer<typeof roomMemberSchema>;
export type RoomPendingRequest = z.infer<typeof roomPendingRequestSchema>;
export type RoomTheme = z.infer<typeof roomThemeSchema>;
export type RoomButtonColor = z.infer<typeof roomButtonColorSchema>;
export type RoomMessageReaction = z.infer<typeof roomMessageReactionSchema>;
export type RoomMessage = z.infer<typeof roomMessageSchema>;
export type RoomTemporaryItem = z.infer<typeof roomTemporaryItemSchema>;
export type RoomPlaylist = z.infer<typeof roomPlaylistSchema>;
export type RoomPlaylistTrack = z.infer<typeof roomPlaylistTrackSchema>;
export type RoomHistoryItem = z.infer<typeof roomHistoryItemSchema>;
export type RoomDetails = z.infer<typeof roomDetailsSchema>;
export type UpdateRoomDetailsInput = z.infer<typeof updateRoomDetailsSchema>;
export type CreateRoomMessageInput = z.infer<typeof createRoomMessageSchema>;
export type CreateRoomMessageReactionInput = z.infer<typeof createRoomMessageReactionSchema>;
export type CreateRoomTemporaryItemInput = z.infer<typeof createRoomTemporaryItemSchema>;
export type CreateRoomTemporaryItemReactionInput = z.infer<typeof createRoomTemporaryItemReactionSchema>;
export type CreateRoomInput = z.infer<typeof createRoomSchema>;
