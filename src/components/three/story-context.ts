"use client";

import { createContext, useContext, type RefObject } from "react";

export type QualityTier = "high" | "medium" | "low";

export type StoryState = {
  /** Cinematically damped scroll progress (0..1), shared by the canvas and the DOM overlays. */
  progress: RefObject<number>;
  tier: QualityTier;
  reducedMotion: boolean;
};

export const StoryContext = createContext<StoryState | null>(null);

export function useStory() {
  const ctx = useContext(StoryContext);
  if (!ctx) throw new Error("useStory must be used inside <StoryContext>");
  return ctx;
}

export const TIER_SETTINGS = {
  high: { trees: 720, houses: 18, snow: 5200, gold: 1100, stars: 2600, dpr: [1, 1.75] as [number, number], shadows: true, dof: true, segments: 28 },
  medium: { trees: 460, houses: 14, snow: 3200, gold: 800, stars: 2000, dpr: [1, 1.35] as [number, number], shadows: false, dof: false, segments: 22 },
  low: { trees: 240, houses: 10, snow: 1500, gold: 450, stars: 1200, dpr: [0.85, 1.15] as [number, number], shadows: false, dof: false, segments: 14 },
} satisfies Record<QualityTier, unknown>;
