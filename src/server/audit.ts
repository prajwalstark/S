import "server-only";

import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isServiceRoleConfigured } from "./env";
import { getRequestMeta } from "./request";

export type AuditEntry = {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  eventId?: string | null;
  details?: Record<string, unknown>;
  reason?: string | null;
};

/**
 * Appends to the immutable audit trail (for actions performed outside SQL RPCs,
 * e.g. Auth admin API calls). Never pass secrets or passwords in `details`.
 */
export async function audit(entry: AuditEntry) {
  if (!isServiceRoleConfigured()) return;
  const { ip, userAgent } = await getRequestMeta();
  const { error } = await getSupabaseAdmin().rpc("write_audit", {
    p_actor: entry.actorId,
    p_action: entry.action,
    p_entity_type: entry.entityType,
    p_entity_id: entry.entityId ?? null,
    p_event: entry.eventId ?? null,
    p_details: entry.details ?? {},
    p_reason: entry.reason ?? null,
    p_ip: ip,
    p_user_agent: userAgent,
  });
  if (error) console.error("[audit] failed to write entry:", entry.action, error.message);
}
