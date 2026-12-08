import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AccountStatus, AppRole, AssignmentHistoryRow, AuditLogRow, EventRow, EventStatus, ParticipantStatus } from "@/lib/types";

/*
 * Read models for the admin console. Everything is read through RLS as the
 * signed-in administrator (policies grant admins read access via is_admin()),
 * so these loaders never widen access beyond what the database allows.
 * Callers must still run requireAdmin() first.
 */

/** Strips characters with meaning in PostgREST filter syntax from free-text search. */
function cleanTerm(q: string) {
  return q.replace(/[%_,()*"\\:]/g, " ").trim().slice(0, 80);
}

export type AdminStats = {
  registered_users: number;
  guest_accounts: number;
  administrators: number;
  deactivated_accounts: number;
  events_total: number;
  events_active: number;
  events_archived: number;
  events_drawn: number;
  participants_total: number;
  assignments_total: number;
  assignments_revealed: number;
  pending_invitations: number;
  staged_overrides: number;
  upcoming: { id: string; name: string; exchange_at: string; status: EventStatus; currency: string; budget_max: number; participants: number }[];
};

export async function getAdminStats() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("admin_stats");
  if (error) throw new Error("Could not load statistics.");
  return data as AdminStats;
}

export async function getRecentActivity(limit = 8) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(limit);
  return (data ?? []) as AuditLogRow[];
}

export type AdminEventListItem = EventRow & { participants: number; joined: number; assignments: number; staged: number };

export async function listEvents({ status, q }: { status?: string; q?: string } = {}) {
  const supabase = await createSupabaseServerClient();
  let query = supabase.from("events").select("*").order("exchange_at", { ascending: true }).limit(500);
  if (status && ["planning", "drawn", "completed", "archived"].includes(status)) query = query.eq("status", status);
  if (q) query = query.ilike("name", `%${cleanTerm(q)}%`);
  const { data: events } = await query;
  const ids = (events ?? []).map((e) => e.id);
  if (!ids.length) return [] as AdminEventListItem[];

  const [{ data: people }, { data: rows }] = await Promise.all([
    supabase.from("event_participants").select("event_id, status").in("event_id", ids),
    supabase.from("assignments").select("event_id, draft_receiver_id").in("event_id", ids),
  ]);
  return (events as EventRow[]).map((e) => {
    const p = (people ?? []).filter((x) => x.event_id === e.id);
    const a = (rows ?? []).filter((x) => x.event_id === e.id);
    return {
      ...e,
      participants: p.filter((x) => x.status !== "declined").length,
      joined: p.filter((x) => x.status === "joined").length,
      assignments: a.length,
      staged: a.filter((x) => x.draft_receiver_id).length,
    };
  });
}

export type AdminParticipant = {
  id: string;
  event_id: string;
  user_id: string | null;
  display_name: string;
  status: ParticipantStatus;
  is_organizer: boolean;
  joined_at: string | null;
  revealed_at: string | null;
  created_at: string;
  event: { id: string; name: string; status: EventStatus } | null;
  profile: { username: string | null; email: string | null; status: AccountStatus } | null;
  invitation: { email: string | null; status: string; last_sent_at: string | null; send_count: number } | null;
};

export async function listParticipants({ eventId, status, q }: { eventId?: string; status?: string; q?: string } = {}) {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("event_participants")
    .select(
      "id, event_id, user_id, display_name, status, is_organizer, joined_at, revealed_at, created_at, event:events(id, name, status), profile:profiles(username, email, status), invitation:invitations(email, status, last_sent_at, send_count)",
    )
    .order("created_at", { ascending: false })
    .limit(1000);
  if (eventId) query = query.eq("event_id", eventId);
  if (status && ["pending", "joined", "declined"].includes(status)) query = query.eq("status", status);
  if (q) query = query.ilike("display_name", `%${cleanTerm(q)}%`);
  const { data } = await query;
  return ((data ?? []) as unknown as (Omit<AdminParticipant, "invitation"> & { invitation: AdminParticipant["invitation"] | AdminParticipant["invitation"][] })[]).map((r) => ({
    ...r,
    invitation: Array.isArray(r.invitation) ? (r.invitation[0] ?? null) : r.invitation,
  })) as AdminParticipant[];
}

export type BoardRow = {
  giverId: string;
  giverName: string;
  giverUserId: string | null;
  receiverId: string | null;
  receiverName: string | null;
  draftReceiverId: string | null;
  draftReceiverName: string | null;
  draftReason: string | null;
  locked: boolean;
  revealedAt: string | null;
  updatedAt: string | null;
};

export type AssignmentBoard = {
  event: EventRow;
  participants: { id: string; name: string; status: ParticipantStatus }[];
  exclusions: [string, string][];
  rows: BoardRow[];
  history: AssignmentHistoryRow[];
  actorNames: Record<string, string>;
};

export async function getAssignmentBoard(eventId: string): Promise<AssignmentBoard | null> {
  const supabase = await createSupabaseServerClient();
  const { data: event } = await supabase.from("events").select("*").eq("id", eventId).maybeSingle<EventRow>();
  if (!event) return null;
  const [{ data: people }, { data: exclusions }, { data: assignments }, { data: history }] = await Promise.all([
    supabase.from("event_participants").select("id, display_name, status, user_id, revealed_at").eq("event_id", eventId).order("display_name"),
    supabase.from("event_exclusions").select("participant_a, participant_b").eq("event_id", eventId),
    supabase.from("assignments").select("giver_id, receiver_id, draft_receiver_id, draft_reason, locked, updated_at").eq("event_id", eventId),
    supabase.from("assignment_history").select("*").eq("event_id", eventId).order("created_at", { ascending: false }).limit(100),
  ]);
  const names = new Map((people ?? []).map((p) => [p.id, p.display_name as string]));
  const actorIds = [...new Set((history ?? []).map((h) => h.actor_id).filter(Boolean))] as string[];
  const { data: actors } = actorIds.length ? await supabase.from("profiles").select("id, full_name").in("id", actorIds) : { data: [] };
  const actorNames = Object.fromEntries((actors ?? []).map((a) => [a.id, a.full_name as string]));
  const byGiver = new Map((assignments ?? []).map((a) => [a.giver_id, a]));
  const active = (people ?? []).filter((p) => p.status !== "declined");

  return {
    event,
    participants: active.map((p) => ({ id: p.id, name: p.display_name, status: p.status })),
    exclusions: (exclusions ?? []).map((x) => [x.participant_a, x.participant_b]),
    rows: active.map((p) => {
      const a = byGiver.get(p.id);
      return {
        giverId: p.id,
        giverName: p.display_name,
        giverUserId: p.user_id,
        receiverId: a?.receiver_id ?? null,
        receiverName: a ? (names.get(a.receiver_id) ?? "Removed participant") : null,
        draftReceiverId: a?.draft_receiver_id ?? null,
        draftReceiverName: a?.draft_receiver_id ? (names.get(a.draft_receiver_id) ?? "Removed participant") : null,
        draftReason: a?.draft_reason ?? null,
        locked: a?.locked ?? false,
        revealedAt: p.revealed_at,
        updatedAt: a?.updated_at ?? null,
      };
    }),
    history: (history ?? []) as AssignmentHistoryRow[],
    actorNames,
  };
}

export type AdminAccount = {
  id: string;
  full_name: string;
  username: string | null;
  email: string | null;
  status: AccountStatus;
  must_change_password: boolean;
  last_login_at: string | null;
  created_at: string;
  role: AppRole;
  seats: { id: string; event_id: string; event_name: string; status: ParticipantStatus }[];
};

export async function listAccounts({ role, q, status }: { role?: AppRole; q?: string; status?: string } = {}) {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("profiles")
    .select("id, full_name, username, email, status, must_change_password, last_login_at, created_at, user_roles!inner(role)")
    .order("created_at", { ascending: false })
    .limit(1000);
  if (role) query = query.eq("user_roles.role", role);
  if (status === "active" || status === "deactivated") query = query.eq("status", status);
  if (q) {
    const term = cleanTerm(q);
    query = query.or(`full_name.ilike.%${term}%,username.ilike.%${term}%,email.ilike.%${term}%`);
  }
  const { data: profiles } = await query;
  type Row = Omit<AdminAccount, "role" | "seats"> & { user_roles: { role: AppRole } | { role: AppRole }[] };
  const list = (profiles ?? []) as unknown as Row[];
  const ids = list.map((p) => p.id);
  const { data: seats } = ids.length
    ? await supabase.from("event_participants").select("id, user_id, event_id, status, event:events(name)").in("user_id", ids)
    : { data: [] };
  type Seat = { id: string; user_id: string; event_id: string; status: ParticipantStatus; event: { name: string } | null };
  return list.map((p) => {
    const r = Array.isArray(p.user_roles) ? p.user_roles[0] : p.user_roles;
    const { user_roles: _ignored, ...rest } = p;
    void _ignored;
    return {
      ...rest,
      role: r?.role ?? "participant",
      seats: ((seats ?? []) as unknown as Seat[])
        .filter((s) => s.user_id === p.id)
        .map((s) => ({ id: s.id, event_id: s.event_id, event_name: s.event?.name ?? "Exchange", status: s.status })),
    } satisfies AdminAccount;
  });
}

export async function listEventOptions() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("events").select("id, name, status, exchange_at").neq("status", "archived").order("exchange_at").limit(500);
  return (data ?? []) as { id: string; name: string; status: EventStatus; exchange_at: string }[];
}

export const AUDIT_CATEGORIES = {
  admin: "Admin sign-in",
  auth: "Authentication",
  account: "Accounts",
  assignment: "Assignments",
  event: "Exchanges",
  participant: "Participants",
  invitation: "Invitations",
  exclusions: "Exclusions",
} as const;

export async function listAuditLogs({ category, q, eventId, page = 1, pageSize = 50 }: { category?: string; q?: string; eventId?: string; page?: number; pageSize?: number }) {
  const supabase = await createSupabaseServerClient();
  const from = (Math.max(1, page) - 1) * pageSize;
  let query = supabase.from("audit_logs").select("*", { count: "exact" }).order("created_at", { ascending: false }).range(from, from + pageSize - 1);
  if (category && category in AUDIT_CATEGORIES) query = query.like("action", `${category}.%`);
  if (eventId) query = query.eq("event_id", eventId);
  if (q) {
    const term = cleanTerm(q);
    query = query.or(`action.ilike.%${term}%,actor_email.ilike.%${term}%,reason.ilike.%${term}%,entity_id.ilike.%${term}%`);
  }
  const { data, count } = await query;
  return { rows: (data ?? []) as AuditLogRow[], total: count ?? 0, page: Math.max(1, page), pageSize };
}
