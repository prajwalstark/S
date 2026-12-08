"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/cn";

export type MenuItem =
  | { label: string; icon?: ReactNode; onSelect: () => void; tone?: "danger"; disabled?: boolean; hint?: string }
  | { separator: true };

/** Small accessible actions menu (button + role="menu"), keyboard navigable. */
export function ActionMenu({ items, label = "Actions", className }: { items: MenuItem[]; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; right: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        root.current?.querySelector<HTMLButtonElement>("button[aria-haspopup]")?.focus();
      }
    };
    const onScroll = () => setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    root.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not([disabled])')?.focus();
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [open]);

  const move = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const els = Array.from(root.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([disabled])') ?? []);
    const i = els.indexOf(document.activeElement as HTMLButtonElement);
    els[(i + (e.key === "ArrowDown" ? 1 : -1) + els.length) % els.length]?.focus();
  };

  return (
    <div ref={root} className={cn("relative inline-block", className)}>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={(e) => {
          // Fixed positioning so the menu is never clipped by scrolling table containers.
          const r = e.currentTarget.getBoundingClientRect();
          const up = r.bottom > window.innerHeight - 320;
          const right = window.innerWidth - r.right;
          setPos(up ? { bottom: window.innerHeight - r.top + 4, right } : { top: r.bottom + 4, right });
          setOpen((o) => !o);
        }}
        className="grid size-9 place-items-center rounded-full text-mist transition-colors hover:bg-white/[0.06] hover:text-snow"
      >
        <MoreHorizontal className="size-4" aria-hidden="true" />
      </button>
      {open && pos && (
        <div
          id={id}
          role="menu"
          onKeyDown={move}
          style={pos}
          className="fixed z-50 min-w-56 overflow-hidden rounded-xl border border-white/10 bg-midnight-900/98 p-1 shadow-[0_20px_60px_-20px_rgb(0_0_0/0.9)] backdrop-blur [animation:dialog-in_0.18s_ease-out_both]"
        >
          {items.map((item, i) =>
            "separator" in item ? (
              <div key={`sep-${i}`} role="separator" className="my-1 h-px bg-white/[0.06]" />
            ) : (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                title={item.hint}
                onClick={() => {
                  setOpen(false);
                  item.onSelect();
                }}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm outline-none transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                  item.tone === "danger" ? "text-crimson-300 hover:bg-crimson-500/10 focus:bg-crimson-500/10" : "text-frost hover:bg-white/[0.06] hover:text-snow focus:bg-white/[0.06]",
                )}
              >
                {item.icon && <span className="shrink-0 [&>svg]:size-4">{item.icon}</span>}
                {item.label}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}
