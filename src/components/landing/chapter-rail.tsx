"use client";

import { useRef, type RefObject } from "react";
import { scrollStoryTo, useProgressFrame } from "@/hooks/use-progress-frame";
import { CHAPTERS, chapterAnchor } from "./chapters";

/** Vertical chapter navigation (I–VII) with a progress hairline. */
export function ChapterRail({
  progress,
  storyRef,
  reducedMotion,
}: {
  progress: RefObject<number>;
  storyRef: RefObject<HTMLDivElement | null>;
  reducedMotion: boolean;
}) {
  const rail = useRef<HTMLElement>(null);
  const fill = useRef<HTMLSpanElement>(null);
  const dots = useRef<(HTMLButtonElement | null)[]>([]);

  useProgressFrame(progress, (p) => {
    const start = CHAPTERS[0].range[0];
    const visible = p > start - 0.03;
    if (rail.current) {
      rail.current.style.opacity = visible ? "1" : "0";
      rail.current.style.pointerEvents = visible ? "auto" : "none";
    }
    if (fill.current) fill.current.style.transform = `scaleY(${Math.min(1, Math.max(0, (p - start) / (1 - start)))})`;
    let current = -1;
    CHAPTERS.forEach((c, i) => {
      if (p >= c.range[0] - 0.004) current = i;
    });
    dots.current.forEach((dot, i) => {
      if (!dot) return;
      dot.dataset.state = i === current ? "current" : i < current ? "past" : "future";
      if (i === current) dot.setAttribute("aria-current", "step");
      else dot.removeAttribute("aria-current");
    });
  });

  return (
    <nav
      ref={rail}
      aria-label="Story chapters"
      style={{ opacity: 0 }}
      className="absolute right-4 top-1/2 z-10 hidden -translate-y-1/2 transition-opacity duration-700 md:block lg:right-8"
    >
      <div className="relative flex flex-col items-end gap-5 py-1">
        <span aria-hidden="true" className="absolute right-[5px] top-0 h-full w-px bg-white/10" />
        <span ref={fill} aria-hidden="true" className="absolute right-[5px] top-0 h-full w-px origin-top bg-gold-300/70" style={{ transform: "scaleY(0)" }} />
        {CHAPTERS.map((c, i) => (
          <button
            key={c.numeral}
            ref={(el) => {
              dots.current[i] = el;
            }}
            type="button"
            data-state="future"
            onClick={() => scrollStoryTo(storyRef.current, chapterAnchor(c), reducedMotion)}
            className="group relative flex items-center gap-3 rounded-full py-0.5 pl-2 text-right"
          >
            <span className="font-mono text-[0.625rem] uppercase tracking-[0.25em] text-frost/0 transition-colors duration-500 group-hover:text-frost group-focus-visible:text-frost group-data-[state=current]:text-gold-200">
              {c.name}
            </span>
            <span className="sr-only">Chapter {c.numeral}</span>
            <span
              aria-hidden="true"
              className="relative size-[11px] rounded-full border border-white/25 bg-midnight-900 transition-all duration-500 group-hover:border-gold-300 group-data-[state=current]:scale-125 group-data-[state=current]:border-gold-300 group-data-[state=current]:bg-gold-300 group-data-[state=current]:shadow-[0_0_16px_rgb(226_189_115/0.9)] group-data-[state=past]:border-gold-400/60 group-data-[state=past]:bg-gold-500/50"
            />
          </button>
        ))}
      </div>
    </nav>
  );
}
