"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  CalendarRange,
  ClipboardList,
  Gauge,
  KeyRound,
  LogOut,
  Menu,
  ScrollText,
  Settings,
  Shuffle,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { StarMark } from "@/components/ui/logo";
import { cn } from "@/lib/cn";

const NAV = [
  { href: "/admin", label: "Overview", icon: Gauge, exact: true },
  { href: "/admin/events", label: "Events", icon: CalendarRange },
  { href: "/admin/participants", label: "Participants", icon: ClipboardList },
  { href: "/admin/assignments", label: "Assignments", icon: Shuffle },
  { href: "/admin/accounts", label: "All Accounts", icon: Users },
  { href: "/admin/guests", label: "Guest Accounts", icon: KeyRound },
  { href: "/admin/administrators", label: "Administrators", icon: UserCog },
  { href: "/admin/activity", label: "Activity Logs", icon: ScrollText },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

export function AdminSidebar({ name, email }: { name: string; email: string | null }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isActive = (href: string, exact?: boolean) => (exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));

  const nav = (
    <nav aria-label="Admin" className="flex flex-1 flex-col gap-1">
      {NAV.map(({ href, label, icon: Icon, exact }) => {
        const active = isActive(href, exact);
        return (
          <Link
            key={href}
            href={href}
            onClick={() => setOpen(false)}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors",
              active ? "bg-gold-400/10 text-gold-100 shadow-[inset_0_0_0_1px_rgb(226_189_115/0.25)]" : "text-mist hover:bg-white/[0.04] hover:text-snow",
            )}
          >
            <Icon className={cn("size-4 shrink-0", active ? "text-gold-300" : "text-dusk group-hover:text-frost")} aria-hidden="true" />
            {label}
          </Link>
        );
      })}
      <form action="/signout?to=admin" method="post" className="mt-auto pt-6">
        <button type="submit" className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-mist transition-colors hover:bg-white/[0.04] hover:text-crimson-300">
          <LogOut className="size-4" aria-hidden="true" /> Logout
        </button>
      </form>
    </nav>
  );

  const brand = (
    <Link href="/admin" className="flex items-center gap-2.5">
      <StarMark className="size-7" />
      <span className="leading-none">
        <span className="block font-display text-base text-snow">Secret Santa</span>
        <span className="mt-1 block font-mono text-[0.5625rem] uppercase tracking-[0.3em] text-crimson-300">Control Center</span>
      </span>
    </Link>
  );

  const who = (
    <div className="mt-4 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
      <p className="truncate text-sm text-snow">{name}</p>
      {email && <p className="truncate text-xs text-dusk">{email}</p>}
    </div>
  );

  return (
    <>
      <aside className="sticky top-0 hidden h-svh w-64 shrink-0 flex-col border-r border-white/[0.06] bg-midnight-950/80 px-4 py-6 backdrop-blur lg:flex">
        {brand}
        {who}
        <div className="mt-6 flex flex-1 flex-col overflow-y-auto">{nav}</div>
      </aside>

      <div className="sticky top-0 z-40 flex items-center justify-between border-b border-white/[0.06] bg-midnight-950/90 px-4 py-3 backdrop-blur lg:hidden">
        {brand}
        <button type="button" className="grid size-10 place-items-center rounded-full text-frost hover:bg-white/[0.06]" aria-label="Open admin menu" aria-expanded={open} onClick={() => setOpen(true)}>
          <Menu className="size-5" aria-hidden="true" />
        </button>
      </div>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 flex-col bg-midnight-950 px-4 py-5 shadow-2xl">
            <div className="flex items-center justify-between">
              {brand}
              <button type="button" className="grid size-9 place-items-center rounded-full text-frost hover:bg-white/[0.06]" aria-label="Close menu" onClick={() => setOpen(false)}>
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
            {who}
            <div className="mt-6 flex flex-1 flex-col overflow-y-auto">{nav}</div>
          </div>
        </div>
      )}
    </>
  );
}
