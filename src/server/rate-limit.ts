import "server-only";

import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isServiceRoleConfigured } from "./env";

export type RateScope = "user" | "guest" | "admin" | "reset";

type RateStatus = { allowed: boolean; remaining: number; retry_after_seconds: number };

/** Checks the sliding-window limiter (per identifier and per IP) kept in Postgres. */
export async function checkRateLimit(identifier: string, ip: string | null, scope: RateScope): Promise<RateStatus> {
  if (!isServiceRoleConfigured()) return { allowed: true, remaining: 99, retry_after_seconds: 0 };
  const { data, error } = await getSupabaseAdmin().rpc("login_rate_status", {
    p_identifier: identifier.toLowerCase(),
    p_ip: ip,
    p_scope: scope,
  });
  if (error || !data) {
    // Fail closed for the admin area, open (but logged) elsewhere.
    console.error("[rate-limit] status check failed:", error?.message);
    return scope === "admin" ? { allowed: false, remaining: 0, retry_after_seconds: 60 } : { allowed: true, remaining: 1, retry_after_seconds: 0 };
  }
  return data as RateStatus;
}

export async function recordAttempt(identifier: string, ip: string | null, scope: RateScope, success: boolean) {
  if (!isServiceRoleConfigured()) return;
  const { error } = await getSupabaseAdmin().rpc("record_login_attempt", {
    p_identifier: identifier.toLowerCase(),
    p_ip: ip,
    p_scope: scope,
    p_success: success,
  });
  if (error) console.error("[rate-limit] failed to record attempt:", error.message);
}

export function retryMessage(seconds: number) {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return `Too many attempts. Please wait ${minutes} minute${minutes === 1 ? "" : "s"} and try again.`;
}
