/**
 * The cinematic timeline. One scroll-driven value p ∈ [0, 1] spans the hero and
 * the seven story scenes. Everything in the 3D world is a pure function of p
 * (plus a little idle time), which keeps the experience perfectly scrubbable
 * forwards and backwards.
 */

export type Range = readonly [number, number];

export const SCENES = {
  hero: [0, 0.1],
  rise: [0.1, 0.17],
  present: [0.17, 0.28], // 1 · a present floats in the dark
  rotate: [0.28, 0.4], //   2 · it turns; golden particles orbit
  unfold: [0.4, 0.52], //   3 · wrapping unfolds, an ornament glows
  dive: [0.52, 0.548], //      flash through the ornament's light
  forest: [0.548, 0.69], // 4 · travelling through the snowy forest
  tree: [0.69, 0.8], //     5 · the tree emerges, lights one by one
  gifts: [0.8, 0.9], //     6 · gifts rise and float
  golden: [0.9, 1], //      7 · into the golden gift
} as const satisfies Record<string, Range>;

export type SceneName = keyof typeof SCENES;

export const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
export const easeInCubic = (t: number) => t * t * t;
export const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;
export const easeOutExpo = (t: number) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t));

/** Local 0..1 progress of a scene. */
export function local(p: number, range: Range) {
  return clamp((p - range[0]) / (range[1] - range[0]));
}

/** Bell-shaped presence of a scene: fades in over `fade` of its length and out again. */
export function presence(p: number, range: Range, fade = 0.15) {
  const t = (p - range[0]) / (range[1] - range[0]);
  if (t < -fade || t > 1 + fade) return 0;
  return smoothstep(-fade, fade, t) * (1 - smoothstep(1 - fade, 1 + fade, t));
}

/* ─────────────────────────────── World layout ─────────────────────────────── */

export const TREE_POSITION = [0, 0, -40] as const;
export const TREE_HEIGHT = 24;
export const CLEARING_RADIUS = 26;
export const STAGE_Y = 120;
export const GOLDEN_GIFT_POSITION = [0, 6, -27] as const;

/** The forest path the camera travels along. */
export function pathX(z: number) {
  const fade = smoothstep(-14, 6, z);
  return Math.sin(z * 0.045) * 3.2 * fade;
}

/** Gentle snowy terrain, flattened along the forest path and in the clearing. */
export function terrainHeight(x: number, z: number) {
  const dist = Math.hypot(x - TREE_POSITION[0], z - TREE_POSITION[2]);
  const awayFromClearing = smoothstep(CLEARING_RADIUS * 0.7, CLEARING_RADIUS * 1.5, dist);
  const awayFromPath = z < -18 ? 1 : smoothstep(3.5, 13, Math.abs(x - pathX(z)));
  const hills =
    Math.sin(x * 0.045) * Math.cos(z * 0.038) * 2.2 +
    Math.sin((x + z) * 0.021) * 1.6 +
    Math.cos(x * 0.11 + z * 0.07) * 0.45 +
    1.2;
  return hills * Math.min(awayFromClearing, awayFromPath);
}

/* ─────────────────────────────── Camera path ─────────────────────────────── */

type Vec3 = readonly [number, number, number];
type Key = { p: number; pos: Vec3; look: Vec3; ease?: (t: number) => number };

const FOREST_START_Z = 82;
const FOREST_END_Z = -6;

const KEYS: Key[] = [
  { p: 0, pos: [0, 5.2, 64], look: [0, 10.5, -40] },
  { p: SCENES.hero[1], pos: [0, 7.6, 49], look: [0, 13, -40], ease: easeInOutSine },
  { p: SCENES.rise[1], pos: [0, STAGE_Y + 0.4, 10.5], look: [0, STAGE_Y + 0.15, 0], ease: easeInOutCubic },
  { p: SCENES.present[1], pos: [0.8, STAGE_Y + 0.7, 6.4], look: [0, STAGE_Y + 0.1, 0], ease: easeInOutSine },
  { p: SCENES.rotate[1], pos: [-1.3, STAGE_Y + 1.5, 5.8], look: [0, STAGE_Y + 0.25, 0], ease: easeInOutSine },
  { p: SCENES.unfold[1], pos: [0, STAGE_Y + 2.1, 4.6], look: [0, STAGE_Y + 0.95, 0], ease: easeInOutSine },
  { p: SCENES.dive[1] - 0.0005, pos: [0, STAGE_Y + 1.28, 1.05], look: [0, STAGE_Y + 1.25, 0], ease: easeInCubic },
  // ── cut (hidden by the light flash) ──
  { p: SCENES.dive[1], pos: [pathX(FOREST_START_Z), 2.3, FOREST_START_Z], look: [0, 2.8, 40] },
  { p: SCENES.forest[1], pos: [pathX(FOREST_END_Z), 2.7, FOREST_END_Z], look: [0, 7, -40] },
  { p: SCENES.tree[1], pos: [3.2, 5.2, -19], look: [0, 12.5, -40], ease: easeInOutSine },
  { p: SCENES.gifts[1], pos: [0, 6.6, -13.5], look: [0, 8.2, -32], ease: easeInOutSine },
  { p: 1, pos: [0, GOLDEN_GIFT_POSITION[1] + 0.35, GOLDEN_GIFT_POSITION[2] + 2.7], look: [0, GOLDEN_GIFT_POSITION[1] + 0.1, GOLDEN_GIFT_POSITION[2]], ease: easeInOutCubic },
];

export type CameraPose = { pos: [number, number, number]; look: [number, number, number] };

export function cameraPose(p: number, out: CameraPose = { pos: [0, 0, 0], look: [0, 0, 0] }): CameraPose {
  const t = clamp(p);
  let i = 0;
  while (i < KEYS.length - 2 && t > KEYS[i + 1].p) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const span = b.p - a.p;
  const raw = span <= 0 ? 1 : clamp((t - a.p) / span);
  const k = (b.ease ?? ((x: number) => x))(raw);

  for (let j = 0; j < 3; j++) {
    out.pos[j] = lerp(a.pos[j], b.pos[j], k);
    out.look[j] = lerp(a.look[j], b.look[j], k);
  }

  // Travelling the forest: follow the winding path with a gentle walking bob.
  if (t >= SCENES.forest[0] && t <= SCENES.forest[1]) {
    const z = lerp(FOREST_START_Z, FOREST_END_Z, easeInOutSine(local(t, SCENES.forest)));
    out.pos[2] = z;
    out.pos[0] = pathX(z);
    out.pos[1] = 2.3 + local(t, SCENES.forest) * 0.4 + Math.sin(z * 0.35) * 0.06;
    out.look[0] = pathX(z - 14) * 0.9;
    out.look[2] = z - 30;
  }
  return out;
}

/** How "outdoors" the camera is (1 in the world, 0 up in the dark stage). */
export function outdoorAmount(p: number) {
  if (p <= SCENES.hero[1]) return 1;
  if (p < SCENES.rise[1]) return 1 - smoothstep(SCENES.rise[0], SCENES.rise[1], p);
  if (p < SCENES.dive[1]) return 0;
  return 1;
}

/** Intensity of the full-screen light flash used to hide the stage → forest cut. */
export function flashAmount(p: number) {
  const center = SCENES.dive[1];
  const before = smoothstep(SCENES.dive[0] + 0.012, center, p);
  const after = 1 - smoothstep(center, center + 0.022, p);
  return p < center ? before : after;
}

/** Fraction of the giant tree's lights that are on. */
export function treeLights(p: number) {
  if (p < SCENES.rise[1]) return 1; // the establishing shot glows
  if (p < SCENES.tree[0]) return 0;
  return easeOutCubic(local(p, SCENES.tree)) * 1.0001;
}
