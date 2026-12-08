"use client";

import dynamic from "next/dynamic";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { QualityTier } from "@/components/three/story-context";
import { cn } from "@/lib/cn";
import { StoryCaptions } from "./story-captions";
import { FallbackStory } from "./fallback-story";
import { Hero } from "./hero";
import { ChapterRail } from "./chapter-rail";
import { STORY_FRAMES } from "./story-frames";

// The 3D world is code-split and only fetched on capable devices.
const Experience = dynamic(() => import("@/components/three/experience"), { ssr: false });

type Mode = QualityTier | "fallback" | "pending";

function detectMode(params: URLSearchParams): Mode {
  const forced = params.get("quality");
  if (forced === "fallback") return "fallback";
  if (forced === "high" || forced === "medium" || forced === "low") return forced;

  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) return "fallback";

  let renderer = "";
  try {
    const canvas = document.createElement("canvas");
    const gl = (canvas.getContext("webgl2") ?? canvas.getContext("webgl")) as WebGLRenderingContext | null;
    if (!gl) return "fallback";
    const debug = gl.getExtension("WEBGL_debug_renderer_info");
    renderer = debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : "";
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    return "fallback";
  }
  if (/swiftshader|llvmpipe|software|basic render/i.test(renderer)) return "fallback";

  const cores = nav.hardwareConcurrency ?? 4;
  const memory = nav.deviceMemory ?? 4;
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  if (coarse || small) return cores >= 8 && memory >= 6 ? "medium" : "low";
  if (cores >= 8 && memory >= 8) return "high";
  return "medium";
}

/**
 * Orchestrates the cinematic landing: smooth scrolling (Lenis), scroll → progress
 * mapping (GSAP ScrollTrigger), one damping loop shared by WebGL and the DOM
 * overlays, quality tiers, reduced motion and the non-WebGL fallback.
 */
export function LandingExperience({ children }: { children: ReactNode }) {
  const storyRef = useRef<HTMLDivElement>(null);
  const target = useRef(0);
  const progress = useRef(0);
  const [mode, setMode] = useState<Mode>("pending");
  const [reducedMotion, setReducedMotion] = useState(false);
  const [capture, setCapture] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState(true);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const frame = params.get("frame");
    // Environment detection can only run on the client, after hydration.
    /* eslint-disable react-hooks/set-state-in-effect */
    setReducedMotion(mq.matches);
    setMode(detectMode(params));
    if (frame !== null && Number.isFinite(Number(frame))) setCapture(Math.min(1, Math.max(0, Number(frame))));
    /* eslint-enable react-hooks/set-state-in-effect */
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Smooth scroll + ScrollTrigger + the shared cinematic damping.
  useEffect(() => {
    if (capture !== null) {
      target.current = capture;
      progress.current = capture;
      document.documentElement.dataset.capture = "";
      return;
    }
    gsap.registerPlugin(ScrollTrigger);
    ScrollTrigger.config({ ignoreMobileResize: true });
    const lenis = reducedMotion ? null : new Lenis({ lerp: 0.085, smoothWheel: true, wheelMultiplier: 0.9 });
    const onLenisScroll = () => ScrollTrigger.update();
    lenis?.on("scroll", onLenisScroll);
    const raf = (time: number) => lenis?.raf(time * 1000);
    gsap.ticker.add(raf);
    gsap.ticker.lagSmoothing(0);

    const trigger = ScrollTrigger.create({
      trigger: storyRef.current,
      start: "top top",
      end: "bottom bottom",
      onUpdate: (self) => {
        target.current = self.progress;
      },
    });
    target.current = trigger.progress;
    progress.current = trigger.progress;

    const damp = (_time: number, deltaMs: number) => {
      const dt = Math.min(deltaMs / 1000, 0.1);
      const k = 1 - Math.exp(-(reducedMotion ? 18 : 3.6) * dt);
      const next = progress.current + (target.current - progress.current) * k;
      progress.current = Math.abs(next - target.current) < 0.00002 ? target.current : next;
    };
    gsap.ticker.add(damp);

    // Stop rendering WebGL once the story has scrolled out of view.
    const io = new IntersectionObserver(([entry]) => setActive(entry.isIntersecting));
    if (storyRef.current) io.observe(storyRef.current);

    (window as unknown as { __lenis?: Lenis | null }).__lenis = lenis;

    return () => {
      io.disconnect();
      gsap.ticker.remove(damp);
      gsap.ticker.remove(raf);
      trigger.kill();
      lenis?.destroy();
      (window as unknown as { __lenis?: Lenis | null }).__lenis = null;
    };
  }, [reducedMotion, capture]);

  const webgl = mode === "high" || mode === "medium" || mode === "low";

  return (
    <div>
      {/* Fixed cinematic layer behind the hero and the story */}
      <div aria-hidden="true" className={cn("fixed inset-0 z-0 bg-midnight-950", !active && "invisible")}>
        <Poster visible={!webgl || !ready} />
        {webgl && (
          <div className={cn("absolute inset-0 transition-opacity duration-[1800ms] ease-[var(--ease-cinematic)]", ready ? "opacity-100" : "opacity-0")}>
            <Experience
              progress={progress}
              tier={mode}
              reducedMotion={reducedMotion}
              active={active}
              onReady={() => {
                setReady(true);
                document.documentElement.dataset.sceneReady = "";
              }}
              onTierChange={(t) => setMode(t)}
            />
          </div>
        )}
        {mode === "fallback" && <FallbackStory progress={progress} reducedMotion={reducedMotion} />}
      </div>

      <a
        href="#how-it-works"
        className="sr-only z-50 rounded-full bg-gold-300 px-4 py-2 text-sm font-medium text-midnight-950 focus:not-sr-only focus:fixed focus:left-4 focus:top-20"
      >
        Skip the story
      </a>

      <div ref={storyRef} className="relative z-10 h-[1000vh]" data-story>
        <div data-story-ui className="sticky top-0 h-svh overflow-hidden">
          <Hero progress={progress} />
          <StoryCaptions progress={progress} />
          <ChapterRail progress={progress} storyRef={storyRef} reducedMotion={reducedMotion} />
        </div>
      </div>

      <div className="relative z-20">{children}</div>
    </div>
  );
}

/** Instant poster (a still of the opening shot) shown while the 3D world streams in. */
function Poster({ visible }: { visible: boolean }) {
  return (
    <div className={cn("absolute inset-0 transition-opacity duration-[1800ms]", visible ? "opacity-100" : "opacity-0")}>
      <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_50%_100%,#1b2a5e_0%,#0a1230_45%,#03050d_100%)]" />
      <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${STORY_FRAMES[0].src})` }} />
    </div>
  );
}
