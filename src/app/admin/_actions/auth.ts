"use server";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { adminMfaCodeSchema, type AdminMfaCodeInput } from "@/lib/validation/admin";
import { adminSignInSchema, type AdminSignInInput } from "@/lib/validation/auth";
import { fail, guarded, ok, parse, safeNext, type ActionResult } from "@/server/actions";
import { audit } from "@/server/audit";
import { assertAdmin } from "@/server/auth";
import { isServiceRoleConfigured } from "@/server/env";
import { emailForUsername } from "@/server/identity";
import { checkRateLimit, recordAttempt, retryMessage } from "@/server/rate-limit";
import { getRequestMeta } from "@/server/request";

/** Same message for every failure, so the form never reveals who is an administrator. */
const DENIED = "Those credentials can't be used here.";

/**
 * Administrator sign-in. Rate limited (fails closed), audited, and — when the
 * account has an authenticator — completed only after a TOTP challenge.
 */
export async function adminSignInAction(input: AdminSignInInput): Promise<ActionResult<{ step: "mfa" }>> {
  const parsed = parse(adminSignInSchema, input);
  if (!parsed.ok) return parsed.result;
  if (!isServiceRoleConfigured()) return fail("Administrator sign-in is unavailable until the server is fully configured.");
  const { identifier, password, next } = parsed.data;
  const { ip } = await getRequestMeta();

  const limit = await checkRateLimit(identifier, ip, "admin");
  if (!limit.allowed) {
    await audit({ actorId: null, action: "admin.login_throttled", entityType: "auth", details: { identifier } });
    return fail(retryMessage(limit.retry_after_seconds));
  }

  const email = identifier.includes("@") ? identifier : await emailForUsername(identifier);
  const supabase = await createSupabaseServerClient();
  const { data, error } = email ? await supabase.auth.signInWithPassword({ email, password }) : { data: { user: null }, error: true };
  if (error || !data.user) {
    await recordAttempt(identifier, ip, "admin", false);
    await audit({ actorId: null, action: "admin.login_failed", entityType: "auth", details: { identifier } });
    return fail(DENIED);
  }

  const userId = data.user.id;
  const [{ data: role }, { data: profile }] = await Promise.all([
    supabase.from("user_roles").select("role").eq("user_id", userId).maybeSingle<{ role: string }>(),
    supabase.from("profiles").select("status, must_change_password").eq("id", userId).maybeSingle<{ status: string; must_change_password: boolean }>(),
  ]);
  if (role?.role !== "admin" || profile?.status !== "active") {
    await supabase.auth.signOut();
    await recordAttempt(identifier, ip, "admin", false);
    await audit({ actorId: userId, action: "admin.login_denied", entityType: "auth", details: { identifier } });
    return fail(DENIED);
  }
  await recordAttempt(identifier, ip, "admin", true);

  const { data: factors } = await supabase.auth.mfa.listFactors();
  if (factors?.totp?.some((f) => f.status === "verified")) return ok({ step: "mfa" as const });

  await audit({ actorId: userId, action: "admin.login", entityType: "auth", entityId: userId, details: { mfa: false } });
  const target = safeNext(next, "/admin");
  redirect(profile.must_change_password ? `/change-password?next=${encodeURIComponent(target)}` : target);
}

/** Second step: verifies a TOTP code and upgrades the session to aal2. */
export async function adminVerifyMfaAction(input: AdminMfaCodeInput): Promise<ActionResult> {
  const parsed = parse(adminMfaCodeSchema, input);
  if (!parsed.ok) return parsed.result;
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail("Your session expired. Please sign in again.");

  const { ip } = await getRequestMeta();
  const key = `mfa:${user.id}`;
  const limit = await checkRateLimit(key, ip, "admin");
  if (!limit.allowed) return fail(retryMessage(limit.retry_after_seconds));

  const { data: factors } = await supabase.auth.mfa.listFactors();
  const factor = factors?.totp?.find((f) => f.status === "verified");
  if (!factor) return fail("No authenticator is set up for this account.");

  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: parsed.data.code });
  if (error) {
    await recordAttempt(key, ip, "admin", false);
    await audit({ actorId: user.id, action: "admin.mfa_failed", entityType: "auth", entityId: user.id });
    return fail("That code didn't work. Check your authenticator and try again.", { code: "Invalid or expired code." });
  }
  await recordAttempt(key, ip, "admin", true);
  await audit({ actorId: user.id, action: "admin.login", entityType: "auth", entityId: user.id, details: { mfa: true } });
  redirect(safeNext(parsed.data.next, "/admin"));
}

/* ─────────────────────────── MFA management (Settings) ─────────────────────────── */

export async function startMfaEnrollmentAction(): Promise<ActionResult<{ factorId: string; qr: string; secret: string }>> {
  return guarded(async () => {
    await assertAdmin();
    const supabase = await createSupabaseServerClient();
    // Drop abandoned, never-verified enrollments first.
    const { data: factors } = await supabase.auth.mfa.listFactors();
    for (const f of factors?.all ?? []) {
      if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `Authenticator ${new Date().toISOString().slice(0, 16)}` });
    if (error || !data) return fail("Couldn't start two-factor setup. Is MFA enabled for this Supabase project?");
    return ok({ factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  });
}

export async function confirmMfaEnrollmentAction(factorId: string, code: string): Promise<ActionResult> {
  return guarded(async () => {
    const admin = await assertAdmin();
    if (!/^\d{6}$/.test(code.trim())) return fail("Enter the 6-digit code.", { code: "Enter the 6-digit code." });
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
    if (error) return fail("That code didn't match. Try the newest code from your app.", { code: "Invalid code." });
    await audit({ actorId: admin.id, action: "admin.mfa_enrolled", entityType: "auth", entityId: admin.id });
    return ok(undefined, "Two-factor authentication is on. You'll be asked for a code at every admin sign-in.");
  });
}

export async function removeMfaFactorAction(factorId: string): Promise<ActionResult> {
  return guarded(async () => {
    const admin = await assertAdmin(); // requires aal2 when a factor exists
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.mfa.unenroll({ factorId });
    if (error) return fail("Couldn't remove that authenticator. Sign in again with your code and retry.");
    await audit({ actorId: admin.id, action: "admin.mfa_removed", entityType: "auth", entityId: admin.id });
    return ok(undefined, "Authenticator removed.");
  });
}
