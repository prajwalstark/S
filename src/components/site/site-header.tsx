"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/ui/logo";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";

const NAV = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#features", label: "Features" },
  { href: "/join", label: "Join an exchange" },
];

export function SiteHeader({ signedIn = false }: { signedIn?: boolean }) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="fixed inset-x-0 top-0 z-40 px-3 pt-3 sm:px-5 sm:pt-4">
      <div
        className={cn(
          "mx-auto flex h-14 max-w-[90rem] items-center justify-between rounded-full px-3 pl-4 transition-all duration-700 ease-[var(--ease-cinematic)] sm:h-16 sm:px-4 sm:pl-6",
          scrolled || open ? "glass shadow-[0_20px_60px_-30px_rgb(0_0_0/0.8)]" : "border border-transparent",
        )}
      >
        <Logo />
        <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-full px-4 py-2 text-sm text-frost transition-colors duration-300 hover:bg-white/[0.06] hover:text-snow"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          {signedIn ? (
            <ButtonLink href="/dashboard" size="sm" variant="secondary" className="hidden sm:inline-flex">
              Dashboard
            </ButtonLink>
          ) : (
            <Link href="/login" className="hidden rounded-full px-4 py-2 text-sm text-frost transition-colors hover:text-snow sm:inline-flex">
              Sign in
            </Link>
          )}
          <ButtonLink href="/events/new" size="sm" className="hidden sm:inline-flex">
            Start an exchange
          </ButtonLink>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? "Close menu" : "Open menu"}
            className="inline-flex size-10 items-center justify-center rounded-full text-snow hover:bg-white/10 md:hidden"
          >
            {open ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
          </button>
        </div>
      </div>

      <div
        id="mobile-nav"
        hidden={!open}
        className="glass mx-auto mt-2 max-w-[90rem] rounded-3xl p-3 [animation:dialog-in_0.4s_var(--ease-cinematic)] md:hidden"
      >
        <nav aria-label="Mobile" className="flex flex-col">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className="rounded-2xl px-4 py-3 text-snow hover:bg-white/[0.06]">
              {item.label}
            </Link>
          ))}
          <Link href={signedIn ? "/dashboard" : "/login"} onClick={() => setOpen(false)} className="rounded-2xl px-4 py-3 text-snow hover:bg-white/[0.06]">
            {signedIn ? "Dashboard" : "Sign in"}
          </Link>
          <ButtonLink href="/events/new" className="mt-2" onClick={() => setOpen(false)}>
            Start an exchange
          </ButtonLink>
        </nav>
      </div>
    </header>
  );
}
