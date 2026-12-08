import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import type { AccountStatus, EventStatus, ParticipantStatus } from "@/lib/types";

export function AdminPageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
      <div className="min-w-0">
        {eyebrow && <p className="mb-2 font-mono text-[0.625rem] uppercase tracking-[0.3em] text-gold-300/80">{eyebrow}</p>}
        <h1 className="font-display text-3xl tracking-tight text-snow sm:text-4xl">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm text-mist">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/** Responsive table shell: scrolls horizontally on small screens, sticky header. */
export function DataTable({ children, className, caption }: { children: ReactNode; className?: string; caption?: string }) {
  return (
    <div className={cn("surface overflow-hidden rounded-2xl", className)}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
          {caption && <caption className="sr-only">{caption}</caption>}
          {children}
        </table>
      </div>
    </div>
  );
}

export function Th({ className, ...props }: ComponentProps<"th">) {
  return <th scope="col" className={cn("border-b border-white/[0.06] bg-white/[0.02] px-4 py-3 text-xs font-medium uppercase tracking-wider text-dusk", className)} {...props} />;
}

export function Td({ className, ...props }: ComponentProps<"td">) {
  return <td className={cn("border-b border-white/[0.04] px-4 py-3.5 align-middle text-frost", className)} {...props} />;
}

export function EmptyRow({ colSpan, children }: { colSpan: number; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-14 text-center text-sm text-mist">
        {children}
      </td>
    </tr>
  );
}

/** GET filter form — keeps filters in the URL so views are shareable and server-rendered. */
export function FilterBar({ children, q, placeholder = "Search…" }: { children?: ReactNode; q?: string; placeholder?: string }) {
  return (
    <form className="mb-5 flex flex-wrap items-center gap-2" role="search">
      <label className="relative min-w-56 flex-1">
        <span className="sr-only">Search</span>
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-dusk" aria-hidden="true" />
        <input
          name="q"
          defaultValue={q}
          placeholder={placeholder}
          className="h-10 w-full rounded-full border border-white/10 bg-midnight-950/60 pl-10 pr-4 text-sm text-snow outline-none placeholder:text-dusk focus:border-gold-400/60"
        />
      </label>
      {children}
      <button type="submit" className="h-10 rounded-full border border-white/10 px-4 text-sm text-frost hover:bg-white/[0.06]">
        Apply
      </button>
    </form>
  );
}

export function FilterSelect({ name, value, options, label }: { name: string; value?: string; options: { value: string; label: string }[]; label: string }) {
  return (
    <label>
      <span className="sr-only">{label}</span>
      <select
        name={name}
        defaultValue={value ?? ""}
        className="h-10 rounded-full border border-white/10 bg-midnight-950/60 px-4 text-sm text-frost outline-none focus:border-gold-400/60"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

const EVENT_TONE: Record<EventStatus, "gold" | "green" | "blue" | "muted"> = { planning: "blue", drawn: "gold", completed: "green", archived: "muted" };
const EVENT_LABEL: Record<EventStatus, string> = { planning: "Planning", drawn: "Names drawn", completed: "Completed", archived: "Archived" };
export function EventStatusBadge({ status }: { status: EventStatus }) {
  return (
    <Badge tone={EVENT_TONE[status]} dot>
      {EVENT_LABEL[status]}
    </Badge>
  );
}

export function SeatStatusBadge({ status }: { status: ParticipantStatus }) {
  return status === "joined" ? (
    <Badge tone="green">Joined</Badge>
  ) : status === "declined" ? (
    <Badge tone="muted">Declined</Badge>
  ) : (
    <Badge tone="neutral">Invited</Badge>
  );
}

export function AccountStatusBadge({ status }: { status: AccountStatus }) {
  return status === "active" ? (
    <Badge tone="green" dot>
      Active
    </Badge>
  ) : (
    <Badge tone="red" dot>
      Deactivated
    </Badge>
  );
}

export function Pagination({ page, pageSize, total, hrefFor }: { page: number; pageSize: number; total: number; hrefFor: (page: number) => string }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  const link = "rounded-full border border-white/10 px-4 py-2 text-sm text-frost hover:bg-white/[0.06]";
  return (
    <nav aria-label="Pagination" className="mt-5 flex items-center justify-between text-sm text-mist">
      <span>
        Page {page} of {pages} · {total} entries
      </span>
      <div className="flex gap-2">
        {page > 1 && (
          <Link className={link} href={hrefFor(page - 1)}>
            Previous
          </Link>
        )}
        {page < pages && (
          <Link className={link} href={hrefFor(page + 1)}>
            Next
          </Link>
        )}
      </div>
    </nav>
  );
}
