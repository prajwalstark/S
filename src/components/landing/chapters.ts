import { SCENES, type Range } from "@/components/three/timeline";

export type Chapter = {
  numeral: string;
  name: string;
  title: string;
  body?: string;
  range: Range;
  align: "left" | "right" | "center";
};

/** The seven chapters of the scroll story, in step with the 3D timeline. */
export const CHAPTERS: Chapter[] = [
  {
    numeral: "I",
    name: "The Wish",
    title: "Every gift begins as a secret.",
    body: "Somewhere in the dark, a small box waits — wrapped with care, holding someone's name.",
    range: SCENES.present,
    align: "left",
  },
  {
    numeral: "II",
    name: "The Anticipation",
    title: "Turned over, again and again.",
    body: "Ribbon, gold and the quiet thrill of not knowing what's inside.",
    range: SCENES.rotate,
    align: "right",
  },
  {
    numeral: "III",
    name: "The Reveal",
    title: "And then — a little light.",
    body: "The paper falls away. What was hidden begins to glow.",
    range: SCENES.unfold,
    align: "left",
  },
  {
    numeral: "IV",
    name: "The Journey",
    title: "Through the snow-hushed forest.",
    body: "Follow the lanterns. Every exchange is a path that leads people back to each other.",
    range: SCENES.forest,
    align: "center",
  },
  {
    numeral: "V",
    name: "The Gathering",
    title: "One by one, the lights come on.",
    body: "Family, friends, colleagues — every name you add brings a little more light.",
    range: SCENES.tree,
    align: "left",
  },
  {
    numeral: "VI",
    name: "The Exchange",
    title: "A gift for every name.",
    body: "Everyone gives once and receives once — matched at random, kept perfectly secret.",
    range: SCENES.gifts,
    align: "right",
  },
  {
    numeral: "VII",
    name: "Your Turn",
    title: "Your Secret Santa is waiting.",
    range: SCENES.golden,
    align: "center",
  },
];

/** Opacity of a chapter caption at story progress p. */
export function chapterVisibility(p: number, range: Range, last = false) {
  const len = range[1] - range[0];
  const a = range[0] + len * 0.08;
  const b = range[1] - len * 0.06;
  const d = len * 0.22;
  const fadeIn = clamp01((p - a) / d);
  const fadeOut = last ? 0 : clamp01((p - (b - d)) / d);
  return ease(fadeIn) * (1 - ease(fadeOut));
}

/** Mid-point of a chapter, used for chapter navigation. */
export const chapterAnchor = (c: Chapter) => c.range[0] + (c.range[1] - c.range[0]) * (c.numeral === "VII" ? 0.98 : 0.5);

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const ease = (t: number) => t * t * (3 - 2 * t);
