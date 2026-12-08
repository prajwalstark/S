import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Logo } from "@/components/ui/logo";
import { CssSnow } from "@/components/landing/fallback-story";

const NAV = [
  {
    title: "Exchange",
    links: [
      { href: "/events/new", label: "Start an exchange" },
      { href: "/join", label: "Join with a code" },
      { href: "/dashboard", label: "Your exchanges" },
      { href: "/wishlist", label: "Your wishlist" },
    ],
  },
  {
    title: "Account",
    links: [
      { href: "/login", label: "Sign in" },
      { href: "/signup", label: "Create an account" },
      { href: "/login?mode=guest", label: "Guest sign in" },
      { href: "/forgot-password", label: "Reset password" },
    ],
  },
  {
    title: "Discover",
    links: [
      { href: "/#how-it-works", label: "How it works" },
      { href: "/#features", label: "Features" },
      { href: "/privacy", label: "Privacy" },
    ],
  },
];

const SOCIAL = [
  { href: "https://instagram.com", label: "Instagram", path: "M12 7.3a4.7 4.7 0 1 0 0 9.4 4.7 4.7 0 0 0 0-9.4Zm0 7.7a3 3 0 1 1 0-6 3 3 0 0 1 0 6Zm6-7.9a1.1 1.1 0 1 1-2.2 0 1.1 1.1 0 0 1 2.2 0ZM21 8c0-1.6-.4-3-1.6-4.1C18.3 2.7 16.9 2.4 15.3 2.3c-1.6-.1-5.1-.1-6.7 0-1.6.1-3 .4-4.1 1.6C3.3 5 2.9 6.4 2.8 8c-.1 1.6-.1 6.4 0 8 .1 1.6.5 3 1.6 4.1 1.2 1.2 2.5 1.5 4.1 1.6 1.6.1 5.1.1 6.7 0 1.6-.1 3-.4 4.1-1.6 1.2-1.2 1.5-2.5 1.6-4.1.1-1.6.1-6.4 0-8Zm-2 9.8a2.8 2.8 0 0 1-1.6 1.6c-1.1.4-3.7.3-4.9.3s-3.8.1-4.9-.3a2.8 2.8 0 0 1-1.6-1.6c-.4-1.1-.3-3.7-.3-4.9s-.1-3.8.3-4.9a2.8 2.8 0 0 1 1.6-1.6c1.1-.4 3.7-.3 4.9-.3s3.8-.1 4.9.3a2.8 2.8 0 0 1 1.6 1.6c.4 1.1.3 3.7.3 4.9s.1 3.8-.3 4.9Z" },
  { href: "https://x.com", label: "X", path: "M17.8 3h3.1l-6.7 7.6L22 21h-6.2l-4.8-6.3L5.5 21H2.4l7.2-8.2L2 3h6.3l4.4 5.8L17.8 3Zm-1.1 16.2h1.7L7.4 4.7H5.6l11.1 14.5Z" },
  { href: "https://pinterest.com", label: "Pinterest", path: "M12 2a10 10 0 0 0-3.6 19.3c-.1-.8-.2-2 0-2.9l1.2-5s-.3-.6-.3-1.5c0-1.4.8-2.4 1.8-2.4.8 0 1.2.6 1.2 1.4 0 .9-.5 2.1-.8 3.3-.2 1 .5 1.8 1.5 1.8 1.8 0 3.2-1.9 3.2-4.6 0-2.4-1.7-4.1-4.2-4.1-2.9 0-4.5 2.1-4.5 4.4 0 .9.3 1.8.8 2.3.1.1.1.2.1.3l-.3 1.2c0 .2-.2.2-.4.1-1.3-.6-2.1-2.5-2.1-4 0-3.3 2.4-6.3 6.9-6.3 3.6 0 6.4 2.6 6.4 6 0 3.6-2.3 6.5-5.4 6.5-1.1 0-2.1-.6-2.4-1.2l-.7 2.5c-.2.9-.9 2.1-1.3 2.8A10 10 0 1 0 12 2Z" },
];

export function SiteFooter() {
  return (
    <footer className="relative overflow-hidden bg-midnight-950 text-frost">
      {/* Night sky with the guiding star */}
      <div className="relative px-5 pb-0 pt-36 text-center sm:px-10 sm:pt-44">
        <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(80%_60%_at_50%_100%,#1d2c5e_0%,#09102a_55%,var(--color-midnight-950)_100%)]" />
        <div aria-hidden="true" className="absolute inset-0 opacity-70 [background-image:radial-gradient(1px_1px_at_12%_22%,#fff,transparent),radial-gradient(1px_1px_at_28%_64%,#fff,transparent),radial-gradient(1.5px_1.5px_at_44%_18%,#fff,transparent),radial-gradient(1px_1px_at_67%_38%,#fff,transparent),radial-gradient(1px_1px_at_81%_12%,#fff,transparent),radial-gradient(1.5px_1.5px_at_91%_54%,#fff,transparent),radial-gradient(1px_1px_at_6%_48%,#fff,transparent),radial-gradient(1px_1px_at_57%_8%,#fff,transparent)]" />
        <CssSnow count={46} />

        <div className="relative mx-auto max-w-4xl">
          <div aria-hidden="true" className="relative mx-auto mb-10 size-24">
            <div className="absolute inset-0 rounded-full bg-gold-300/40 blur-2xl [animation:twinkle_4s_ease-in-out_infinite]" />
            <svg viewBox="0 0 100 100" className="relative size-full animate-twinkle drop-shadow-[0_0_24px_rgb(255_230_170/0.9)]">
              <defs>
                <linearGradient id="footer-star" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#fffaf0" />
                  <stop offset="0.6" stopColor="#f2d48f" />
                  <stop offset="1" stopColor="#c99d4c" />
                </linearGradient>
              </defs>
              <path d="M50 4c1.7 18 6.3 29.5 13.8 34.4C71.3 43.3 81 45 96 50c-15 5-24.7 6.7-32.2 11.6C56.3 66.5 51.7 78 50 96c-1.7-18-6.3-29.5-13.8-34.4C28.7 56.7 19 55 4 50c15-5 24.7-6.7 32.2-11.6C43.7 33.5 48.3 22 50 4Z" fill="url(#footer-star)" />
            </svg>
          </div>
          <h2 className="font-display text-[clamp(2.5rem,6.6vw,6rem)] font-[350] leading-[0.98] tracking-[-0.035em] text-snow">
            The Best Gifts Aren&apos;t <em className="text-gold-sheen italic">Always Wrapped.</em>
          </h2>
          <p className="mx-auto mt-6 max-w-md text-lg text-frost">They&apos;re the memories we create together.</p>
          <ButtonLink href="/events/new" size="lg" variant="festive" className="mt-10 uppercase tracking-[0.18em]">
            Start your Secret Santa
            <ArrowRight className="size-4 transition-transform duration-500 group-hover/btn:translate-x-1" aria-hidden="true" />
          </ButtonLink>
        </div>

        {/* Snowy landscape */}
        <svg aria-hidden="true" viewBox="0 0 1440 360" preserveAspectRatio="none" className="relative mt-24 block h-[22vw] min-h-40 w-[calc(100%+2.5rem)] -mx-5 sm:-mx-10 sm:w-[calc(100%+5rem)]">
          <defs>
            <linearGradient id="snow-far" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#24346a" />
              <stop offset="1" stopColor="#0e1838" />
            </linearGradient>
            <linearGradient id="snow-near" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#e9eef9" />
              <stop offset="1" stopColor="#9fb0d6" />
            </linearGradient>
            <radialGradient id="window" cx="0.5" cy="0.5" r="0.5">
              <stop offset="0" stopColor="#ffd88a" />
              <stop offset="1" stopColor="#ffb347" stopOpacity="0" />
            </radialGradient>
          </defs>
          <path d="M0 210 C180 150 320 190 480 160 S800 120 980 170 S1280 130 1440 180 V360 H0Z" fill="url(#snow-far)" />
          {[90, 140, 300, 340, 620, 1060, 1110, 1290, 1340, 1390].map((x, i) => (
            <path key={x} d={`M${x} ${150 + (i % 3) * 14} l${16 + (i % 2) * 6} ${54} h${-32 - (i % 2) * 12} Z`} fill="#0a1430" />
          ))}
          {/* cabin with warm windows */}
          <g transform="translate(760 150)">
            <circle cx="30" cy="40" r="70" fill="url(#window)" opacity="0.35" />
            <path d="M0 40 L30 14 L60 40 V78 H0Z" fill="#0b1431" />
            <path d="M-6 42 L30 10 L66 42" stroke="#e9eef9" strokeWidth="5" fill="none" strokeLinecap="round" />
            <rect x="12" y="50" width="11" height="12" fill="#ffcf7a" />
            <rect x="37" y="50" width="11" height="12" fill="#ffcf7a" />
          </g>
          <path d="M0 270 C220 230 420 280 640 250 S1060 220 1240 260 S1380 250 1440 240 V360 H0Z" fill="url(#snow-near)" />
          <path d="M0 310 C300 290 520 320 760 300 S1200 290 1440 305 V360 H0Z" fill="#f8f5ef" />
        </svg>
      </div>

      <div className="relative bg-[#f8f5ef] px-5 pb-10 text-midnight-800 sm:px-10 lg:px-16">
        <div className="mx-auto grid max-w-[90rem] gap-12 pt-6 lg:grid-cols-[1.2fr_2fr]">
          <div>
            <div className="[&_.text-snow]:text-midnight-900 [&_.text-gold-300\/80]:text-crimson-600">
              <Logo />
            </div>
            <p className="mt-5 max-w-xs text-sm leading-relaxed text-midnight-600">
              A cinematic, private Secret Santa for families, friends and teams. Made with care for the most wonderful time of the year.
            </p>
            <ul className="mt-6 flex gap-2" aria-label="Social media">
              {SOCIAL.map((s) => (
                <li key={s.label}>
                  <a
                    href={s.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={s.label}
                    className="flex size-10 items-center justify-center rounded-full border border-midnight-800/15 text-midnight-700 transition-colors hover:border-crimson-500 hover:bg-crimson-500 hover:text-snow"
                  >
                    <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden="true">
                      <path d={s.path} />
                    </svg>
                  </a>
                </li>
              ))}
            </ul>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {NAV.map((group) => (
              <div key={group.title}>
                <p className="font-mono text-[0.625rem] uppercase tracking-[0.3em] text-crimson-600">{group.title}</p>
                <ul className="mt-4 space-y-2.5">
                  {group.links.map((l) => (
                    <li key={l.href}>
                      <Link href={l.href} className="text-sm text-midnight-700 transition-colors hover:text-crimson-600">
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className="mx-auto mt-14 flex max-w-[90rem] flex-col justify-between gap-3 border-t border-midnight-800/10 pt-6 text-xs text-dusk sm:flex-row">
          <p>© {new Date().getFullYear()} Secret Santa — The Magic of Giving.</p>
          <p>Wishing you a warm and wonderful season.</p>
        </div>
      </div>
    </footer>
  );
}
