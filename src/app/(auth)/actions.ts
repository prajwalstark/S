"use server";

import { redirect } from "next/navigation";
import { publicEnv } from "@/lib/env";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { forgotSchema, newPasswordSchema, signInSchema, signUpSchema, type ForgotInput, type NewPasswordInput, type SignInInput, type SignUpInput } from "@/lib/validation/auth";
import { fail, ok, parse, safeNext, type ActionResult } from "@/server/actions";
import { audit } from "@/server/audit";
import { isServiceRoleConfigured, serverEnv } from "@/server/env";
import { checkRateLimit, recordAttempt, retryMessage } from "@/server/rate-limit";
import { getRequestMeta } from "@/server/request";

const GENERIC_SIGNIN_ERROR = "That sign-in didn't work. Check your details and try again.";

/** Looks up the Auth email behind a username (guest accounts sign in by username). */
async function emailForUsername(username: string) {
  if (!isServiceRoleConfigured()) return null;
  const { data } = await getSupabaseAdmin().from("profiles").select("email").eq("username", username.toLowerCase()).maybeSingle<{ email: string | null }>();
  return data?.email ?? null;
}

export async function signInAction(input: SignInInput): Promise<ActionResult> {
  const parsed = parse(signInSchema, input);
  if (!parsed.ok) return parsed.result;
  const { mode, identifier, password, next } = parsed.data;
  const { ip } = await getRequestMeta();
  const scope = mode === "username" ? "guest" : "user";

  const limit = await checkRateLimit(identifier, ip, scope);
  if (!limit.allowed) return fail(retryMessage(limit.retry_after_seconds));

  const email = mode === "email" ? identifier : await emailForUsername(identifier);
  if (!email) {
    await recordAttempt(identifier, ip, scope, false);
    return fail(GENERIC_SIGNIN_ERROR);
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    await recordAttempt(identifier, ip, scope, false);
    const banned = error?.code === "user_banned";
    return fail(banned ? "This account has been deactivated. Please contact your organizer." : GENERIC_SIGNIN_ERROR);
  }
  await recordAttempt(identifier, ip, scope, true);

  const { data: profile } = await supabase
    .from("profiles")
    .select("status, must_change_password")
    .eq("id", data.user.id)
    .maybeSingle<{ status: string; must_change_password: boolean }>();
  if (!profile || profile.status !== "active") {
    await supabase.auth.signOut();
    return fail("This account has been deactivated. Please contact your organizer.");
  }

  const target = safeNext(next);
  redirect(profile.must_change_password ? `/change-password?next=${encodeURIComponent(target)}` : target);
}

export async function signUpAction(input: SignUpInput): Promise<ActionResult<{ confirmEmail: boolean }>> {
  const parsed = parse(signUpSchema, input);
  if (!parsed.ok) return parsed.result;
  const { fullName, email, password, next } = parsed.data;
  if (email.endsWith(`@${serverEnv.guestEmailDomain}`)) return fail("Please use a real email address.", { email: "Please use a real email address." });

  const { ip } = await getRequestMeta();
  const limit = await checkRateLimit(`signup:${ip ?? "unknown"}`, ip, "user");
  if (!limit.allowed) return fail(retryMessage(limit.retry_after_seconds));
  await recordAttempt(`signup:${ip ?? "unknown"}`, ip, "user", false); // counts sign-ups per IP

  const target = safeNext(next);
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: `${publicEnv.siteUrl}/auth/confirm?next=${encodeURIComponent(target)}`,
    },
  });
  if (error) {
    if (error.code === "weak_password") return fail("Please choose a stronger password.", { password: "Please choose a stronger password." });
    if (error.code === "over_email_send_rate_limit") return fail("Too many emails were sent recently. Please try again shortly.");
    // Don't reveal whether the address is already registered.
    return ok({ confirmEmail: true }, "Check your inbox to confirm your email.");
  }
  if (data.session) redirect(target);
  return ok({ confirmEmail: true }, "Check your inbox to confirm your email.");
}

export async function forgotPasswordAction(input: ForgotInput): Promise<ActionResult> {
  const parsed = parse(forgotSchema, input);
  if (!parsed.ok) return parsed.result;
  const { identifier } = parsed.data;
  const { ip } = await getRequestMeta();

  const limit = await checkRateLimit(`reset:${identifier}`, ip, "reset");
  if (!limit.allowed) return fail(retryMessage(limit.retry_after_seconds));
  await recordAttempt(`reset:${identifier}`, ip, "reset", false);

  const genericMessage = "If an account matches, a reset link is on its way. Guest accounts without an email can ask their organizer for a new temporary password.";
  const email = identifier.includes("@") ? identifier : await emailForUsername(identifier);
  if (!email || email.endsWith(`@${serverEnv.guestEmailDomain}`)) return ok(undefined, genericMessage);

  const supabase = await createSupabaseServerClient();
  await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${publicEnv.siteUrl}/auth/confirm?next=/reset-password` });

  if (isServiceRoleConfigured()) {
    const { data: profile } = await getSupabaseAdmin().from("profiles").select("id").eq("email", email).maybeSingle<{ id: string }>();
    if (profile) await audit({ actorId: profile.id, action: "auth.password_reset_requested", entityType: "profile", entityId: profile.id });
  }
  return ok(undefined, genericMessage);
}

/** Sets a new password for the signed-in user (recovery link or forced temporary-password change). */
export async function setNewPasswordAction(input: NewPasswordInput): Promise<ActionResult> {
  const parsed = parse(newPasswordSchema, input);
  if (!parsed.ok) return parsed.result;
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail("Your session has expired. Please sign in again.");

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") return fail("Choose a password different from your current one.", { password: "Choose a different password." });
    if (error.code === "weak_password") return fail("Please choose a stronger password.", { password: "Please choose a stronger password." });
    if (error.code === "reauthentication_needed") return fail("For your security, please sign in again before changing your password.");
    return fail("We couldn't update your password. Please try again.");
  }

  // The flag is not user-writable (RLS + column grants); clear it server-side.
  if (isServiceRoleConfigured()) {
    await getSupabaseAdmin().from("profiles").update({ must_change_password: false }).eq("id", user.id);
  }
  await audit({ actorId: user.id, action: "auth.password_changed", entityType: "profile", entityId: user.id });
  redirect(safeNext(parsed.data.next));
}
