import { AdminPageHeader, DataTable, EmptyRow, FilterBar, FilterSelect, Pagination, Td, Th } from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { auditLabel, auditSummary, auditTone } from "@/lib/audit-format";
import { formatDateTime } from "@/lib/format";
import { AUDIT_CATEGORIES, listAuditLogs, listEventOptions } from "@/server/admin-data";
import { requireAdmin } from "@/server/auth";

export const metadata = { title: "Activity logs" };

export default async function AdminActivityPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin("/admin/activity");
  const params = await searchParams;
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const eventId = params.event && /^[0-9a-f-]{36}$/i.test(params.event) ? params.event : undefined;
  const [{ rows, total, pageSize }, events] = await Promise.all([listAuditLogs({ category: params.category, q: params.q, eventId, page }), listEventOptions()]);

  const hrefFor = (p: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v && k !== "page") sp.set(k, v);
    sp.set("page", String(p));
    return `/admin/activity?${sp}`;
  };

  return (
    <>
      <AdminPageHeader
        eyebrow="Audit trail"
        title="Activity logs"
        description="An append-only record of sign-ins, account changes, draws, overrides and exchange management. Entries can't be edited or deleted — not even by administrators."
      />
      <FilterBar q={params.q} placeholder="Search action, email, reason…">
        <FilterSelect name="category" label="Category" value={params.category} options={[{ value: "", label: "All categories" }, ...Object.entries(AUDIT_CATEGORIES).map(([value, label]) => ({ value, label }))]} />
        <FilterSelect name="event" label="Exchange" value={eventId} options={[{ value: "", label: "All exchanges" }, ...events.map((e) => ({ value: e.id, label: e.name }))]} />
      </FilterBar>
      <DataTable caption="Activity log">
        <thead>
          <tr>
            <Th>When</Th>
            <Th>Action</Th>
            <Th>Actor</Th>
            <Th>Details</Th>
            <Th>Reason</Th>
            <Th>IP</Th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <EmptyRow colSpan={6}>No activity matches these filters.</EmptyRow>
          ) : (
            rows.map((r) => (
              <tr key={r.id} className="align-top hover:bg-white/[0.015]">
                <Td className="whitespace-nowrap text-xs text-mist">{formatDateTime(r.created_at)}</Td>
                <Td>
                  <Badge tone={auditTone(r.action)}>{auditLabel(r.action)}</Badge>
                  <p className="mt-1 font-mono text-[0.6875rem] text-dusk">{r.action}</p>
                </Td>
                <Td className="text-xs">
                  <p className="text-frost">{r.actor_email ?? (r.actor_id ? "Unknown user" : "System / visitor")}</p>
                  {r.actor_role && <p className="text-dusk">{r.actor_role}</p>}
                </Td>
                <Td className="max-w-md text-xs text-mist">{auditSummary(r) || <span className="text-dusk">—</span>}</Td>
                <Td className="max-w-56 text-xs text-mist">{r.reason ?? <span className="text-dusk">—</span>}</Td>
                <Td className="whitespace-nowrap font-mono text-[0.6875rem] text-dusk">{r.ip_address ?? "—"}</Td>
              </tr>
            ))
          )}
        </tbody>
      </DataTable>
      <Pagination page={page} pageSize={pageSize} total={total} hrefFor={hrefFor} />
    </>
  );
}
