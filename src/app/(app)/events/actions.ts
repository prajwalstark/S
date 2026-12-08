"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { DrawError, drawAssignments } from "@/lib/assignments/engine";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { MyAssignment, RecipientPayload } from "@/lib/types";
import { uuidSchema } from "@/lib/validation/common";
import { addParticipantSchema, createEventSchema, eventDetailsSchema, type CreateEventInput, type EventDetailsInput } from "@/lib/validation/event";
import { dbErrorMessage, fail, guarded, ok, parse, type ActionResult } from "@/server/actions";
import { checkAdmin, requireUser } from "@/server/auth";
import { isServiceRoleConfigured } from "@/server/env";
import { describeReport, notifyDrawn, sendInvitations, sendReminder } from "@/server/notifications";
import { withImageUrls } from "@/server/wishlist";

async function canManage(eventId: string) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("can_manage_event", { p_event: eventId });
  return data === true;
}

function refresh(eventId?: string) {
  revalidatePath("/dashboard");
  revalidatePath("/admin", "layout");
  if (eventId) revalidatePath(`/events/${eventId}`);
}

/* ───────────────────────────── Create ───────────────────────────── */

export async function createEventAction(input: CreateEventInput): Promise<ActionResult<{ eventId: string; inviteMessage: string | null }>> {
  return guarded(async () => {
    const user = await requireUser("/events/new");
    if (user.role === "guest") return fail("Guest accounts can't create exchanges. Ask your organizer to set one up.");
    const parsed = parse(createEventSchema, input);
    if (!parsed.ok) return parsed.result;
    const v = parsed.data;

    const supabase = await createSupabaseServerClient();
    const { data: eventId, error } = await supabase.rpc("create_event", {
      p_payload: {
        name: v.details.name,
        description: v.details.description ?? "",
        rules: v.details.rules ?? "",
        organizer_name: v.details.organizerName,
        exchange_at: new Date(v.details.exchangeAt).toISOString(),
        timezone: v.details.timezone,
        budget_min: v.details.budgetMin,
        budget_max: v.details.budgetMax,
        currency: v.details.currency,
        registration_open: v.registrationOpen,
        organizer_participates: v.organizerParticipates,
        participants: v.participants.map((p) => ({ key: p.key, name: p.name, email: p.email || null })),
        exclusions: v.exclusions,
      },
    });
    if (error || !eventId) return fail(dbErrorMessage(error, "We couldn't create the exchange. Please try again."));

    let inviteMessage: string | null = null;
    if (v.sendInvites && v.participants.some((p) => p.email)) {
      inviteMessage = describeReport(await sendInvitations(eventId as string));
    }
    refresh();
    return ok({ eventId: eventId as string, inviteMessage });
  });
}

/* ───────────────────────────── Details ───────────────────────────── */

export async function updateEventDetailsAction(eventId: string, input: EventDetailsInput): Promise<ActionResult> {
  return guarded(async () => {
    await requireUser(`/events/${eventId}`);
    const parsed = parse(eventDetailsSchema, input);
    if (!parsed.ok) return parsed.result;
    const d = parsed.data;
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("events")
      .update({
        name: d.name,
        organizer_name: d.organizerName,
        exchange_at: new Date(d.exchangeAt).toISOString(),
        timezone: d.timezone,
        currency: d.currency,
        budget_min: d.budgetMin,
        budget_max: d.budgetMax,
        description: d.description || null,
        rules: d.rules || null,
      })
      .eq("id", eventId)
      .select("id");
    if (error) return fail(dbErrorMessage(error));
    if (!data?.length) return fail("You don't have permission to edit this exchange.");
    refresh(eventId);
    return ok(undefined, "Exchange updated.");
  });
}

export async function setRegistrationOpenAction(eventId: string, open: boolean): Promise<ActionResult> {
  return guarded(async () => {
    await requireUser(`/events/${eventId}`);
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.from("events").update({ registration_open: open }).eq("id", eventId).select("id");
    if (error) return fail(dbErrorMessage(error));
    if (!data?.length) return fail("You don't have permission to change this exchange.");
    refresh(eventId);
    return ok(undefined, open ? "Registration is open." : "Registration is closed.");
  });
}

export async function setEventStatusAction(eventId: string, status: "planning" | "drawn" | "completed" | "archived", reason?: string): Promise<ActionResult> {
  return guarded(async () => {
    await requireUser(`/events/${eventId}`);
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("set_event_status", { p_event: eventId, p_status: status, p_reason: reason ?? null });
    if (error) return fail(dbErrorMessage(error));
    refresh(eventId);
    return ok(undefined, status === "archived" ? "Exchange archived." : status === "completed" ? "Marked as complete. 🎉" : "Exchange reopened.");
  });
}

export async function deleteEventAction(eventId: string, reason?: string): Promise<ActionResult> {
  return guarded(async () => {
    await requireUser(`/events/${eventId}`);
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("delete_event", { p_event: eventId, p_reason: reason ?? null });
    if (error) return fail(dbErrorMessage(error));
    revalidatePath("/dashboard");
    return ok(undefined, "Exchange deleted.");
  });
}

/* ───────────────────────────── People ───────────────────────────── */

export async function addParticipantAction(input: z.input<typeof addParticipantSchema>): Promise<ActionResult<{ inviteMessage: string | null }>> {
  return guarded(async () => {
    const parsed = parse(addParticipantSchema, input);
    if (!parsed.ok) return parsed.result;
    const { eventId, name, email, sendInvite } = parsed.data;
    await requireUser(`/events/${eventId}`);
    const supabase = await createSupabaseServerClient();
    const { data: participantId, error } = await supabase.rpc("add_participant", { p_event: eventId, p_name: name, p_email: email || null });
    if (error) return fail(dbErrorMessage(error));
    let inviteMessage: string | null = null;
    if (sendInvite && email) inviteMessage = describeReport(await sendInvitations(eventId, [participantId as string]));
    refresh(eventId);
    return ok({ inviteMessage }, `${name} was added.`);
  });
}

export async function removeParticipantAction(eventId: string, participantId: string, reason?: string): Promise<ActionResult> {
  return guarded(async () => {
    await requireUser(`/events/${eventId}`);
    if (!uuidSchema.safeParse(participantId).success) return fail("Unknown participant.");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("remove_participant", { p_participant: participantId, p_reason: reason ?? null });
    if (error) return fail(dbErrorMessage(error));
    refresh(eventId);
    return ok(undefined, "Removed from the exchange.");
  });
}

export async function sendInvitesAction(eventId: string, participantIds?: string[]): Promise<ActionResult> {
  return guarded(async () => {
    await requireUser(`/events/${eventId}`);
    if (!(await canManage(eventId))) return fail("Only the organizer can send invitations.");
    const report = await sendInvitations(eventId, participantIds);
    refresh(eventId);
    return report.configured ? ok(undefined, describeReport(report)) : fail(describeReport(report));
  });
}

export async function setExclusionsAction(eventId: string, pairs: [string, string][]): Promise<ActionResult> {
  return guarded(async () => {
    await requireUser(`/events/${eventId}`);
    const parsed = parse(z.array(z.tuple([uuidSchema, uuidSchema])).max(500), pairs);
    if (!parsed.ok) return parsed.result;
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("set_exclusions", { p_event: eventId, p_pairs: parsed.data });
    if (error) return fail(dbErrorMessage(error));
    refresh(eventId);
    return ok(undefined, "Exclusions saved.");
  });
}

/* ───────────────────────────── Draw ───────────────────────────── */

/**
 * The organizer's draw: computed on the server with crypto randomness and
 * applied by a service-role-only RPC that re-validates every rule.
 */
export async function drawNamesAction(eventId: string, mode: "generate" | "regenerate", notify = true): Promise<ActionResult<{ notifyMessage: string | null }>> {
  return guarded(async () => {
    const user = await requireUser(`/events/${eventId}`);
    if (!isServiceRoleConfigured()) return fail("The server isn't fully configured (missing service role key).");
    const supabase = await createSupabaseServerClient();
    const { data: event } = await supabase.from("events").select("id, organizer_id, status").eq("id", eventId).maybeSingle();
    if (!event) return fail("Exchange not found.");
    if (event.organizer_id !== user.id && !(await checkAdmin()).ok) return fail("Only the organizer can draw names.");

    const [{ data: people }, { data: exclusions }] = await Promise.all([
      supabase.from("event_participants").select("id, display_name").eq("event_id", eventId).neq("status", "declined"),
      supabase.from("event_exclusions").select("participant_a, participant_b").eq("event_id", eventId),
    ]);
    let mapping;
    try {
      mapping = drawAssignments({
        participants: (people ?? []).map((p) => ({ id: p.id, name: p.display_name })),
        exclusions: (exclusions ?? []).map((x) => [x.participant_a, x.participant_b] as const),
      });
    } catch (e) {
      if (e instanceof DrawError) return fail(e.message);
      throw e;
    }

    const { error } = await getSupabaseAdmin().rpc("apply_draw", { p_event: eventId, p_mapping: mapping, p_actor: user.id, p_mode: mode });
    if (error) return fail(dbErrorMessage(error));

    const notifyMessage = notify ? describeReport(await notifyDrawn(eventId), "notification") : null;
    refresh(eventId);
    return ok({ notifyMessage }, mode === "generate" ? "Names drawn! ✨" : "Names redrawn.");
  });
}

export async function resetDrawAction(eventId: string, reason?: string): Promise<ActionResult> {
  return guarded(async () => {
    await requireUser(`/events/${eventId}`);
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("reset_assignments", { p_event: eventId, p_reason: reason ?? null });
    if (error) return fail(dbErrorMessage(error));
    refresh(eventId);
    return ok(undefined, "The draw was reset.");
  });
}

export async function sendReminderAction(eventId: string): Promise<ActionResult> {
  return guarded(async () => {
    await requireUser(`/events/${eventId}`);
    if (!(await canManage(eventId))) return fail("Only the organizer can send reminders.");
    const supabase = await createSupabaseServerClient();
    const { data: event } = await supabase.from("events").select("exchange_at").eq("id", eventId).single();
    const days = Math.max(0, Math.ceil((new Date(event!.exchange_at).getTime() - Date.now()) / 86_400_000));
    const report = await sendReminder(eventId, days);
    return report.configured ? ok(undefined, describeReport(report, "reminder")) : fail(describeReport(report, "reminder"));
  });
}

/* ───────────────────────────── Participant side ───────────────────────────── */

export async function respondToSeatAction(eventId: string, accept: boolean): Promise<ActionResult> {
  return guarded(async () => {
    await requireUser("/dashboard");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("respond_to_seat", { p_event: eventId, p_accept: accept });
    if (error) return fail(dbErrorMessage(error));
    refresh(eventId);
    return ok(undefined, accept ? "You're in! 🎄" : "Invitation declined.");
  });
}

export async function revealAction(eventId: string): Promise<ActionResult<{ recipient: RecipientPayload }>> {
  return guarded(async () => {
    await requireUser(`/events/${eventId}/reveal`);
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("reveal_my_assignment", { p_event: eventId });
    if (error) return fail(dbErrorMessage(error));
    const result = data as MyAssignment;
    if (result.state !== "revealed") return fail("Your match isn't ready yet.");
    revalidatePath(`/events/${eventId}`);
    return ok({ recipient: await withImageUrls(result.recipient) });
  });
}

export async function acceptInvitationAction(token: string): Promise<ActionResult<{ eventId: string }>> {
  return guarded(async () => {
    await requireUser(`/invite/${token}`);
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("accept_invitation", { p_token: token });
    if (error) return fail(dbErrorMessage(error));
    refresh(data as string);
    return ok({ eventId: data as string }, "Welcome to the exchange! 🎁");
  });
}

export async function declineInvitationAction(token: string): Promise<ActionResult> {
  return guarded(async () => {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("decline_invitation", { p_token: token });
    if (error) return fail(dbErrorMessage(error));
    return ok(undefined, "Invitation declined. Thanks for letting the organizer know.");
  });
}

export async function joinEventAction(code: string, displayName?: string): Promise<ActionResult<{ eventId: string }>> {
  return guarded(async () => {
    await requireUser(`/join/${code}`);
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("join_event", { p_code: code, p_display_name: displayName?.trim() || null });
    if (error) return fail(dbErrorMessage(error));
    refresh(data as string);
    return ok({ eventId: data as string }, "You're in! 🎄");
  });
}
