import Link from "next/link";
import { Lock } from "lucide-react";
import { AdminPageHeader, DataTable, EmptyRow, EventStatusBadge, FilterBar, FilterSelect, Td, Th } from "@/components/admin/admin-ui";
import { EventControls } from "@/components/admin/event-controls";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { formatBudget, formatDate } from "@/lib/format";
import { listEvents } from "@/server/admin-data";
import { requireAdmin } from "@/server/auth";

export const metadata = { title: "Events" };

export default async function AdminEventsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin("/admin/events");
  const params = await searchParams;
  const events = await listEvents({ status: params.status, q: params.q });

  return (
    <>
      <AdminPageHeader
        eyebrow="Event control"
        title="Events"
        description="Every exchange on the platform. Open, close, lock, archive or delete — each change is recorded."
        actions={
          <ButtonLink href="/events/new" size="sm">
            New exchange
          </ButtonLink>
        }
      />
      <FilterBar q={params.q} placeholder="Search exchanges…">
        <FilterSelect
          name="status"
          label="Status"
          value={params.status}
          options={[
            { value: "", label: "All statuses" },
            { value: "planning", label: "Planning" },
            { value: "drawn", label: "Names drawn" },
            { value: "completed", label: "Completed" },
            { value: "archived", label: "Archived" },
          ]}
        />
      </FilterBar>
      <DataTable caption="Exchanges">
        <thead>
          <tr>
            <Th>Exchange</Th>
            <Th>Date</Th>
            <Th>Budget</Th>
            <Th>People</Th>
            <Th>Draw</Th>
            <Th>Status</Th>
            <Th className="w-12">
              <span className="sr-only">Actions</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          {events.length === 0 ? (
            <EmptyRow colSpan={7}>No exchanges match these filters.</EmptyRow>
          ) : (
            events.map((e) => (
              <tr key={e.id} className="transition-colors hover:bg-white/[0.015]">
                <Td>
                  <Link href={`/admin/events/${e.id}`} className="font-medium text-snow hover:text-gold-200">
                    {e.name}
                  </Link>
                  <p className="text-xs text-dusk">by {e.organizer_name}</p>
                </Td>
                <Td className="whitespace-nowrap">{formatDate(e.exchange_at, { dateStyle: "medium" }, e.timezone)}</Td>
                <Td className="whitespace-nowrap">{formatBudget(e.budget_min, e.budget_max, e.currency)}</Td>
                <Td>
                  <span className="text-snow">{e.joined}</span>
                  <span className="text-dusk"> / {e.participants}</span>
                  <p className="text-xs text-dusk">{e.registration_open ? "Registration open" : "Registration closed"}</p>
                </Td>
                <Td>
                  {e.assignments ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="gold">{e.assignments} drawn</Badge>
                      {e.staged > 0 && <Badge tone="red">{e.staged} staged</Badge>}
                      {e.assignments_locked && <Lock className="size-3.5 text-gold-300" aria-label="Locked" />}
                    </div>
                  ) : (
                    <span className="text-dusk">Not drawn</span>
                  )}
                </Td>
                <Td>
                  <EventStatusBadge status={e.status} />
                </Td>
                <Td className="text-right">
                  <EventControls event={e} />
                </Td>
              </tr>
            ))
          )}
        </tbody>
      </DataTable>
    </>
  );
}
