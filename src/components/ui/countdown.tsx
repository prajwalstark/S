"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

function parts(target: number, now: number) {
  const diff = Math.max(0, target - now);
  return {
    done: diff === 0,
    days: Math.floor(diff / 86_400_000),
    hours: Math.floor((diff / 3_600_000) % 24),
    minutes: Math.floor((diff / 60_000) % 60),
    seconds: Math.floor((diff / 1000) % 60),
  };
}

export function Countdown({ target, className, compact, doneLabel = "It's gift time!" }: { target: string; className?: string; compact?: boolean; doneLabel?: string }) {
  const targetMs = new Date(target).getTime();
  // Rendered empty on the server to avoid hydration mismatches; ticks once mounted.
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = window.requestAnimationFrame(tick);
    const id = window.setInterval(tick, 1000);
    return () => {
      window.cancelAnimationFrame(first);
      window.clearInterval(id);
    };
  }, []);

  const p = now === null ? null : parts(targetMs, now);

  if (p?.done) {
    return <p className={cn("font-display text-xl text-gold-200", className)}>{doneLabel}</p>;
  }

  const units: [string, number | undefined][] = [
    ["Days", p?.days],
    ["Hours", p?.hours],
    ["Min", p?.minutes],
    ["Sec", p?.seconds],
  ];

  return (
    <div className={cn("flex items-stretch gap-2 sm:gap-3", className)} role="timer" aria-live="off" aria-label={p ? `${p.days} days, ${p.hours} hours, ${p.minutes} minutes remaining` : "Countdown"}>
      {units.map(([label, value]) => (
        <div
          key={label}
          className={cn(
            "relative flex flex-col items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-gradient-to-b from-white/[0.07] to-white/[0.01]",
            compact ? "min-w-12 px-2 py-1.5" : "min-w-16 px-3 py-3 sm:min-w-20",
          )}
        >
          <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-black/30" />
          <span className={cn("font-display tabular-nums text-snow", compact ? "text-lg" : "text-3xl sm:text-4xl")}>
            {value === undefined ? "––" : String(value).padStart(2, "0")}
          </span>
          <span className="font-mono text-[0.625rem] uppercase tracking-[0.2em] text-mist">{label}</span>
        </div>
      ))}
    </div>
  );
}
