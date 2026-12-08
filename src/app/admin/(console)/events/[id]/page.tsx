import { notFound } from "next/navigation";
import { ArrowLeft, Shuffle } from "lucide-react";
import { AdminPageHeader, EventStatusBadge } from "@/components/admin/admin-ui";
import { EventControls } from "@/components/admin/event-controls";
import { EventPeopleAdmin } from "@/components/admin/event-people";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatBudget, formatDateTime } from "@/lib/format";
import { uuidSchema } from "@/lib/validation/common";
import { listAccounts, listEvents, listParticipants } from "@/server/admin-data";
import { requireAdmin } from "@/server/auth";

export const metadata = { title: "Exchange" };

export default async function AdminEventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireAdmin(`/admin/events/${id}`);
  if (!uuidSchema.safeParse(id).success) notFound();

  const [events, people, accounts] = await Promise.all([listEvents(), listParticipants({ eventId: id }), listAccounts({ status: "active" })]);
  const event = events.find((e) => e.id === id);
  if (!event) notFound();

  const inEvent = new Set(people.map((p) => p.user_id).filter(Boolean));
  const options = accounts
    .filter((a) => !inEvent.has(a.id))
    .map((a) => ({ id: a.id, label: `${a.full_name}${a.username ? ` (@${a.username})` : a.email ? ` (${a.email})` : ""}${a.role === "guest" ? " · guest" : ""}` }));

  return (
    <>
      <ButtonLink href="/admin/events" variant="ghost" size="sm" className="-ml-3 mb-4">
        <ArrowLeft className="size-4" aria-hidden="true" /> All events
      </ButtonLink>
      <AdminPageHeader
        eyebrow="Exchange"
        title={event.name}
        description={`Organized by ${event.organizer_name}`}
        actions={
          <>
            <EventStatusBadge status={event.status} />
            <ButtonLink href={`/admin/assignments?event=${event.id}`} variant="secondary" size="sm">
              <Shuffle className="size-4" aria-hidden="true" /> Assignments
            </ButtonLink>
            <EventControls event={event} afterDelete="/admin/events" />
          </>
        }
      />

      <Card className="mb-8">
        <dl className="grid gap-5 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <Fact label="Exchange date">{formatDateTime(event.exchange_at, event.timezone)}</Fact>
          <Fact label="Budget">{formatBudget(event.budget_min, event.budget_max, event.currency)}</Fact>
          <Fact label="People">
            {event.joined} joined · {event.participants} invited
          </Fact>
          <Fact label="Draw">{event.assignments ? `${event.assignments} assignments${event.staged ? ` · ${event.staged} staged` : ""}${event.assignments_locked ? " · locked" : ""}` : "Not drawn"}</Fact>
          <Fact label="Registration">{event.registration_open ? "Open" : "Closed"}</Fact>
          <Fact label="Timezone">{event.timezone}</Fact>
          <Fact label="Created">{formatDateTime(event.created_at)}</Fact>
          <Fact label="Drawn at">{event.drawn_at ? formatDateTime(event.drawn_at) : "—"}</Fact>
        </dl>
        {(event.description || event.rules) && (
          <div className="mt-6 grid gap-5 border-t border-white/[0.06] pt-6 text-sm md:grid-cols-2">
            {event.description && <Fact label="Description">{event.description}</Fact>}
            {event.rules && <Fact label="Rules">{event.rules}</Fact>}
          </div>
        )}
      </Card>

      <h2 className="mb-4 font-display text-2xl text-snow">Participants</h2>
      <EventPeopleAdmin eventId={event.id} people={people} accounts={options} locked={event.assignments > 0 || event.status === "archived"} />
    </>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-dusk">{label}</dt>
      <dd className="mt-1 whitespace-pre-line text-frost">{children}</dd>
    </div>
  );
}
