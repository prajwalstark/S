import type { ReactNode } from "react";
import { CalendarDays, Gift, Users } from "lucide-react";
import { StarMark } from "@/components/ui/logo";
import { formatBudget, formatDate } from "@/lib/format";

export type EventPreview = {
  name: string;
  organizer_name: string;
  exchange_at: string;
  budget_min: number;
  budget_max: number;
  currency: string;
  description: string | null;
  status: string;
  participant_count?: number;
};

/** The "envelope" every invitation and join link opens into. */
export function EventPreviewCard({ event, eyebrow, greeting, children }: { event: EventPreview; eyebrow: string; greeting?: ReactNode; children: ReactNode }) {
  return (
    <article className="relative mx-auto w-full max-w-2xl [animation:dialog-in_0.8s_var(--ease-cinematic)_both]">
      <div aria-hidden="true" className="absolute -inset-px rounded-[2rem] bg-[linear-gradient(160deg,rgb(232_200_130/0.55),rgb(232_200_130/0.05)_35%,transparent_60%,rgb(190_40_50/0.35))]" />
      <div className="relative overflow-hidden rounded-[2rem] bg-midnight-900/95 px-6 py-10 text-center shadow-[0_40px_120px_-40px_rgb(0_0_0/0.8)] sm:px-12 sm:py-14">
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-40 bg-[radial-gradient(60%_100%_at_50%_0%,rgb(212_175_95/0.18),transparent)]" />
        <StarMark className="relative mx-auto size-12 [animation:float_6s_ease-in-out_infinite]" />
        <p className="eyebrow relative mt-6">{eyebrow}</p>
        {greeting && <p className="relative mt-4 text-frost">{greeting}</p>}
        <h1 className="relative mt-3 font-display text-4xl font-[350] leading-[1.05] tracking-tight text-snow text-balance sm:text-5xl">{event.name}</h1>
        <p className="relative mt-3 text-sm text-mist">
          Hosted by <span className="text-frost">{event.organizer_name}</span>
        </p>
        {event.description && <p className="relative mx-auto mt-6 max-w-lg whitespace-pre-line text-frost">{event.description}</p>}

        <dl className="relative mx-auto mt-8 grid max-w-lg gap-3 text-left sm:grid-cols-3">
          <Fact icon={<CalendarDays className="size-4" aria-hidden="true" />} label="Exchange" value={formatDate(event.exchange_at, { dateStyle: "medium" })} />
          <Fact icon={<Gift className="size-4" aria-hidden="true" />} label="Budget" value={formatBudget(event.budget_min, event.budget_max, event.currency)} />
          {typeof event.participant_count === "number" && (
            <Fact icon={<Users className="size-4" aria-hidden="true" />} label="Joined so far" value={`${event.participant_count} ${event.participant_count === 1 ? "person" : "people"}`} />
          )}
        </dl>

        <div className="relative mt-10">{children}</div>
      </div>
    </article>
  );
}

function Fact({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] px-4 py-3">
      <dt className="flex items-center gap-1.5 text-xs text-mist">
        <span className="text-gold-300">{icon}</span>
        {label}
      </dt>
      <dd className="mt-1 text-sm font-medium text-snow">{value}</dd>
    </div>
  );
}

/** Full-page message for invalid, expired or closed links. */
export function LinkProblem({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mx-auto max-w-lg py-10 text-center [animation:dialog-in_0.7s_var(--ease-cinematic)_both]">
      <StarMark className="mx-auto size-10 opacity-60" />
      <h1 className="mt-6 font-display text-3xl text-snow sm:text-4xl">{title}</h1>
      <div className="mt-3 text-frost">{children}</div>
      {action && <div className="mt-8 flex flex-wrap justify-center gap-3">{action}</div>}
    </div>
  );
}
