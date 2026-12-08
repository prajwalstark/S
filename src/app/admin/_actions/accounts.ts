"use server";

import { revalidatePath } from "next/cache";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AppRole } from "@/lib/types";
import {
  createAccountSchema,
  resetPasswordSchema,
  updateAccountSchema,
  type CreateAccountInput,
  type ResetPasswordInput,
  type UpdateAccountInput,
} from "@/lib/validation/admin";
import { uuidSchema } from "@/lib/validation/common";
import { dbErrorMessage, fail, guarded, ok, parse, type ActionResult } from "@/server/actions";
import { audit } from "@/server/audit";
import { assertAdmin } from "@/server/auth";
import { isServiceRoleConfigured, serverEnv } from "@/server/env";

/*
 * Every action here:
 *   1. re-verifies the caller is an administrator on the server (assertAdmin → is_admin(), MFA-aware),
 *   2. uses SQL admin RPCs as the caller where possible (they re-check is_admin() in the database),
 *   3. uses the service-role client only for the Supabase Auth admin API,
 *   4. never logs, returns or stores a password.
 */

const BAN_FOREVER = "876000h";

function done(message: string) {
  revalidatePath("/admin", "layout");
  return ok(undefined, message);
}

function requireServiceRole() {
  if (!isServiceRoleConfigured()) throw new Error("SERVICE_ROLE_MISSING");
}

const guestEmail = (username: string) => `${username}@${serverEnv.guestEmailDomain}`;

export async function createAccountAction(input: CreateAccountInput): Promise<ActionResult<{ userId: string; username: string }>> {
  return guarded(async () => {
    const admin = await assertAdmin();
    const parsed = parse(createAccountSchema, input);
    if (!parsed.ok) return parsed.result;
    if (!isServiceRoleConfigured()) return fail("Account management needs the Supabase service role key on the server.");
    const v = parsed.data;
    const svc = getSupabaseAdmin();

    const { data: taken } = await svc.from("profiles").select("id").eq("username", v.username).maybeSingle();
    if (taken) return fail("That username is already taken.", { username: "That username is already taken." });
    if (v.email?.endsWith(`@${serverEnv.guestEmailDomain}`)) return fail("Please use a real email address.", { email: "Please use a real email address." });

    const { data, error } = await svc.auth.admin.createUser({
      email: v.email || guestEmail(v.username),
      password: v.tempPassword,
      email_confirm: true,
      // app_metadata is writable only with the service role, so these can't be forged by users.
      app_metadata: { account_type: v.accountType, username: v.username, full_name: v.fullName, must_change_password: true, created_by: admin.id },
      user_metadata: { full_name: v.fullName },
    });
    if (error || !data.user) {
      if (error?.code === "email_exists" || /already/i.test(error?.message ?? "")) {
        return fail("An account with this email already exists.", { email: "An account with this email already exists." });
      }
      if (error?.code === "weak_password") return fail("That temporary password is too weak.", { tempPassword: "Choose a stronger temporary password." });
      console.error("[admin] createUser failed:", error?.code);
      return fail("The account couldn't be created. Please try again.");
    }
    const userId = data.user.id;
    const supabase = await createSupabaseServerClient();
    const notes: string[] = [];

    if (v.status === "deactivated") {
      const { error: statusError } = await supabase.rpc("admin_set_account_status", { p_user: userId, p_status: "deactivated", p_reason: "Created as deactivated" });
      await svc.auth.admin.updateUserById(userId, { ban_duration: BAN_FOREVER });
      if (statusError) notes.push("it could not be marked deactivated");
    }
    if (v.eventId) {
      const { error: seatError } = await supabase.rpc("add_participant", { p_event: v.eventId, p_name: v.fullName, p_email: v.email || null, p_user: userId });
      if (seatError) notes.push(`it wasn't added to the exchange (${dbErrorMessage(seatError)})`);
    }

    await audit({
      actorId: admin.id,
      action: "account.created",
      entityType: "account",
      entityId: userId,
      eventId: v.eventId || null,
      details: { name: v.fullName, username: v.username, type: v.accountType, email: v.email || null, status: v.status },
    });
    revalidatePath("/admin", "layout");
    return ok(
      { userId, username: v.username },
      notes.length ? `Account created, but ${notes.join(" and ")}.` : `Account for ${v.fullName} created.`,
    );
  });
}

export async function updateAccountAction(input: UpdateAccountInput): Promise<ActionResult> {
  return guarded(async () => {
    const admin = await assertAdmin();
    const parsed = parse(updateAccountSchema, input);
    if (!parsed.ok) return parsed.result;
    const v = parsed.data;
    const supabase = await createSupabaseServerClient();

    const [{ data: current }, { data: role }] = await Promise.all([
      supabase.from("profiles").select("id, email, username").eq("id", v.userId).maybeSingle<{ id: string; email: string | null; username: string | null }>(),
      supabase.from("user_roles").select("role").eq("user_id", v.userId).maybeSingle<{ role: AppRole }>(),
    ]);
    if (!current) return fail("Account not found.");
    const isGuestLogin = current.email?.endsWith(`@${serverEnv.guestEmailDomain}`) ?? false;
    if ((role?.role === "guest" || isGuestLogin) && !v.username) {
      return fail("Guest accounts sign in with their username, so it can't be empty.", { username: "Required for guest sign-in." });
    }
    if (v.username && v.username !== current.username) {
      const { data: taken } = await supabase.from("profiles").select("id").eq("username", v.username).neq("id", v.userId).maybeSingle();
      if (taken) return fail("That username is already taken.", { username: "That username is already taken." });
    }

    const { error } = await supabase.rpc("admin_update_account", { p_user: v.userId, p_full_name: v.fullName, p_username: v.username || null, p_reason: v.reason || null });
    if (error) return fail(dbErrorMessage(error));

    const newEmail = v.email || null;
    if (newEmail && newEmail !== current.email) {
      if (newEmail.endsWith(`@${serverEnv.guestEmailDomain}`)) return fail("Please use a real email address.", { email: "Please use a real email address." });
      requireServiceRole();
      const { error: emailError } = await getSupabaseAdmin().auth.admin.updateUserById(v.userId, { email: newEmail, email_confirm: true });
      if (emailError) return fail("Details saved, but the email couldn't be changed (it may already be in use).");
      await audit({ actorId: admin.id, action: "account.email_changed", entityType: "account", entityId: v.userId, details: { from: current.email, to: newEmail }, reason: v.reason || null });
    }
    return done("Account updated.");
  });
}

export async function resetPasswordAction(input: ResetPasswordInput): Promise<ActionResult> {
  return guarded(async () => {
    const admin = await assertAdmin();
    const parsed = parse(resetPasswordSchema, input);
    if (!parsed.ok) return parsed.result;
    if (!isServiceRoleConfigured()) return fail("Password resets need the Supabase service role key on the server.");
    const { userId, tempPassword, reason } = parsed.data;
    if (userId === admin.id) return fail("Change your own password from Settings.");

    const svc = getSupabaseAdmin();
    const { error } = await svc.auth.admin.updateUserById(userId, { password: tempPassword });
    if (error) return fail(error.code === "weak_password" ? "That temporary password is too weak." : "The password couldn't be reset.");
    await svc.from("profiles").update({ must_change_password: true }).eq("id", userId);
    await audit({ actorId: admin.id, action: "account.password_reset", entityType: "account", entityId: userId, reason: reason || null });
    return done("Temporary password set. They'll choose a new one at their next sign-in.");
  });
}

export async function setAccountStatusAction(userId: string, status: "active" | "deactivated", reason?: string): Promise<ActionResult> {
  return guarded(async () => {
    await assertAdmin();
    if (!uuidSchema.safeParse(userId).success) return fail("Invalid account.");
    if (!isServiceRoleConfigured()) return fail("Account management needs the Supabase service role key on the server.");
    const supabase = await createSupabaseServerClient();
    // The RPC enforces "not yourself" and "keep one active admin", then the Auth ban blocks sign-in and refresh.
    const { error } = await supabase.rpc("admin_set_account_status", { p_user: userId, p_status: status, p_reason: reason || null });
    if (error) return fail(dbErrorMessage(error));
    const { error: banError } = await getSupabaseAdmin().auth.admin.updateUserById(userId, { ban_duration: status === "deactivated" ? BAN_FOREVER : "none" });
    if (banError) console.error("[admin] ban update failed:", banError.code);
    return done(status === "deactivated" ? "Account deactivated. They can no longer sign in." : "Account reactivated.");
  });
}

export async function setRoleAction(userId: string, role: AppRole, reason?: string): Promise<ActionResult> {
  return guarded(async () => {
    await assertAdmin();
    if (!uuidSchema.safeParse(userId).success || !["admin", "participant", "guest"].includes(role)) return fail("Invalid request.");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("admin_set_role", { p_user: userId, p_role: role, p_reason: reason || null });
    if (error) return fail(dbErrorMessage(error));
    if (isServiceRoleConfigured()) await getSupabaseAdmin().auth.admin.updateUserById(userId, { app_metadata: { account_type: role } });
    return done("Account type updated.");
  });
}

export async function deleteAccountAction(userId: string, reason: string): Promise<ActionResult> {
  return guarded(async () => {
    const admin = await assertAdmin();
    if (!uuidSchema.safeParse(userId).success) return fail("Invalid account.");
    if (!reason || reason.trim().length < 3) return fail("Please record a reason.");
    if (userId === admin.id) return fail("You can't delete your own account.");
    if (!isServiceRoleConfigured()) return fail("Account management needs the Supabase service role key on the server.");
    const svc = getSupabaseAdmin();

    const [{ data: profile }, { data: role }] = await Promise.all([
      svc.from("profiles").select("full_name, username, email").eq("id", userId).maybeSingle<{ full_name: string; username: string | null; email: string | null }>(),
      svc.from("user_roles").select("role").eq("user_id", userId).maybeSingle<{ role: AppRole }>(),
    ]);
    if (!profile) return fail("Account not found.");
    if (role?.role === "admin") {
      const { data: admins } = await svc.from("user_roles").select("user_id, profiles!inner(status)").eq("role", "admin").eq("profiles.status", "active");
      if ((admins?.length ?? 0) <= 1) return fail("At least one active administrator must remain.");
    }

    // Remove their private images first (the database rows cascade with the account).
    const { data: files } = await svc.storage.from("wishlist-images").list(userId, { limit: 1000 });
    if (files?.length) await svc.storage.from("wishlist-images").remove(files.map((f) => `${userId}/${f.name}`));

    const { error } = await svc.auth.admin.deleteUser(userId);
    if (error) return fail("The account couldn't be deleted.");
    await audit({ actorId: admin.id, action: "account.deleted", entityType: "account", entityId: userId, details: { name: profile.full_name, username: profile.username, email: profile.email, role: role?.role }, reason });
    return done(`${profile.full_name}'s account was deleted. Their seats stay in past exchanges under their name.`);
  });
}

export async function assignToEventAction(userId: string, eventId: string): Promise<ActionResult> {
  return guarded(async () => {
    await assertAdmin();
    if (!uuidSchema.safeParse(userId).success || !uuidSchema.safeParse(eventId).success) return fail("Invalid request.");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("add_participant", { p_event: eventId, p_name: null, p_email: null, p_user: userId });
    if (error) return fail(dbErrorMessage(error));
    return done("Added to the exchange.");
  });
}

export async function removeFromEventAction(participantId: string, reason?: string): Promise<ActionResult> {
  return guarded(async () => {
    await assertAdmin();
    if (!uuidSchema.safeParse(participantId).success) return fail("Invalid request.");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("remove_participant", { p_participant: participantId, p_reason: reason || null });
    if (error) return fail(dbErrorMessage(error));
    return done("Removed from the exchange.");
  });
}
