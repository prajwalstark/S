import { z } from "zod";

export const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email address.").max(254);

export const passwordSchema = z
  .string()
  .min(10, "Use at least 10 characters.")
  .max(128, "Use at most 128 characters.")
  .refine((v) => /[a-z]/i.test(v) && /\d/.test(v), "Mix letters and at least one number.");

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9._-]{2,31}$/, "3–32 characters: letters, numbers, dots, dashes or underscores.");

export const nameSchema = z.string().trim().min(1, "Required.").max(80, "Keep it under 80 characters.");

export const reasonSchema = z.string().trim().min(3, "Please give a short reason (3+ characters).").max(500);

export const uuidSchema = z.string().uuid();
