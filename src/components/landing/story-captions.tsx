"use client";

import { useRef, type RefObject } from "react";
import { ArrowRight } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { useProgressFrame } from "@/hooks/use-progress-frame";
import { cn } from "@/lib/cn";
import { CHAPTERS, chapterVisibility } from "./chapters";

/**
 * Editorial captions for the seven chapters. All text is in the DOM (and read in
 * order by assistive tech); only its presentation follows the scroll.
 */
export function StoryCaptions({ progress }: { progress: RefObject<number> }) {
  const items = useRef<(HTMLLIElement | null)[]>([]);
  const scrim = useRef<HTMLDivElement>(null);

  useProgressFrame(progress, (p) => {
    let strongest = 0;
    CHAPTERS.forEach((chapter, i) => {
      const el = items.current[i];
      if (!el) return;
      const last = i === CHAPTERS.length - 1;
      const v = chapterVisibility(p, chapter.range, last);
      strongest = Math.max(strongest, v);
      const enter = 1 - v;
      el.style.opacity = String(v);
      el.style.transform = `translate3d(0, ${enter * 28}px, 0)`;
      el.style.filter = v < 0.995 ? `blur(${enter * 9}px)` : "";
      el.style.visibility = v < 0.002 ? "hidden" : "visible";
      el.style.pointerEvents = v > 0.6 ? "auto" : "none";
    });
    if (scrim.current) scrim.current.style.opacity = String(strongest);
  });

  return (
    <>
      <div
        ref={scrim}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0 bg-[linear-gradient(0deg,rgb(3_5_13/0.75)_0%,rgb(3_5_13/0.2)_38%,transparent_60%)]"
      />
      <ol aria-label="The story of a Secret Santa" className="pointer-events-none absolute inset-0">
        {CHAPTERS.map((c, i) => (
          <li
            key={c.numeral}
            ref={(el) => {
              items.current[i] = el;
            }}
            style={{ opacity: 0, visibility: "hidden" }}
            className={cn(
              "absolute inset-x-0 bottom-0 px-5 pb-16 sm:px-10 sm:pb-20 lg:px-16",
              c.align === "left" && "lg:right-auto lg:top-0 lg:flex lg:max-w-xl lg:flex-col lg:justify-center lg:pb-0",
              c.align === "right" && "lg:left-auto lg:top-0 lg:flex lg:max-w-xl lg:flex-col lg:justify-center lg:pb-0 lg:text-right",
              c.align === "center" && "mx-auto max-w-3xl text-center",
              i === CHAPTERS.length - 1 && "top-0 flex flex-col justify-end pb-[12vh] sm:pb-[14vh]",
            )}
          >
            <p className={cn("eyebrow mb-4 flex items-center gap-3", c.align === "center" && "justify-center", c.align === "right" && "lg:justify-end")}>
              <span className="font-display text-sm italic normal-case tracking-normal text-gold-200">{c.numeral}</span>
              <span className="h-px w-8 bg-gold-400/60" aria-hidden="true" />
              {c.name}
            </p>
            <h2
              className={cn(
                "font-display font-[350] leading-[1.02] tracking-[-0.025em] text-snow [text-shadow:0_2px_40px_rgb(3_5_13/0.7)]",
                i === CHAPTERS.length - 1 ? "text-[clamp(2.6rem,7vw,6.5rem)]" : "text-[clamp(2.1rem,4.6vw,4.25rem)]",
              )}
            >
              {i === CHAPTERS.length - 1 ? (
                <>
                  Your Secret Santa <em className="text-gold-sheen italic">is waiting.</em>
                </>
              ) : (
                c.title
              )}
            </h2>
            {c.body && (
              <p
                className={cn(
                  "mt-5 max-w-md text-base leading-relaxed text-frost/90 sm:text-lg",
                  c.align === "center" && "mx-auto",
                  c.align === "right" && "lg:ml-auto",
                )}
              >
                {c.body}
              </p>
            )}
            {i === CHAPTERS.length - 1 && (
              <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <ButtonLink href="/events/new" size="lg">
                  Create Your Secret Santa
                  <ArrowRight className="size-4 transition-transform duration-500 group-hover/btn:translate-x-1" aria-hidden="true" />
                </ButtonLink>
                <ButtonLink href="/join" size="lg" variant="secondary" className="backdrop-blur-md">
                  Join an Exchange
                </ButtonLink>
              </div>
            )}
          </li>
        ))}
      </ol>
    </>
  );
}
