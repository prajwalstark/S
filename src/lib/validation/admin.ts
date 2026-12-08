import { z } from "zod";
import { emailSchema, nameSchema, passwordSchema, usernameSchema, uuidSchema } from "./common";

export const ACCOUNT_TYPES = ["admin", "participant", "guest"] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];
export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = { admin: "Administrator", participant: "Regular user", guest: "Guest" };

const optionalEmail = z.union([emailSchema, z.literal("")]).optional();
const optionalReason = z.string().trim().max(500).optional().or(z.literal(""));

export const createAccountSchema = z
  .object({
    fullName: nameSchema,
    username: usernameSchema,
    email: optionalEmail,
    tempPassword: passwordSchema,
    accountType: z.enum(ACCOUNT_TYPES),
    eventId: z.union([uuidSchema, z.literal("")]).optional(),
    status: z.enum(["active", "deactivated"]),
  })
  .refine((v) => v.accountType === "guest" || Boolean(v.email), {
    path: ["email"],
    message: "Administrators and regular users need an email address (for password recovery and MFA).",
  });
export type CreateAccountInput = z.input<typeof createAccountSchema>;

export const updateAccountSchema = z.object({
  userId: uuidSchema,
  fullName: nameSchema,
  username: z.union([usernameSchema, z.literal("")]).optional(),
  email: optionalEmail,
  reason: optionalReason,
});
export type UpdateAccountInput = z.input<typeof updateAccountSchema>;

export const resetPasswordSchema = z.object({
  userId: uuidSchema,
  tempPassword: passwordSchema,
  reason: optionalReason,
});
export type ResetPasswordInput = z.input<typeof resetPasswordSchema>;

export const adminMfaCodeSchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code from your authenticator app."),
  next: z.string().optional(),
});
export type AdminMfaCodeInput = z.input<typeof adminMfaCodeSchema>;

export const assignmentChangeSchema = z.object({
  eventId: uuidSchema,
  mapping: z.array(z.object({ giver: uuidSchema, receiver: uuidSchema })).min(3).max(200),
  reason: z.string().trim().min(3, "Please record a reason (3+ characters).").max(500),
  publish: z.boolean(),
  notify: z.boolean().default(false),
});
export type AssignmentChangeInput = z.input<typeof assignmentChangeSchema>;

/** Readable, unambiguous temporary password that satisfies the password rules. */
export function generateTempPassword(length = 14) {
  const alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  let out = "";
  for (const b of bytes) out += alphabet[b % alphabet.length];
  // Guarantee at least one letter and one digit.
  if (!/\d/.test(out)) out = out.slice(0, -1) + String(bytes[0] % 8 + 2);
  if (!/[a-z]/i.test(out)) out = "k" + out.slice(1);
  return out.replace(/(.{4})(?=.)/g, "$1-").slice(0, length + Math.floor((length - 1) / 4));
}
