import Link from "next/link";
import { cn } from "@/lib/cn";

export function StarMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn("size-8", className)} aria-hidden="true">
      <defs>
        <radialGradient id="star-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff6dc" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#e2bd73" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="star-fill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fbf3df" />
          <stop offset="55%" stopColor="#e2bd73" />
          <stop offset="100%" stopColor="#a3803b" />
        </linearGradient>
      </defs>
      <circle cx="20" cy="20" r="19" fill="url(#star-glow)" opacity="0.35" />
      <path
        d="M20 3.5c.6 6.9 2.4 11.3 5.3 13.2 2.9 1.9 6.7 2.6 11.2 3.3-4.5.7-8.3 1.4-11.2 3.3-2.9 1.9-4.7 6.3-5.3 13.2-.6-6.9-2.4-11.3-5.3-13.2C11.8 21.4 8 20.7 3.5 20c4.5-.7 8.3-1.4 11.2-3.3C17.6 14.8 19.4 10.4 20 3.5Z"
        fill="url(#star-fill)"
      />
    </svg>
  );
}

export function Logo({ href = "/", className, subtitle = true }: { href?: string; className?: string; subtitle?: boolean }) {
  return (
    <Link href={href} className={cn("group inline-flex items-center gap-2.5", className)} aria-label="Secret Santa — home">
      <StarMark className="size-8 transition-transform duration-700 ease-[var(--ease-cinematic)] group-hover:rotate-45" />
      <span className="leading-none">
        <span className="block font-display text-lg tracking-tight text-snow">Secret Santa</span>
        {subtitle && <span className="mt-1 block font-mono text-[0.5625rem] uppercase tracking-[0.3em] text-gold-300/80">The Magic of Giving</span>}
      </span>
    </Link>
  );
}
