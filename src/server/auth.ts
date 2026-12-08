import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AppRole, Profile } from "@/lib/types";

export type SessionUser = {
  id: string;
  email: string | null;
  role: AppRole;
  profile: Profile;
};

/**
 * The signed-in user, verified with the Auth server (`getUser`), plus their
 * profile and role read through RLS. Cached per request.
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  // Always request-bound: anything that depends on who is asking must never be prerendered.
  await connection();
  if (!isSupabaseConfigured()) return null;
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: profile }, { data: roleRow }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, username, email, avatar_url, bio, status, must_change_password, last_login_at, created_at")
      .eq("id", user.id)
      .maybeSingle<Profile>(),
    supabase.from("user_roles").select("role").eq("user_id", user.id).maybeSingle<{ role: AppRole }>(),
  ]);
  if (!profile) return null;
  return { id: user.id, email: user.email ?? null, role: roleRow?.role ?? "participant", profile };
});

/**
 * Gate for every signed-in page. Deactivated accounts are signed out; accounts
 * with a temporary password must set a new one before doing anything else.
 */
export async function requireUser(next = "/dashboard", { allowPasswordChange = false } = {}): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (user.profile.status !== "active") redirect("/signout?reason=deactivated");
  if (user.profile.must_change_password && !allowPasswordChange) {
    redirect(`/change-password?next=${encodeURIComponent(next)}`);
  }
  return user;
}

export type AdminGate =
  | { ok: true; user: SessionUser }
  | { ok: false; reason: "signed_out" | "not_admin" | "mfa_required" | "deactivated" | "password_change" };

/**
 * Server-side admin verification. The database's `is_admin()` is the source
 * of truth (role + active account + MFA assurance level when a factor exists).
 */
export async function checkAdmin(): Promise<AdminGate> {
  const user = await getSessionUser();
  if (!user) return { ok: false, reason: "signed_out" };
  if (user.profile.status !== "active") return { ok: false, reason: "deactivated" };
  if (user.role !== "admin") return { ok: false, reason: "not_admin" };
  if (user.profile.must_change_password) return { ok: false, reason: "password_change" };

  const supabase = await createSupabaseServerClient();
  const { data: isAdmin, error } = await supabase.rpc("is_admin");
  if (error || isAdmin !== true) {
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal && aal.nextLevel === "aal2" && aal.currentLevel !== "aal2") return { ok: false, reason: "mfa_required" };
    return { ok: false, reason: "not_admin" };
  }
  return { ok: true, user };
}

/** Use in /admin pages and admin server actions. Never trust the URL alone. */
export async function requireAdmin(next = "/admin"): Promise<SessionUser> {
  const gate = await checkAdmin();
  if (gate.ok) return gate.user;
  switch (gate.reason) {
    case "signed_out":
      redirect(`/admin/login?next=${encodeURIComponent(next)}`);
    case "mfa_required":
      redirect(`/admin/login?step=mfa&next=${encodeURIComponent(next)}`);
    case "password_change":
      redirect(`/change-password?next=${encodeURIComponent(next)}`);
    case "deactivated":
      redirect("/signout?reason=deactivated");
    default:
      // Deliberately indistinguishable from a missing page.
      redirect("/admin/login?error=forbidden");
  }
}

/** For server actions: returns the admin or throws (no redirects inside actions' try blocks). */
export async function assertAdmin(): Promise<SessionUser> {
  const gate = await checkAdmin();
  if (!gate.ok) throw new AuthorizationError(gate.reason === "mfa_required" ? "Two-factor verification required." : "Not authorized.");
  return gate.user;
}

export class AuthorizationError extends Error {
  constructor(message = "Not authorized.") {
    super(message);
    this.name = "AuthorizationError";
  }
}
