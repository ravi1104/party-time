import { z } from "zod";

export const ageGroupSchema = z.enum(["kids", "young-adult", "guardian"]);

export const signInSchema = z.object({
  username: z
    .string()
    .trim()
    .min(2, "Username must be at least 2 characters.")
    .max(32, "Username must be 32 characters or fewer."),
  password: z
    .string()
    .trim()
    .min(6, "Password must be at least 6 characters.")
    .max(72, "Password must be 72 characters or fewer."),
});

export const registerSchema = signInSchema.extend({
    email: z.string().trim().email("Email must be valid.").max(120),
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters.")
      .max(60, "Name must be 60 characters or fewer."),
    city: z
      .string()
      .trim()
      .max(60)
      .optional()
      .default(""),
    ageGroup: ageGroupSchema.optional().default("young-adult"),
    guardianEmail: z
      .string()
      .trim()
      .email("Guardian email must be valid.")
      .nullable()
      .optional()
      .default(null),
  })
  .superRefine((value, ctx) => {
    if (value.ageGroup === "kids" && !value.guardianEmail) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["guardianEmail"],
        message: "Kids accounts need a guardian email.",
      });
    }

    if (value.guardianEmail && !z.email().safeParse(value.guardianEmail).success) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["guardianEmail"],
        message: "Guardian email must be valid.",
      });
    }

    // No account email field for username-based accounts; skip this check.
  });

export const storedUserSchema = z.object({
  id: z.string().min(1),
  username: z.string().trim().min(2).max(32),
  name: z.string().min(2),
  email: z.email(),
  city: z.string().max(60).optional().default(""),
  ageGroup: ageGroupSchema.optional().default("young-adult"),
  role: z.enum(["student", "member", "guardian"]).default("member"),
  guardianEmail: z.string().email().nullable().optional().default(null),
  // Only present in the in-memory dev fallback; Firebase Auth handles passwords in production.
  passwordHash: z.string().min(20).optional(),
  createdAt: z.string().datetime(),
});

export const userStoreSchema = z.object({
  users: z.array(storedUserSchema),
});

export type AppAgeGroup = z.infer<typeof ageGroupSchema>;
export type AppRole = z.infer<typeof storedUserSchema>["role"];
export type RegisterInput = z.infer<typeof registerSchema>;
export type StoredUser = z.infer<typeof storedUserSchema>;
