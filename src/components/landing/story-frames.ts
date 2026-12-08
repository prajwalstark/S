/**
 * Story moments rendered to stills for the non-WebGL fallback and the instant
 * poster. Regenerate with `npm run render:fallback` after changing the 3D scene.
 */
export const STORY_FRAME_POINTS = [0, 0.135, 0.205, 0.3, 0.37, 0.45, 0.505, 0.585, 0.665, 0.735, 0.79, 0.85, 0.925, 0.995] as const;

export const STORY_FRAMES = STORY_FRAME_POINTS.map((p, i) => ({
  p,
  src: `/story/frame-${String(i).padStart(2, "0")}.jpg`,
}));
