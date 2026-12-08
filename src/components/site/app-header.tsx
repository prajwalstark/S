"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Gift, LayoutGrid, LogOut, Menu, Plus, ShieldCheck, UserRound, X } from "lucide-react";
import { Logo } from "@/components/ui/logo";
import { Avatar } from "@/components/ui/avatar";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";

const LINKS = [
  { href: "/dashboard", label: "Exchanges", icon: LayoutGrid },
  { href: "/wishlist", label: "Wishlist", icon: Gift },
  { href: "/account", label: "Account", icon: UserRound },
];

export function AppHeader({ name, role }: { name: string; role: "admin" | "participant" | "guest" }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`) || (href === "/dashboard" && pathname.startsWith("/events"));

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-midnight-950/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Logo href="/dashboard" subtitle={false} />
        <nav aria-label="App" className="hidden items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={active(l.href) ? "page" : undefined}
              className={cn(
                "flex items-center gap-2 rounded-full px-4 py-2 text-sm transition-colors",
                active(l.href) ? "bg-white/[0.08] text-snow" : "text-mist hover:text-snow",
              )}
            >
              <l.icon className="size-4" aria-hidden="true" />
              {l.label}
            </Link>
          ))}
          {role === "admin" && (
            <Link href="/admin" className="flex items-center gap-2 rounded-full px-4 py-2 text-sm text-gold-300 hover:text-gold-100">
              <ShieldCheck className="size-4" aria-hidden="true" />
              Admin
            </Link>
          )}
        </nav>
        <div className="flex items-center gap-2">
          {role !== "guest" && (
            <ButtonLink href="/events/new" size="sm" className="hidden sm:inline-flex">
              <Plus className="size-4" aria-hidden="true" />
              New exchange
            </ButtonLink>
          )}
          <div className="hidden items-center gap-2 pl-2 md:flex">
            <Avatar name={name} size="sm" />
            <form action="/signout" method="post">
              <button type="submit" className="flex size-9 items-center justify-center rounded-full text-mist hover:bg-white/10 hover:text-snow" aria-label="Sign out" title="Sign out">
                <LogOut className="size-4" aria-hidden="true" />
              </button>
            </form>
          </div>
          <button
            type="button"
            className="flex size-10 items-center justify-center rounded-full text-snow hover:bg-white/10 md:hidden"
            aria-expanded={open}
            aria-controls="app-mobile-nav"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
          </button>
        </div>
      </div>
      <nav id="app-mobile-nav" hidden={!open} aria-label="App mobile" className="border-t border-white/[0.06] px-4 py-3 md:hidden">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-2xl px-3 py-3 text-snow hover:bg-white/[0.06]">
            <l.icon className="size-4 text-gold-300" aria-hidden="true" />
            {l.label}
          </Link>
        ))}
        {role !== "guest" && (
          <Link href="/events/new" onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-2xl px-3 py-3 text-snow hover:bg-white/[0.06]">
            <Plus className="size-4 text-gold-300" aria-hidden="true" />
            New exchange
          </Link>
        )}
        {role === "admin" && (
          <Link href="/admin" onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-2xl px-3 py-3 text-gold-200 hover:bg-white/[0.06]">
            <ShieldCheck className="size-4" aria-hidden="true" />
            Admin
          </Link>
        )}
        <form action="/signout" method="post">
          <button type="submit" className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-snow hover:bg-white/[0.06]">
            <LogOut className="size-4 text-gold-300" aria-hidden="true" />
            Sign out
          </button>
        </form>
      </nav>
    </header>
  );
}
