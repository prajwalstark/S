"use client";

import { useEffect, useRef, type ComponentProps, type ElementType } from "react";
import { cn } from "@/lib/cn";

type RevealProps<T extends ElementType> = {
  as?: T;
  delay?: number;
} & ComponentProps<T>;

/**
 * Reveal-on-scroll. Content is only hidden when scripting is enabled
 * (see `.reveal` in globals.css), so it is always readable without JS.
 */
export function Reveal<T extends ElementType = "div">({ as, delay = 0, className, style, ...props }: RevealProps<T>) {
  const ref = useRef<HTMLElement>(null);
  const Tag = (as ?? "div") as ElementType;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.dataset.shown = "";
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return <Tag ref={ref} className={cn("reveal", className)} style={{ ["--delay" as string]: `${delay}ms`, ...style }} {...props} />;
}
