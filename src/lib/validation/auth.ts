import { z } from "zod";
import { emailSchema, nameSchema, passwordSchema, usernameSchema } from "./common";

const password = z.string().min(1, "Enter your password.").max(128);

export const signInSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("email"), identifier: emailSchema, password, next: z.string().optional() }),
  z.object({ mode: z.literal("username"), identifier: usernameSchema, password, next: z.string().optional() }),
]);
export type SignInInput = z.input<typeof signInSchema>;

export const signUpSchema = z
  .object({
    fullName: nameSchema,
    email: emailSchema,
    password: passwordSchema,
    confirm: z.string(),
    next: z.string().optional(),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords don't match." });
export type SignUpInput = z.input<typeof signUpSchema>;

export const forgotSchema = z.object({
  identifier: z.string().trim().toLowerCase().min(3, "Enter your email or username.").max(254),
});
export type ForgotInput = z.input<typeof forgotSchema>;

export const newPasswordSchema = z
  .object({ password: passwordSchema, confirm: z.string(), next: z.string().optional() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords don't match." });
export type NewPasswordInput = z.input<typeof newPasswordSchema>;

export const adminSignInSchema = z.object({
  identifier: z.string().trim().toLowerCase().min(3, "Enter your email or username.").max(254),
  password,
  next: z.string().optional(),
});
export type AdminSignInInput = z.input<typeof adminSignInSchema>;
