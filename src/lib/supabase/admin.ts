import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";
import { serverEnv } from "@/server/env";

let adminClient: SupabaseClient | undefined;

/**
 * Service-role client. Bypasses RLS — use ONLY in server code, ONLY after the
 * caller has been authorized (see `requireAdmin` / organizer checks), and only
 * for operations that genuinely need it (Auth admin API, server-computed draws,
 * email bookkeeping, rate limiting). Never import from client components.
 */
export function getSupabaseAdmin() {
  if (!serverEnv.serviceRoleKey) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured.");
  }
  adminClient ??= createClient(publicEnv.supabaseUrl, serverEnv.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return adminClient;
}
