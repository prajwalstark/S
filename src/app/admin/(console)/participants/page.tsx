import Link from "next/link";
import { AdminPageHeader, DataTable, EmptyRow, FilterBar, FilterSelect, SeatStatusBadge, Td, Th } from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/format";
import { listEventOptions, listParticipants } from "@/server/admin-data";
import { requireAdmin } from "@/server/auth";

export const metadata = { title: "Participants" };

export default async function AdminParticipantsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin("/admin/participants");
  const params = await searchParams;
  const eventId = params.event && /^[0-9a-f-]{36}$/i.test(params.event) ? params.event : undefined;
  const [people, events] = await Promise.all([listParticipants({ eventId, status: params.status, q: params.q }), listEventOptions()]);

  return (
    <>
      <AdminPageHeader eyebrow="People" title="Participants" description="Every seat across every exchange — invitation status, account link and reveal progress." />
      <FilterBar q={params.q} placeholder="Search by name…">
        <FilterSelect name="event" label="Exchange" value={eventId} options={[{ value: "", label: "All exchanges" }, ...events.map((e) => ({ value: e.id, label: e.name }))]} />
        <FilterSelect
          name="status"
          label="Seat status"
          value={params.status}
          options={[
            { value: "", label: "Any status" },
            { value: "joined", label: "Joined" },
            { value: "pending", label: "Invited" },
            { value: "declined", label: "Declined" },
          ]}
        />
      </FilterBar>
      <DataTable caption="Participants">
        <thead>
          <tr>
            <Th>Participant</Th>
            <Th>Exchange</Th>
            <Th>Account</Th>
            <Th>Seat</Th>
            <Th>Invitation</Th>
            <Th>Revealed</Th>
            <Th>Added</Th>
          </tr>
        </thead>
        <tbody>
          {people.length === 0 ? (
            <EmptyRow colSpan={7}>No participants match these filters.</EmptyRow>
          ) : (
            people.map((p) => (
              <tr key={p.id} className="hover:bg-white/[0.015]">
                <Td className="font-medium text-snow">
                  {p.display_name}
                  {p.is_organizer && (
                    <Badge tone="gold" className="ml-2">
                      Organizer
                    </Badge>
                  )}
                </Td>
                <Td>
                  {p.event ? (
                    <Link href={`/admin/events/${p.event.id}`} className="hover:text-gold-200">
                      {p.event.name}
                    </Link>
                  ) : (
                    "—"
                  )}
                </Td>
                <Td className="text-xs">
                  {p.profile ? (
                    <Link href={`/admin/accounts?q=${encodeURIComponent(p.profile.username ?? p.profile.email ?? "")}`} className="hover:text-gold-200">
                      {p.profile.username ? `@${p.profile.username}` : p.profile.email}
                    </Link>
                  ) : (
                    <span className="text-dusk">{p.invitation?.email ?? "No account"}</span>
                  )}
                </Td>
                <Td>
                  <SeatStatusBadge status={p.status} />
                </Td>
                <Td className="text-xs capitalize text-mist">{p.invitation?.status ?? "—"}</Td>
                <Td className="text-xs">{p.revealed_at ? formatDateTime(p.revealed_at) : <span className="text-dusk">—</span>}</Td>
                <Td className="whitespace-nowrap text-xs text-dusk">{formatDateTime(p.created_at)}</Td>
              </tr>
            ))
          )}
        </tbody>
      </DataTable>
      <p className="mt-4 text-xs text-dusk">Showing up to 1,000 most recent seats. Manage a specific exchange&apos;s people from its event page.</p>
    </>
  );
}
