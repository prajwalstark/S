import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Card({ className, ...props }: ComponentProps<"section">) {
  return <section className={cn("surface rounded-2xl p-6 sm:p-7", className)} {...props} />;
}

export function CardHeader({
  eyebrow,
  title,
  description,
  action,
  className,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("mb-6 flex flex-wrap items-start justify-between gap-4", className)}>
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h2 className="font-display text-xl text-snow sm:text-2xl">{title}</h2>
        {description && <p className="mt-1.5 max-w-prose text-sm text-mist">{description}</p>}
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </header>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  accent = "gold",
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  accent?: "gold" | "red" | "green" | "blue";
}) {
  const ring = {
    gold: "from-gold-400/25 text-gold-300",
    red: "from-crimson-500/25 text-crimson-300",
    green: "from-evergreen-400/25 text-evergreen-400",
    blue: "from-midnight-600/60 text-frost",
  }[accent];
  return (
    <div className="surface group relative overflow-hidden rounded-2xl p-5 transition-transform duration-500 hover:-translate-y-0.5">
      <div className={cn("pointer-events-none absolute -right-10 -top-10 size-32 rounded-full bg-gradient-to-br to-transparent opacity-60 blur-2xl", ring)} />
      <div className="flex items-start justify-between gap-3">
        <p className="text-[0.8125rem] text-mist">{label}</p>
        {icon && <span className={cn("rounded-lg bg-white/[0.04] p-2", ring.split(" ").pop())}>{icon}</span>}
      </div>
      <p className="mt-3 font-display text-3xl tabular-nums text-snow">{value}</p>
      {hint && <p className="mt-1 text-xs text-dusk">{hint}</p>}
    </div>
  );
}
