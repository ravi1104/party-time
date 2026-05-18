import { z } from "zod";

export const userProfileSchema = z.object({
  email: z.string().email(),
  displayName: z.string().trim().max(40).nullable().default(null),
  decoratorEmoji: z.string().trim().max(8).nullable().default(null),
  avatarUrl: z.string().min(1).nullable().default(null),
  updatedAt: z.string().datetime(),
});

export const upsertUserProfileSchema = z.object({
  displayName: z.string().trim().max(40).nullable().optional(),
  decoratorEmoji: z.string().trim().max(8).nullable().optional(),
  avatarUrl: z.string().min(1).nullable().optional(),
});

export type UserProfile = z.infer<typeof userProfileSchema>;
export type UpsertUserProfileInput = z.infer<typeof upsertUserProfileSchema>;
