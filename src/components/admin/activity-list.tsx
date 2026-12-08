import { Badge } from "@/components/ui/badge";
import { auditLabel, auditSummary, auditTone } from "@/lib/audit-format";
import { formatDateTime, relativeTime } from "@/lib/format";
import type { AuditLogRow } from "@/lib/types";

/** Compact feed used on the overview. */
export function ActivityList({ rows }: { rows: AuditLogRow[] }) {
  if (!rows.length) return <p className="py-8 text-center text-sm text-mist">No activity yet.</p>;
  return (
    <ol className="divide-y divide-white/[0.05]">
      {rows.map((r) => (
        <li key={r.id} className="flex items-start gap-3 py-3">
          <Badge tone={auditTone(r.action)} className="mt-0.5 shrink-0">
            {r.action.split(".")[0]}
          </Badge>
          <div className="min-w-0 flex-1">
            <p className="text-sm text-snow">{auditLabel(r.action)}</p>
            <p className="truncate text-xs text-mist">
              {[r.actor_email ?? (r.actor_id ? "user" : "system"), auditSummary(r)].filter(Boolean).join(" · ")}
            </p>
          </div>
          <time dateTime={r.created_at} title={formatDateTime(r.created_at)} className="shrink-0 text-xs text-dusk">
            {relativeTime(r.created_at)}
          </time>
        </li>
      ))}
    </ol>
  );
}
