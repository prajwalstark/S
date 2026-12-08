import Link from "next/link";
import { AlertTriangle, CalendarRange, Eye, Gift, KeyRound, ShieldCheck, Shuffle, UserX, Users } from "lucide-react";
import { ActivityList } from "@/components/admin/activity-list";
import { AdminPageHeader, EventStatusBadge } from "@/components/admin/admin-ui";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader, StatCard } from "@/components/ui/card";
import { formatDate, formatMoney } from "@/lib/format";
import { getAdminStats, getRecentActivity } from "@/server/admin-data";
import { requireAdmin } from "@/server/auth";

export const metadata = { title: "Overview" };

export default async function AdminOverviewPage() {
  const admin = await requireAdmin("/admin");
  const [stats, activity] = await Promise.all([getAdminStats(), getRecentActivity(10)]);
  const revealRate = stats.assignments_total ? Math.round((stats.assignments_revealed / stats.assignments_total) * 100) : 0;

  return (
    <>
      <AdminPageHeader
        eyebrow="Overview"
        title={`Good to see you, ${admin.profile.full_name.split(" ")[0]}.`}
        description="Everything happening across every exchange, at a glance."
        actions={
          <>
            <ButtonLink href="/admin/guests?new=1" variant="secondary" size="sm">
              <KeyRound className="size-4" aria-hidden="true" /> New guest account
            </ButtonLink>
            <ButtonLink href="/events/new" size="sm">
              <Gift className="size-4" aria-hidden="true" /> New exchange
            </ButtonLink>
          </>
        }
      />

      {stats.staged_overrides > 0 && (
        <Link
          href="/admin/assignments"
          className="mb-6 flex items-center gap-3 rounded-2xl border border-gold-400/30 bg-gold-400/[0.07] px-5 py-4 text-sm text-gold-100 transition-colors hover:bg-gold-400/10"
        >
          <AlertTriangle className="size-5 shrink-0 text-gold-300" aria-hidden="true" />
          <span>
            <strong className="font-medium">{stats.staged_overrides}</strong> staged assignment override{stats.staged_overrides === 1 ? " is" : "s are"} waiting to be published. Participants still see their
            previous match until you publish.
          </span>
        </Link>
      )}

      <section aria-label="Statistics" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Registered users" value={stats.registered_users} hint={`${stats.administrators} administrator${stats.administrators === 1 ? "" : "s"}`} icon={<Users className="size-4" aria-hidden="true" />} />
        <StatCard label="Guest accounts" value={stats.guest_accounts} hint={`${stats.deactivated_accounts} deactivated account${stats.deactivated_accounts === 1 ? "" : "s"}`} icon={<KeyRound className="size-4" aria-hidden="true" />} accent="blue" />
        <StatCard label="Active exchanges" value={stats.events_active} hint={`${stats.events_total} total · ${stats.events_archived} archived`} icon={<CalendarRange className="size-4" aria-hidden="true" />} accent="green" />
        <StatCard label="Participants" value={stats.participants_total} hint={`${stats.pending_invitations} invitation${stats.pending_invitations === 1 ? "" : "s"} pending`} icon={<Users className="size-4" aria-hidden="true" />} accent="red" />
        <StatCard label="Exchanges drawn" value={stats.events_drawn} icon={<Shuffle className="size-4" aria-hidden="true" />} />
        <StatCard label="Assignments" value={stats.assignments_total} hint={`${stats.staged_overrides} staged override${stats.staged_overrides === 1 ? "" : "s"}`} icon={<Gift className="size-4" aria-hidden="true" />} accent="red" />
        <StatCard label="Revealed" value={`${revealRate}%`} hint={`${stats.assignments_revealed} of ${stats.assignments_total} givers`} icon={<Eye className="size-4" aria-hidden="true" />} accent="green" />
        <StatCard label="Deactivated" value={stats.deactivated_accounts} icon={<UserX className="size-4" aria-hidden="true" />} accent="blue" />
      </section>

      <div className="mt-8 grid gap-6 xl:grid-cols-[1.1fr_1fr]">
        <Card>
          <CardHeader eyebrow="Coming up" title="Upcoming exchanges" action={<ButtonLink href="/admin/events" variant="ghost" size="sm">All events</ButtonLink>} />
          {stats.upcoming.length === 0 ? (
            <p className="py-8 text-center text-sm text-mist">No upcoming exchanges.</p>
          ) : (
            <ul className="divide-y divide-white/[0.05]">
              {stats.upcoming.map((e) => (
                <li key={e.id}>
                  <Link href={`/admin/events/${e.id}`} className="flex items-center gap-4 py-3.5 transition-colors hover:text-snow">
                    <div className="grid w-14 shrink-0 place-items-center rounded-xl border border-white/[0.07] bg-white/[0.02] py-2 text-center">
                      <span className="font-mono text-[0.625rem] uppercase tracking-widest text-gold-300">{formatDate(e.exchange_at, { month: "short" })}</span>
                      <span className="font-display text-xl text-snow">{formatDate(e.exchange_at, { day: "numeric" })}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-snow">{e.name}</p>
                      <p className="text-xs text-mist">
                        {e.participants} participant{e.participants === 1 ? "" : "s"} · up to {formatMoney(e.budget_max, e.currency)}
                      </p>
                    </div>
                    <EventStatusBadge status={e.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader eyebrow="Audit trail" title="Recent activity" action={<ButtonLink href="/admin/activity" variant="ghost" size="sm">View all</ButtonLink>} />
          <ActivityList rows={activity} />
        </Card>
      </div>

      <p className="mt-8 flex items-center gap-2 text-xs text-dusk">
        <ShieldCheck className="size-3.5" aria-hidden="true" /> Every page and action here is authorized on the server and recorded in the activity log.
      </p>
    </>
  );
}
