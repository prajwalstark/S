import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type Tone = "neutral" | "gold" | "red" | "green" | "blue" | "muted";

export function Badge({ tone = "neutral", children, className, dot }: { tone?: Tone; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[0.75rem] font-medium",
        tone === "neutral" && "border-white/10 bg-white/[0.05] text-frost",
        tone === "gold" && "border-gold-400/30 bg-gold-400/10 text-gold-200",
        tone === "red" && "border-crimson-400/30 bg-crimson-500/10 text-crimson-300",
        tone === "green" && "border-evergreen-400/30 bg-evergreen-500/15 text-evergreen-400",
        tone === "blue" && "border-sky-300/20 bg-sky-400/10 text-sky-200",
        tone === "muted" && "border-white/5 bg-transparent text-dusk",
        className,
      )}
    >
      {dot && <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />}
      {children}
    </span>
  );
}
