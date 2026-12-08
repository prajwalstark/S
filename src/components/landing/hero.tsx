"use client";

import { Fragment, useRef, type RefObject } from "react";
import { ArrowRight } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { useProgressFrame } from "@/hooks/use-progress-frame";
import { smoothstep } from "@/components/three/timeline";

const HEADLINE = ["Make", "Christmas", "A", "Little", "More"];

export function Hero({ progress }: { progress: RefObject<number> }) {
  const content = useRef<HTMLDivElement>(null);
  const cue = useRef<HTMLDivElement>(null);

  useProgressFrame(progress, (p) => {
    const out = smoothstep(0.012, 0.072, p);
    if (content.current) {
      content.current.style.opacity = String(1 - out);
      content.current.style.transform = `translate3d(0, ${-out * 70}px, 0)`;
      content.current.style.filter = out > 0.01 ? `blur(${out * 10}px)` : "";
      content.current.style.visibility = out >= 0.999 ? "hidden" : "visible";
    }
    if (cue.current) cue.current.style.opacity = String(1 - smoothstep(0.002, 0.02, p));
  });

  return (
    <section aria-labelledby="hero-title" className="absolute inset-0 flex flex-col">
      {/* legibility scrims over the 3D world */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgb(3_5_13/0.55)_0%,transparent_28%,transparent_52%,rgb(3_5_13/0.78)_100%)]" />

      <div ref={content} className="relative mx-auto flex w-full max-w-[90rem] flex-1 flex-col justify-end px-5 pb-28 sm:px-10 sm:pb-32 lg:px-16">
        <p className="eyebrow rise-in mb-6 flex items-center gap-3" style={{ ["--delay" as string]: "200ms" }}>
          <span className="h-px w-10 bg-gold-400/70" aria-hidden="true" />
          Secret Santa · The Magic of Giving
        </p>
        <h1
          id="hero-title"
          className="max-w-[14ch] font-display text-[clamp(3.1rem,9.2vw,8.75rem)] font-[350] leading-[0.92] tracking-[-0.035em] text-snow [text-shadow:0_4px_60px_rgb(3_5_13/0.6)]"
        >
          {HEADLINE.map((word, i) => (
            <Fragment key={word + i}>
              <span className="rise-in inline-block" style={{ ["--delay" as string]: `${320 + i * 90}ms` }}>
                {word}
              </span>{" "}
            </Fragment>
          ))}
          <span className="rise-in inline-block italic" style={{ ["--delay" as string]: `${320 + HEADLINE.length * 90}ms` }}>
            <span className="text-gold-sheen pr-1">Magical.</span>
          </span>
        </h1>
        <div className="mt-8 flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <p className="rise-in max-w-md text-base leading-relaxed text-frost sm:text-lg" style={{ ["--delay" as string]: "1000ms" }}>
            Bring your favorite people together. Exchange surprises. Create memories that last forever.
          </p>
          <div className="rise-in flex flex-col gap-3 sm:flex-row" style={{ ["--delay" as string]: "1150ms" }}>
            <ButtonLink href="/events/new" size="lg" variant="primary">
              Create Your Secret Santa
              <ArrowRight className="size-4 transition-transform duration-500 group-hover/btn:translate-x-1" aria-hidden="true" />
            </ButtonLink>
            <ButtonLink href="/join" size="lg" variant="secondary" className="backdrop-blur-md">
              Join an Exchange
            </ButtonLink>
          </div>
        </div>
      </div>

      <div ref={cue} className="fade-in absolute inset-x-0 bottom-6 flex flex-col items-center gap-3" style={{ ["--delay" as string]: "1600ms" }}>
        <span className="font-mono text-[0.625rem] uppercase tracking-[0.42em] text-frost/80">Scroll to discover the magic</span>
        <span aria-hidden="true" className="relative block h-10 w-px overflow-hidden bg-white/10">
          <span className="absolute inset-0 bg-gold-300 [animation:scroll-cue_2.4s_var(--ease-soft)_infinite]" />
        </span>
      </div>
    </section>
  );
}
