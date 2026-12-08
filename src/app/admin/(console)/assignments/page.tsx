import Link from "next/link";
import { notFound } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { AdminPageHeader, EventStatusBadge } from "@/components/admin/admin-ui";
import { AssignmentBoard } from "@/components/admin/assignment-board";
import { EventPicker } from "@/components/admin/event-picker";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDate } from "@/lib/format";
import { uuidSchema } from "@/lib/validation/common";
import { getAssignmentBoard, listEvents } from "@/server/admin-data";
import { requireAdmin } from "@/server/auth";

export const metadata = { title: "Assignments" };

export default async function AdminAssignmentsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  await requireAdmin(params.event ? `/admin/assignments?event=${params.event}` : "/admin/assignments");
  const events = await listEvents();
  const eventId = params.event && uuidSchema.safeParse(params.event).success ? params.event : undefined;
  const board = eventId ? await getAssignmentBoard(eventId) : null;
  if (eventId && !board) notFound();

  return (
    <>
      <AdminPageHeader
        eyebrow="Master admin override"
        title={board ? board.event.name : "Assignments"}
        description="The complete giver → recipient mapping. Only administrators can see this page; every change is validated, transactional and logged."
        actions={<EventPicker events={events.map((e) => ({ id: e.id, name: e.name }))} value={eventId} basePath="/admin/assignments" />}
      />

      {board ? (
        <>
          <div className="mb-6 flex flex-wrap items-center gap-3 text-sm text-mist">
            <EventStatusBadge status={board.event.status} />
            <span>Exchange on {formatDate(board.event.exchange_at, { dateStyle: "medium" }, board.event.timezone)}</span>
            <Link href={`/admin/events/${board.event.id}`} className="text-gold-300 hover:underline">
              Event details
            </Link>
          </div>
          <AssignmentBoard board={board} />
        </>
      ) : (
        <>
          <p className="mb-6 flex items-center gap-2 text-sm text-mist">
            <ShieldAlert className="size-4 text-gold-300" aria-hidden="true" /> Choose an exchange to view or change its assignments.
          </p>
          {events.length === 0 ? (
            <EmptyState title="No exchanges yet" description="Assignments appear here once an exchange exists." />
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {events
                .filter((e) => e.status !== "archived")
                .map((e) => (
                  <li key={e.id}>
                    <Link href={`/admin/assignments?event=${e.id}`} className="surface block rounded-2xl p-5 transition-transform duration-500 hover:-translate-y-0.5">
                      <div className="flex items-start justify-between gap-3">
                        <p className="font-medium text-snow">{e.name}</p>
                        <EventStatusBadge status={e.status} />
                      </div>
                      <p className="mt-1 text-xs text-dusk">{formatDate(e.exchange_at, { dateStyle: "medium" }, e.timezone)}</p>
                      <div className="mt-4 flex flex-wrap gap-1.5">
                        <Badge tone="neutral">{e.participants} people</Badge>
                        {e.assignments ? <Badge tone="gold">{e.assignments} assigned</Badge> : <Badge tone="muted">Not drawn</Badge>}
                        {e.staged > 0 && <Badge tone="red">{e.staged} staged</Badge>}
                      </div>
                    </Link>
                  </li>
                ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}
