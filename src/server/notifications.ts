import "server-only";

import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { assignmentUpdatedEmail, drawnEmail, invitationEmail, isDeliverable, isEmailConfigured, reminderEmail, sendEmails } from "./email";
import { isServiceRoleConfigured } from "./env";

type EventSummary = {
  id: string;
  name: string;
  organizer_name: string;
  exchange_at: string;
  timezone: string;
  budget_min: number;
  budget_max: number;
  currency: string;
};

const EVENT_COLUMNS = "id, name, organizer_name, exchange_at, timezone, budget_min, budget_max, currency";

export type SendReport = { sent: number; failed: number; skipped: number; configured: boolean };

/**
 * Emails personal invitation links. Callers MUST have verified that the current
 * user manages the event; this runs with the service role.
 */
export async function sendInvitations(eventId: string, participantIds?: string[]): Promise<SendReport> {
  if (!isServiceRoleConfigured()) return { sent: 0, failed: 0, skipped: 0, configured: false };
  const admin = getSupabaseAdmin();
  const { data: event } = await admin.from("events").select(EVENT_COLUMNS).eq("id", eventId).single<EventSummary>();
  if (!event) return { sent: 0, failed: 0, skipped: 0, configured: isEmailConfigured() };

  let query = admin
    .from("invitations")
    .select("id, email, token, status, participant:event_participants!inner(id, display_name, status, user_id)")
    .eq("event_id", eventId)
    .in("status", participantIds ? ["pending", "sent", "failed"] : ["pending", "failed"]);
  if (participantIds) query = query.in("participant_id", participantIds);
  const { data: rows } = await query;

  type Row = { id: string; email: string | null; token: string; participant: { id: string; display_name: string; status: string; user_id: string | null } };
  const targets = ((rows ?? []) as unknown as Row[]).filter(
    (r) => isDeliverable(r.email) && r.participant.status !== "declined" && !r.participant.user_id,
  );
  const skipped = (rows?.length ?? 0) - targets.length;
  if (!targets.length) return { sent: 0, failed: 0, skipped, configured: isEmailConfigured() };
  if (!isEmailConfigured()) return { sent: 0, failed: 0, skipped: skipped + targets.length, configured: false };

  const results = await sendEmails(targets.map((t) => ({ to: t.email!, ...invitationEmail({ event, name: t.participant.display_name, token: t.token }) })));
  const okIds = targets.filter((_, i) => results[i].ok).map((t) => t.id);
  const failed = targets.filter((_, i) => !results[i].ok);
  if (okIds.length) await admin.rpc("mark_invitations_sent", { p_ids: okIds, p_ok: true });
  if (failed.length) await admin.rpc("mark_invitations_sent", { p_ids: failed.map((t) => t.id), p_ok: false, p_error: results.find((r) => !r.ok)?.error ?? "Send failed" });
  return { sent: okIds.length, failed: failed.length, skipped, configured: true };
}

/** Joined participants with a deliverable address (from their account or invitation). */
async function joinedRecipients(eventId: string, participantIds?: string[]) {
  const admin = getSupabaseAdmin();
  let query = admin
    .from("event_participants")
    .select("id, display_name, profile:profiles(email), invitation:invitations(email)")
    .eq("event_id", eventId)
    .eq("status", "joined");
  if (participantIds) query = query.in("id", participantIds);
  const { data } = await query;
  type Row = { id: string; display_name: string; profile: { email: string | null } | null; invitation: { email: string | null }[] | { email: string | null } | null };
  return ((data ?? []) as unknown as Row[])
    .map((r) => {
      const inv = Array.isArray(r.invitation) ? r.invitation[0] : r.invitation;
      return { name: r.display_name, email: r.profile?.email ?? inv?.email ?? null };
    })
    .filter((r): r is { name: string; email: string } => isDeliverable(r.email));
}

/** "Names have been drawn" — the email never contains the recipient's name. */
export async function notifyDrawn(eventId: string): Promise<SendReport> {
  if (!isServiceRoleConfigured()) return { sent: 0, failed: 0, skipped: 0, configured: false };
  const { data: event } = await getSupabaseAdmin().from("events").select(EVENT_COLUMNS).eq("id", eventId).single<EventSummary>();
  if (!event) return { sent: 0, failed: 0, skipped: 0, configured: isEmailConfigured() };
  const people = await joinedRecipients(eventId);
  if (!isEmailConfigured()) return { sent: 0, failed: 0, skipped: people.length, configured: false };
  const results = await sendEmails(people.map((p) => ({ to: p.email, ...drawnEmail({ event, name: p.name, eventId }) })));
  return { sent: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length, skipped: 0, configured: true };
}

export async function sendReminder(eventId: string, days: number): Promise<SendReport> {
  if (!isServiceRoleConfigured()) return { sent: 0, failed: 0, skipped: 0, configured: false };
  const { data: event } = await getSupabaseAdmin().from("events").select(EVENT_COLUMNS).eq("id", eventId).single<EventSummary>();
  if (!event) return { sent: 0, failed: 0, skipped: 0, configured: isEmailConfigured() };
  const people = await joinedRecipients(eventId);
  if (!isEmailConfigured()) return { sent: 0, failed: 0, skipped: people.length, configured: false };
  const results = await sendEmails(people.map((p) => ({ to: p.email, ...reminderEmail({ event, name: p.name, eventId, days }) })));
  return { sent: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length, skipped: 0, configured: true };
}

/** Tells givers whose published assignment changed that a new reveal is waiting (never who). */
export async function notifyAssignmentUpdated(eventId: string, giverIds: string[]): Promise<SendReport> {
  if (!isServiceRoleConfigured()) return { sent: 0, failed: 0, skipped: 0, configured: false };
  if (!giverIds.length) return { sent: 0, failed: 0, skipped: 0, configured: isEmailConfigured() };
  const { data: event } = await getSupabaseAdmin().from("events").select(EVENT_COLUMNS).eq("id", eventId).single<EventSummary>();
  if (!event) return { sent: 0, failed: 0, skipped: 0, configured: isEmailConfigured() };
  const people = await joinedRecipients(eventId, giverIds);
  if (!isEmailConfigured()) return { sent: 0, failed: 0, skipped: people.length, configured: false };
  const results = await sendEmails(people.map((p) => ({ to: p.email, ...assignmentUpdatedEmail({ event, name: p.name, eventId }) })));
  return { sent: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length, skipped: 0, configured: true };
}

export function describeReport(r: SendReport, noun = "invitation") {
  if (!r.configured) return `Email isn't configured, so no ${noun}s were sent — share the personal links instead.`;
  if (r.sent === 0 && r.failed === 0) return `No ${noun}s needed sending.`;
  const parts = [`${r.sent} ${noun}${r.sent === 1 ? "" : "s"} sent`];
  if (r.failed) parts.push(`${r.failed} failed`);
  return parts.join(", ") + ".";
}
