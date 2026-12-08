"use server";

import { revalidatePath } from "next/cache";
import { DrawError, drawAssignments, type Pair } from "@/lib/assignments/engine";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { assignmentChangeSchema, type AssignmentChangeInput } from "@/lib/validation/admin";
import { uuidSchema } from "@/lib/validation/common";
import { dbErrorMessage, fail, guarded, ok, parse, type ActionResult } from "@/server/actions";
import { assertAdmin } from "@/server/auth";
import { describeReport, notifyAssignmentUpdated, notifyDrawn } from "@/server/notifications";

/*
 * Master Admin Override. All writes go through admin_* RPCs that run as the
 * signed-in administrator, re-check is_admin() (MFA-aware) in the database,
 * validate the complete mapping (permutation, no self, exclusions, locks) and
 * write history + audit rows in the same transaction.
 *
 * Staged changes (publish = false) are invisible to participants: they keep
 * seeing their published match, and nobody is notified, until "publish".
 */

type SaveResult = { published: boolean; changes: number; changed_givers: string[] };

function refresh(eventId: string) {
  revalidatePath("/admin", "layout");
  revalidatePath(`/events/${eventId}`);
  revalidatePath("/dashboard");
}

async function notifyAfterPublish(eventId: string, firstDraw: boolean, changed: string[], notify: boolean) {
  if (!notify) return "";
  const report = firstDraw ? await notifyDrawn(eventId) : await notifyAssignmentUpdated(eventId, changed);
  return " " + describeReport(report, "notification");
}

/** Save an edited mapping (usually one reassignment plus its automatic swap). */
export async function saveAssignmentsAction(input: AssignmentChangeInput): Promise<ActionResult<SaveResult>> {
  return guarded(async () => {
    await assertAdmin();
    const parsed = parse(assignmentChangeSchema, input);
    if (!parsed.ok) return parsed.result;
    const { eventId, mapping, reason, publish, notify } = parsed.data;
    const supabase = await createSupabaseServerClient();
    const { count } = await supabase.from("assignments").select("id", { count: "exact", head: true }).eq("event_id", eventId);
    const { data, error } = await supabase.rpc("admin_save_assignments", { p_event: eventId, p_mapping: mapping, p_reason: reason, p_publish: publish, p_kind: "manual" });
    if (error) return fail(dbErrorMessage(error, "The change couldn't be saved."));
    const result = data as SaveResult;
    refresh(eventId);
    if (!result.published) return ok(result, `Override staged privately (${result.changes} change${result.changes === 1 ? "" : "s"}). Nobody has been notified.`);
    const note = await notifyAfterPublish(eventId, !count, result.changed_givers, notify);
    return ok(result, `Published ${result.changed_givers.length} change${result.changed_givers.length === 1 ? "" : "s"}.${note}`);
  });
}

/** Re-draw every unlocked assignment (locked pairs are kept exactly). */
export async function regenerateAssignmentsAction(eventId: string, reason: string, publish: boolean, notify: boolean): Promise<ActionResult<SaveResult>> {
  return guarded(async () => {
    await assertAdmin();
    if (!uuidSchema.safeParse(eventId).success) return fail("Invalid exchange.");
    if (!reason || reason.trim().length < 3) return fail("Please record a reason (3+ characters).");
    const supabase = await createSupabaseServerClient();
    const [{ data: people }, { data: exclusions }, { data: rows }] = await Promise.all([
      supabase.from("event_participants").select("id, display_name").eq("event_id", eventId).neq("status", "declined"),
      supabase.from("event_exclusions").select("participant_a, participant_b").eq("event_id", eventId),
      supabase.from("assignments").select("giver_id, receiver_id, draft_receiver_id, locked").eq("event_id", eventId),
    ]);
    const locked: Pair[] = (rows ?? []).filter((r) => r.locked).map((r) => ({ giver: r.giver_id, receiver: r.draft_receiver_id ?? r.receiver_id }));

    let mapping: Pair[];
    try {
      mapping = drawAssignments({
        participants: (people ?? []).map((p) => ({ id: p.id, name: p.display_name })),
        exclusions: (exclusions ?? []).map((x) => [x.participant_a, x.participant_b] as const),
        locked,
      });
    } catch (e) {
      if (e instanceof DrawError) return fail(e.issues.length ? `${e.message} ${e.issues.map((i) => i.message).join(" ")}` : e.message);
      throw e;
    }

    const firstDraw = !rows?.length;
    const { data, error } = await supabase.rpc("admin_save_assignments", { p_event: eventId, p_mapping: mapping, p_reason: reason.trim(), p_publish: publish, p_kind: "regenerate" });
    if (error) return fail(dbErrorMessage(error, "The new draw couldn't be saved."));
    const result = data as SaveResult;
    refresh(eventId);
    if (!result.published) return ok(result, `New draw staged privately (${result.changes} change${result.changes === 1 ? "" : "s"}). Publish when you're ready.`);
    const note = await notifyAfterPublish(eventId, firstDraw, result.changed_givers, notify);
    return ok(result, `${firstDraw ? "Names drawn" : "Assignments regenerated"} — ${result.changed_givers.length} giver${result.changed_givers.length === 1 ? "" : "s"} affected.${note}`);
  });
}

export async function publishOverridesAction(eventId: string, reason: string, notify: boolean): Promise<ActionResult> {
  return guarded(async () => {
    await assertAdmin();
    if (!uuidSchema.safeParse(eventId).success) return fail("Invalid exchange.");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("admin_publish_overrides", { p_event: eventId, p_reason: reason?.trim() || null });
    if (error) return fail(dbErrorMessage(error));
    const changed = ((data as { changed_givers: string[] | null })?.changed_givers ?? []) as string[];
    refresh(eventId);
    const note = await notifyAfterPublish(eventId, false, changed, notify);
    return ok(undefined, `Staged overrides published (${changed.length} giver${changed.length === 1 ? "" : "s"} will see a new reveal).${note}`);
  });
}

export async function discardOverridesAction(eventId: string, reason?: string): Promise<ActionResult> {
  return guarded(async () => {
    await assertAdmin();
    if (!uuidSchema.safeParse(eventId).success) return fail("Invalid exchange.");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("admin_discard_overrides", { p_event: eventId, p_reason: reason?.trim() || null });
    if (error) return fail(dbErrorMessage(error));
    refresh(eventId);
    return ok(undefined, `Discarded ${data as number} staged change${data === 1 ? "" : "s"}.`);
  });
}

/** Lock or unlock one giver's assignment, or every assignment when giverId is null. */
export async function setAssignmentLockAction(eventId: string, giverId: string | null, locked: boolean, reason?: string): Promise<ActionResult> {
  return guarded(async () => {
    await assertAdmin();
    if (!uuidSchema.safeParse(eventId).success || (giverId && !uuidSchema.safeParse(giverId).success)) return fail("Invalid request.");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("admin_set_assignment_lock", { p_event: eventId, p_giver: giverId, p_locked: locked, p_reason: reason?.trim() || null });
    if (error) return fail(dbErrorMessage(error));
    refresh(eventId);
    return ok(undefined, giverId ? (locked ? "Assignment locked." : "Assignment unlocked.") : locked ? "All assignments locked." : "All assignments unlocked.");
  });
}
