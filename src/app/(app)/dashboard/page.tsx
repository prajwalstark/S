import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, CalendarDays, Gift, Plus, Sparkles, Ticket, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Countdown } from "@/components/ui/countdown";
import { EmptyState } from "@/components/ui/empty-state";
import { SeatResponse } from "@/components/events/seat-response";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { formatBudget, formatDate, pluralize } from "@/lib/format";
import type { EventRow, ParticipantStatus } from "@/lib/types";
import { requireUser } from "@/server/auth";

export const metadata: Metadata = { title: "Your exchanges" };

type Seat = { id: string; status: ParticipantStatus; is_organizer: boolean; revealed_at: string | null; event: EventRow };

export default async function DashboardPage() {
  const user = await requireUser("/dashboard");
  const supabase = await createSupabaseServerClient();

  const [{ data: seats }, { data: organized }, { count: wishCount }] = await Promise.all([
    supabase.from("event_participants").select("id, status, is_organizer, revealed_at, event:events(*)").eq("user_id", user.id),
    supabase.from("events").select("*").eq("organizer_id", user.id),
    supabase.from("wishlist_items").select("id", { count: "exact", head: true }).eq("user_id", user.id),
  ]);

  const byEvent = new Map<string, { event: EventRow; seat: Omit<Seat, "event"> | null }>();
  for (const s of (seats ?? []) as unknown as Seat[]) if (s.event) byEvent.set(s.event.id, { event: s.event, seat: s });
  for (const e of (organized ?? []) as EventRow[]) if (!byEvent.has(e.id)) byEvent.set(e.id, { event: e, seat: null });

  const ids = [...byEvent.keys()];
  const { data: counts } = ids.length
    ? await supabase.from("event_participants").select("event_id").in("event_id", ids).neq("status", "declined")
    : { data: [] as { event_id: string }[] };
  const people = new Map<string, number>();
  for (const c of counts ?? []) people.set(c.event_id, (people.get(c.event_id) ?? 0) + 1);

  const all = [...byEvent.values()].sort((a, b) => {
    const archived = Number(a.event.status === "archived") - Number(b.event.status === "archived");
    return archived || new Date(a.event.exchange_at).getTime() - new Date(b.event.exchange_at).getTime();
  });
  const invites = all.filter((x) => x.seat?.status === "pending");
  const active = all.filter((x) => x.seat?.status !== "pending" && x.seat?.status !== "declined" && x.event.status !== "archived");
  const archived = all.filter((x) => x.event.status === "archived" && x.seat?.status !== "pending");
  const firstName = user.profile.full_name.split(" ")[0];

  return (
    <div className="space-y-14">
      <header className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
        <div>
          <p className="eyebrow mb-3">Your exchanges</p>
          <h1 className="font-display text-4xl font-[350] tracking-tight text-snow sm:text-5xl">
            Hello, <em className="text-gold-sheen italic">{firstName}.</em>
          </h1>
          <p className="mt-3 max-w-lg text-frost">Everything you&apos;re organizing and taking part in, all in one cozy place.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/join" variant="secondary">
            <Ticket className="size-4" aria-hidden="true" />
            Join with a code
          </ButtonLink>
          {user.role !== "guest" && (
            <ButtonLink href="/events/new">
              <Plus className="size-4" aria-hidden="true" />
              Start an exchange
            </ButtonLink>
          )}
        </div>
      </header>

      {invites.length > 0 && (
        <section aria-labelledby="invites-title">
          <h2 id="invites-title" className="eyebrow mb-4">
            Waiting for your answer
          </h2>
          <ul className="grid gap-4 md:grid-cols-2">
            {invites.map(({ event }) => (
              <li key={event.id} className="surface-raised flex flex-col justify-between gap-5 rounded-3xl p-6 sm:flex-row sm:items-center">
                <div>
                  <p className="font-display text-xl text-snow">{event.name}</p>
                  <p className="mt-1 text-sm text-mist">
                    {event.organizer_name} invited you · {formatDate(event.exchange_at, { dateStyle: "medium" }, event.timezone)}
                  </p>
                </div>
                <SeatResponse eventId={event.id} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="active-title">
        <div className="mb-5 flex items-center justify-between">
          <h2 id="active-title" className="eyebrow">
            Active
          </h2>
          {(wishCount ?? 0) === 0 && (
            <Link href="/wishlist" className="flex items-center gap-1.5 text-sm text-gold-300 hover:underline">
              <Sparkles className="size-4" aria-hidden="true" /> Add a few wishes so your Santa can find you something lovely
            </Link>
          )}
        </div>
        {active.length === 0 ? (
          <EmptyState
            icon={<Gift className="size-6" aria-hidden="true" />}
            title="No exchanges yet"
            description={
              user.role === "guest"
                ? "Your organizer will add you to an exchange. Meanwhile, start your wishlist."
                : "Start an exchange for your family, friends or team — or join one with an invite link."
            }
            action={
              user.role === "guest" ? (
                <ButtonLink href="/wishlist">Start your wishlist</ButtonLink>
              ) : (
                <ButtonLink href="/events/new">Start an exchange</ButtonLink>
              )
            }
          />
        ) : (
          <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {active.map(({ event, seat }) => (
              <EventCard key={event.id} event={event} seat={seat} people={people.get(event.id) ?? 0} isOrganizer={event.organizer_id === user.id} />
            ))}
          </ul>
        )}
      </section>

      {archived.length > 0 && (
        <section aria-labelledby="archived-title">
          <h2 id="archived-title" className="eyebrow mb-5 text-dusk">
            Archived
          </h2>
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {archived.map(({ event }) => (
              <li key={event.id}>
                <Link href={`/events/${event.id}`} className="surface flex items-center justify-between rounded-2xl px-5 py-4 opacity-70 transition-opacity hover:opacity-100">
                  <span className="text-snow">{event.name}</span>
                  <span className="text-xs text-dusk">{formatDate(event.exchange_at, { dateStyle: "medium" }, event.timezone)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function EventCard({ event, seat, people, isOrganizer }: { event: EventRow; seat: Omit<Seat, "event"> | null; people: number; isOrganizer: boolean }) {
  const drawn = event.status === "drawn" || event.status === "completed";
  const canReveal = drawn && seat?.status === "joined";
  return (
    <li className="group relative">
      <article className="surface-raised relative flex h-full flex-col overflow-hidden rounded-3xl p-6 transition-transform duration-500 ease-[var(--ease-cinematic)] group-hover:-translate-y-1">
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full bg-gold-300/10 blur-3xl transition-opacity duration-700 group-hover:opacity-100 md:opacity-40" />
        <div className="flex flex-wrap items-center gap-2">
          {isOrganizer && <Badge tone="gold">Organizer</Badge>}
          {drawn ? <Badge tone="green" dot>Names drawn</Badge> : <Badge tone="blue" dot>Planning</Badge>}
          {event.status === "completed" && <Badge tone="muted">Completed</Badge>}
        </div>
        <h3 className="mt-5 font-display text-2xl leading-tight text-snow">
          <Link href={`/events/${event.id}`} className="after:absolute after:inset-0 focus-visible:outline-none">
            {event.name}
          </Link>
        </h3>
        <dl className="mt-4 space-y-2 text-sm text-mist">
          <div className="flex items-center gap-2">
            <CalendarDays className="size-4 text-gold-300/80" aria-hidden="true" />
            <dt className="sr-only">Date</dt>
            <dd>{formatDate(event.exchange_at, { dateStyle: "full" }, event.timezone)}</dd>
          </div>
          <div className="flex items-center gap-2">
            <Users className="size-4 text-gold-300/80" aria-hidden="true" />
            <dt className="sr-only">People</dt>
            <dd>
              {pluralize(people, "person", "people")} · {formatBudget(event.budget_min, event.budget_max, event.currency)}
            </dd>
          </div>
        </dl>
        <Countdown target={event.exchange_at} compact className="mt-6" />
        <div className="relative z-10 mt-6 flex items-center justify-between gap-3 border-t border-white/[0.06] pt-5">
          {canReveal ? (
            <ButtonLink href={`/events/${event.id}/reveal`} size="sm" variant={seat?.revealed_at ? "secondary" : "festive"}>
              <Gift className="size-4" aria-hidden="true" />
              {seat?.revealed_at ? "See your person" : "Reveal your person"}
            </ButtonLink>
          ) : (
            <span className="text-[0.8125rem] text-dusk">{drawn ? "Accept your seat to reveal" : "Names not drawn yet"}</span>
          )}
          <ArrowUpRight className="size-5 text-mist transition-transform duration-500 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-gold-300" aria-hidden="true" />
        </div>
      </article>
    </li>
  );
}
