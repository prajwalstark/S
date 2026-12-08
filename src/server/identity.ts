import "server-only";

import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isServiceRoleConfigured } from "./env";

/** Looks up the Auth email behind a username (guest accounts sign in by username). */
export async function emailForUsername(username: string) {
  if (!isServiceRoleConfigured()) return null;
  const { data } = await getSupabaseAdmin()
    .from("profiles")
    .select("email")
    .eq("username", username.toLowerCase())
    .maybeSingle<{ email: string | null }>();
  return data?.email ?? null;
}
