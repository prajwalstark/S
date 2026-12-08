"use client";

import { useMemo, useRef, type RefObject } from "react";
import { useProgressFrame } from "@/hooks/use-progress-frame";
import { flashAmount, smoothstep } from "@/components/three/timeline";
import { STORY_FRAMES } from "./story-frames";

/**
 * The non-WebGL story: stills rendered from the real 3D scene (scripts/render-fallback-frames.mjs),
 * cross-faded and slowly pushed in as you scroll, with CSS snow and the same light flash.
 */
export function FallbackStory({ progress, reducedMotion }: { progress: RefObject<number>; reducedMotion: boolean }) {
  const frames = useRef<(HTMLImageElement | null)[]>([]);
  const flash = useRef<HTMLDivElement>(null);

  useProgressFrame(progress, (p) => {
    let i = 0;
    while (i < STORY_FRAMES.length - 2 && p > STORY_FRAMES[i + 1].p) i++;
    const a = STORY_FRAMES[i];
    const b = STORY_FRAMES[i + 1];
    const t = Math.min(1, Math.max(0, (p - a.p) / (b.p - a.p)));
    const mix = smoothstep(0.35, 0.85, t);
    frames.current.forEach((img, k) => {
      if (!img) return;
      const visible = k === i || k === i + 1;
      img.style.opacity = !visible ? "0" : k === i ? "1" : String(mix);
      img.style.zIndex = k === i + 1 ? "2" : "1";
      if (visible && !reducedMotion) {
        const u = k === i ? t : t - 1; // -1..1 around the frame's own moment
        img.style.transform = `scale(${1.06 + 0.05 * u})`;
      }
    });
    if (flash.current) flash.current.style.opacity = String(flashAmount(p));
  });

  return (
    <div data-testid="fallback-story" className="absolute inset-0 overflow-hidden">
      {STORY_FRAMES.map((frame, k) => (
        // eslint-disable-next-line @next/next/no-img-element -- pre-rendered cinematic stills, cross-faded by hand
        <img
          key={frame.src}
          ref={(el) => {
            frames.current[k] = el;
          }}
          src={frame.src}
          alt=""
          decoding="async"
          fetchPriority={k < 2 ? "high" : "low"}
          className="absolute inset-0 size-full object-cover will-change-[opacity,transform]"
          style={{ opacity: k === 0 ? 1 : 0, transform: "scale(1.06)" }}
        />
      ))}
      <div ref={flash} className="absolute inset-0 z-[3] bg-[radial-gradient(circle_at_50%_45%,#fffaf0,#ffe6b0_45%,#f2c26b)] opacity-0" />
      {!reducedMotion && <CssSnow />}
    </div>
  );
}

function makeFlakes(count: number) {
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  return Array.from({ length: count }, () => {
    const size = 1.5 + rand() * 3.5;
    return {
      left: `${rand() * 100}%`,
      size,
      duration: `${9 + rand() * 14}s`,
      delay: `${-rand() * 20}s`,
      drift: `${(rand() - 0.5) * 120}px`,
      opacity: 0.35 + rand() * 0.55,
      blur: size > 4 ? 1.5 : 0,
    };
  });
}

/** Lightweight CSS snowfall (deterministic, GPU-composited transforms only). */
export function CssSnow({ count = 70 }: { count?: number }) {
  const flakes = useMemo(() => makeFlakes(count), [count]);

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[4] overflow-hidden">
      {flakes.map((f, i) => (
        <span
          key={i}
          className="absolute -top-4 rounded-full bg-white"
          style={{
            left: f.left,
            width: f.size,
            height: f.size,
            opacity: f.opacity,
            filter: f.blur ? `blur(${f.blur}px)` : undefined,
            animation: `snowfall ${f.duration} linear ${f.delay} infinite`,
            ["--drift" as string]: f.drift,
          }}
        />
      ))}
    </div>
  );
}
