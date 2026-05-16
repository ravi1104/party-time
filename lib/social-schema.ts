import { z } from "zod";

export const socialKindSchema = z.enum(["memory", "song", "video"]);

export const knownFamilySchema = z.object({
  id: z.string().min(1),
  familyName: z.string().min(2),
  city: z.string().min(2),
  memberCount: z.number().int().nonnegative(),
  vibe: z.string().min(2),
  sharedMoment: z.string().min(2),
  connectedSince: z.string().min(2),
});

export const socialPostSchema = z.object({
  id: z.string().min(1),
  kind: socialKindSchema,
  authorName: z.string().min(2),
  authorEmail: z.email(),
  familyName: z.string().min(2),
  title: z.string().min(2),
  message: z.string().min(2),
  accent: z.string().min(4),
  reactions: z.number().int().nonnegative(),
  live: z.boolean(),
  createdAt: z.string().datetime(),
});

export const createSocialPostSchema = z.object({
  kind: socialKindSchema,
  title: z
    .string()
    .trim()
    .min(2, "Title must be at least 2 characters.")
    .max(80, "Title must be 80 characters or fewer."),
  message: z
    .string()
    .trim()
    .min(2, "Message must be at least 2 characters.")
    .max(240, "Message must be 240 characters or fewer."),
  authorName: z.string().trim().min(2),
  authorEmail: z.email(),
  familyName: z.string().trim().min(2),
  city: z.string().trim().min(2),
});

export type SocialKind = z.infer<typeof socialKindSchema>;
export type KnownFamily = z.infer<typeof knownFamilySchema>;
export type SocialPost = z.infer<typeof socialPostSchema>;
export type CreateSocialPostInput = z.infer<typeof createSocialPostSchema>;

export interface PresenceSummary {
  totalOnline: number;
  uniqueFamiliesOnline: number;
  onlineFamilies: string[];
}

export interface SocialSnapshot {
  families: KnownFamily[];
  posts: SocialPost[];
}
