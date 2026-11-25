import { z } from "zod";

export const usernameSchema = z
  .string()
  .trim()
  .min(2, "Username must be at least 2 characters.")
  .max(30, "Username must be at most 30 characters.");

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Enter a valid email address.")
  .max(255);

// Preserve exact password characters — never trim passwords.
export const registerPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .max(128, "Password must be at most 128 characters.");

export const loginPasswordSchema = z
  .string()
  .min(1, "Password is required.")
  .max(128);

export const registerSchema = z.object({
  username: usernameSchema,
  email: emailSchema,
  password: registerPasswordSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: loginPasswordSchema,
});

export const googleUserInfoSchema = z.object({
  sub: z.string().min(1),
  email: z.string().trim().toLowerCase().email().max(255),
  email_verified: z.union([z.literal(true), z.literal("true")]),
  name: z
    .string()
    .nullable()
    .optional()
    .transform((value) => {
      const trimmed = value?.trim();
      return trimmed && trimmed.length > 0 ? trimmed : undefined;
    }),
  picture: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined)),
});

export type RegisterSchemaInput = z.infer<typeof registerSchema>;
export type LoginSchemaInput = z.infer<typeof loginSchema>;
export type GoogleUserInfo = z.infer<typeof googleUserInfoSchema>;
