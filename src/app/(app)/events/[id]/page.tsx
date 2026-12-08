import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { ArrowLeft, CalendarDays, Gift, ScrollText, Sparkles, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Countdown } from "@/components/ui/countdown";
import { Avatar } from "@/components/ui/avatar";
import { SeatResponse } from "@/components/events/seat-response";
import { ShareCard } from "@/components/events/share-card";
import { PeoplePanel, type PersonRow } from "@/components/events/people-panel";
import { DrawPanel } from "@/components/events/draw-panel";
import { ExclusionsPanel } from "@/components/events/exclusions-panel";
import { SettingsPanel } from "@/components/events/settings-panel";
import { publicEnv } from "@/lib/env";
import { formatBudget, formatDate } from "@/lib/format";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { EventRow, ExclusionRow, InvitationRow, MyAssignment, ParticipantRow } from "@/lib/types";
import { requireUser } from "@/server/auth";
import { isEmailConfigured } from "@/server/email";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("events").select("name").eq("id", id).maybeSingle();
  return { title: data?.name ?? "Exchange" };
}

export default async function EventPage({ params }: Params) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const user = await requireUser(`/events/${id}`);
  const supabase = await createSupabaseServerClient();

  const { data: event } = await supabase.from("events").select("*").eq("id", id).maybeSingle<EventRow>();
  if (!event) notFound();

  const { data: canManage } = await supabase.rpc("can_manage_event", { p_event: id });
  const manage = canManage === true;

  const [{ data: participants }, { data: mine }, invitationsRes, exclusionsRes] = await Promise.all([
    supabase
      .from("event_participants")
      .select("id, event_id, user_id, display_name, status, is_organizer, joined_at, revealed_at, created_at")
      .eq("event_id", id)
      .order("created_at"),
    supabase.rpc("get_my_assignment", { p_event: id }),
    manage ? supabase.from("invitations").select("*").eq("event_id", id) : Promise.resolve({ data: [] as InvitationRow[] }),
    manage ? supabase.from("event_exclusions").select("*").eq("event_id", id) : Promise.resolve({ data: [] as ExclusionRow[] }),
  ]);

  const people = (participants ?? []) as ParticipantRow[];
  const invitations = new Map(((invitationsRes.data ?? []) as InvitationRow[]).map((i) => [i.participant_id, i]));
  const assignment = (mine ?? { state: "not_member" }) as MyAssignment;
  const mySeat = people.find((p) => p.user_id === user.id) ?? null;
  const active = people.filter((p) => p.status !== "declined");
  const drawn = event.status === "drawn" || event.status === "completed";
  const revealedCount = active.filter((p) => p.revealed_at).length;
  const archived = event.status === "archived";

  const shareUrl = `${publicEnv.siteUrl}/join/${event.invite_code}`;
  const qr = manage
    ? await QRCode.toString(shareUrl, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#f5e6bf", light: "#00000000" } })
    : null;

  const rows: PersonRow[] = people.map((p) => {
    const inv = invitations.get(p.id);
    return {
      id: p.id,
      name: p.display_name,
      status: p.status,
      isOrganizer: p.is_organizer,
      hasAccount: Boolean(p.user_id),
      revealed: Boolean(p.revealed_at),
      email: inv?.email ?? null,
      invitationStatus: inv?.status ?? null,
      inviteUrl: inv && !p.user_id ? `${publicEnv.siteUrl}/invite/${inv.token}` : null,
      lastSentAt: inv?.last_sent_at ?? null,
      lastError: inv?.last_error ?? null,
    };
  });

  return (
    <div className="space-y-10">
      <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm text-mist hover:text-snow">
        <ArrowLeft className="size-4" aria-hidden="true" /> All exchanges
      </Link>

      {/* Header */}
      <section className="surface-raised relative overflow-hidden rounded-[2rem] p-7 sm:p-10">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-gold-300/10 blur-[100px]" />
        <div className="relative grid gap-10 lg:grid-cols-[1.4fr_1fr] lg:items-end">
          <div>
            <div className="flex flex-wrap gap-2">
              {manage && <Badge tone="gold">{event.organizer_id === user.id ? "You're organizing" : "Administrator view"}</Badge>}
              {archived ? <Badge tone="muted">Archived</Badge> : drawn ? <Badge tone="green" dot>Names drawn</Badge> : <Badge tone="blue" dot>Planning</Badge>}
              {event.status === "completed" && <Badge tone="muted">Completed</Badge>}
            </div>
            <h1 className="mt-5 font-display text-4xl font-[350] leading-[1.02] tracking-tight text-snow sm:text-6xl">{event.name}</h1>
            <p className="mt-3 text-frost">Organized by {event.organizer_name}</p>
            <dl className="mt-7 flex flex-wrap gap-x-8 gap-y-3 text-sm">
              <div className="flex items-center gap-2 text-frost">
                <CalendarDays className="size-4 text-gold-300" aria-hidden="true" />
                <dt className="sr-only">Date</dt>
                <dd>{formatDate(event.exchange_at, { dateStyle: "full", timeStyle: "short" }, event.timezone)}</dd>
              </div>
              <div className="flex items-center gap-2 text-frost">
                <Wallet className="size-4 text-gold-300" aria-hidden="true" />
                <dt className="sr-only">Budget</dt>
                <dd>{formatBudget(event.budget_min, event.budget_max, event.currency)}</dd>
              </div>
            </dl>
          </div>
          <div className="lg:justify-self-end">
            <p className="eyebrow mb-3">Until the exchange</p>
            <Countdown target={event.exchange_at} />
          </div>
        </div>
        {(event.description || event.rules) && (
          <div className="relative mt-8 grid gap-6 border-t border-white/[0.06] pt-7 md:grid-cols-2">
            {event.description && <p className="whitespace-pre-line leading-relaxed text-frost">{event.description}</p>}
            {event.rules && (
              <div>
                <p className="mb-2 flex items-center gap-2 text-sm text-gold-200">
                  <ScrollText className="size-4" aria-hidden="true" /> House rules
                </p>
                <p className="whitespace-pre-line text-sm leading-relaxed text-mist">{event.rules}</p>
              </div>
            )}
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.35fr]">
        <div className="space-y-6">
          <MySantaCard eventId={id} assignment={assignment} seatStatus={mySeat?.status ?? null} />
          {manage && !archived && <ShareCard url={shareUrl} qrSvg={qr!} registrationOpen={event.registration_open} drawn={drawn} />}
          {!manage && (
            <Card>
              <CardHeader eyebrow="Who's in" title={`${active.length} people`} />
              <ul className="space-y-3">
                {active.map((p) => (
                  <li key={p.id} className="flex items-center gap-3">
                    <Avatar name={p.display_name} size="sm" />
                    <span className="text-snow">{p.display_name}</span>
                    {p.is_organizer && <Badge tone="gold">Organizer</Badge>}
                    {p.status === "pending" && <Badge tone="muted">Invited</Badge>}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        {manage && (
          <div className="space-y-6">
            <DrawPanel eventId={id} drawn={drawn} archived={archived} locked={event.assignments_locked} activeCount={active.length} revealedCount={revealedCount} />
            <PeoplePanel eventId={id} rows={rows} drawn={drawn} archived={archived} emailConfigured={isEmailConfigured()} />
            <ExclusionsPanel
              eventId={id}
              people={active.map((p) => ({ id: p.id, name: p.display_name }))}
              pairs={((exclusionsRes.data ?? []) as ExclusionRow[]).map((x) => [x.participant_a, x.participant_b] as [string, string])}
              disabled={drawn || archived}
            />
            <SettingsPanel event={event} isAdmin={user.role === "admin"} />
          </div>
        )}
      </div>
    </div>
  );
}

function MySantaCard({ eventId, assignment, seatStatus }: { eventId: string; assignment: MyAssignment; seatStatus: string | null }) {
  return (
    <section className="relative overflow-hidden rounded-[1.75rem] border border-gold-400/20 bg-[linear-gradient(160deg,rgb(200_32_61/0.22),rgb(12_21_51/0.9)_55%)] p-7">
      <div aria-hidden="true" className="absolute -right-8 -top-8 size-40 rounded-full bg-gold-300/15 blur-3xl" />
      <p className="eyebrow">Your Secret Santa</p>
      {assignment.state === "not_member" && (
        <>
          <h2 className="mt-3 font-display text-2xl text-snow">You&apos;re organizing this one.</h2>
          <p className="mt-2 text-sm text-mist">You&apos;re not in the draw. Everyone else will reveal their person here.</p>
        </>
      )}
      {assignment.state === "not_joined" && (
        <>
          <h2 className="mt-3 font-display text-2xl text-snow">{seatStatus === "declined" ? "You declined this exchange." : "You've been invited!"}</h2>
          <p className="mt-2 text-sm text-mist">Accept your seat to take part in the draw.</p>
          {seatStatus === "pending" && (
            <div className="mt-5">
              <SeatResponse eventId={eventId} />
            </div>
          )}
        </>
      )}
      {assignment.state === "not_drawn" && (
        <>
          <h2 className="mt-3 font-display text-2xl text-snow">The names haven&apos;t been drawn yet.</h2>
          <p className="mt-2 text-sm text-mist">We&apos;ll let you know the moment your person is ready. Meanwhile, make your wishlist irresistible.</p>
          <ButtonLink href="/wishlist" variant="secondary" size="sm" className="mt-5">
            <Sparkles className="size-4" aria-hidden="true" /> Edit my wishlist
          </ButtonLink>
        </>
      )}
      {assignment.state === "ready" && (
        <>
          <h2 className="mt-3 font-display text-3xl text-snow">
            Your surprise <em className="text-gold-sheen italic">is waiting…</em>
          </h2>
          <p className="mt-2 text-sm text-mist">Only you will see who you&apos;re gifting.</p>
          <ButtonLink href={`/events/${eventId}/reveal`} variant="festive" className="mt-6">
            <Gift className="size-4" aria-hidden="true" /> Reveal my person
          </ButtonLink>
        </>
      )}
      {assignment.state === "revealed" && (
        <>
          <div className="mt-4 flex items-center gap-4">
            <Avatar name={assignment.recipient.display_name} size="lg" />
            <div>
              <p className="text-sm text-mist">You&apos;re gifting</p>
              <p className="font-display text-3xl text-snow">{assignment.recipient.display_name}</p>
            </div>
          </div>
          <ButtonLink href={`/events/${eventId}/reveal`} variant="secondary" size="sm" className="mt-6">
            <Gift className="size-4" aria-hidden="true" /> See their wishlist
          </ButtonLink>
        </>
      )}
    </section>
  );
}
