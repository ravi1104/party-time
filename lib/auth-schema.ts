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
    .min(1, "Password must be entered.")
    .max(72, "Password must be 72 characters or fewer."),
});

export const registerSchema = signInSchema.extend({
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters.")
      .max(60, "Name must be 60 characters or fewer."),
    city: z
      .string()
      .trim()
      .min(2, "City must be at least 2 characters.")
      .max(60, "City must be 60 characters or fewer."),
    ageGroup: ageGroupSchema,
    guardianEmail: z
      .string()
      .trim()
      .optional()
      .transform((value) => (value ? value.toLowerCase() : "")),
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
  city: z.string().min(2),
  ageGroup: ageGroupSchema,
  role: z.enum(["student", "member", "guardian"]),
  guardianEmail: z.string().email().nullable(),
  passwordHash: z.string().min(20),
  createdAt: z.string().datetime(),
});

export const userStoreSchema = z.object({
  users: z.array(storedUserSchema),
});

export type AppAgeGroup = z.infer<typeof ageGroupSchema>;
export type AppRole = z.infer<typeof storedUserSchema>["role"];
export type RegisterInput = z.infer<typeof registerSchema>;
export type StoredUser = z.infer<typeof storedUserSchema>;
