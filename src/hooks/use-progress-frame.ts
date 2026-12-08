"use client";

import { gsap } from "gsap";
import { useEffect, useRef, type RefObject } from "react";

/**
 * Calls `onFrame` on every GSAP tick in which the shared story progress changed.
 * Used by DOM overlays to animate styles directly — no React re-renders per frame.
 */
export function useProgressFrame(progress: RefObject<number>, onFrame: (p: number) => void) {
  const callback = useRef(onFrame);
  useEffect(() => {
    callback.current = onFrame;
  });

  useEffect(() => {
    let last = Number.NaN;
    const tick = () => {
      const p = progress.current ?? 0;
      if (p === last) return;
      last = p;
      callback.current(p);
    };
    tick();
    gsap.ticker.add(tick);
    return () => gsap.ticker.remove(tick);
  }, [progress]);
}

/** Scrolls the window so the story reaches progress `p` (uses Lenis when present). */
export function scrollStoryTo(story: HTMLElement | null, p: number, reducedMotion = false) {
  if (!story) return;
  const top = story.getBoundingClientRect().top + window.scrollY;
  const y = top + p * (story.offsetHeight - window.innerHeight);
  const lenis = (window as unknown as { __lenis?: { scrollTo: (y: number, o?: object) => void } | null }).__lenis;
  if (lenis && !reducedMotion) {
    lenis.scrollTo(y, { duration: 2.4, easing: (t: number) => 1 - Math.pow(1 - t, 4) });
  } else {
    window.scrollTo({ top: y, behavior: reducedMotion ? "auto" : "smooth" });
  }
}
