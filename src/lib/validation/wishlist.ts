import { z } from "zod";

const optionalText = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters.`).optional().or(z.literal(""));

export const SIZE_KEYS = ["top", "bottom", "dress", "shoe", "ring", "hat", "gloves", "other"] as const;

export const wishlistDetailsSchema = z.object({
  headline: optionalText(160),
  interests: z.array(z.string().trim().min(1).max(40)).max(30, "Up to 30 interests."),
  favoriteColors: optionalText(200),
  dislikes: optionalText(1000),
  allergies: optionalText(500),
  notes: optionalText(2000),
  sizes: z.object(Object.fromEntries(SIZE_KEYS.map((k) => [k, z.string().trim().max(40).optional()])) as Record<(typeof SIZE_KEYS)[number], z.ZodOptional<z.ZodString>>),
});
export type WishlistDetailsInput = z.input<typeof wishlistDetailsSchema>;

export const wishlistItemSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(1, "Give your wish a name.").max(140),
  description: optionalText(1000),
  url: z
    .string()
    .trim()
    .max(2048)
    .refine((v) => !v || /^https?:\/\/[^\s]+\.[^\s]+/i.test(v), "Use a full link starting with https://")
    .optional()
    .or(z.literal("")),
  imagePath: z.string().max(512).nullable().optional(),
  priority: z.union([z.literal(1), z.literal(2), z.literal(3)]),
});
export type WishlistItemInput = z.input<typeof wishlistItemSchema>;

export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
