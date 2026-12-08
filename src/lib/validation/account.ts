import { z } from "zod";
import { nameSchema } from "./common";

export const profileSchema = z.object({
  fullName: nameSchema,
  bio: z.string().trim().max(280, "Keep it under 280 characters.").optional().or(z.literal("")),
});
export type ProfileInput = z.input<typeof profileSchema>;
