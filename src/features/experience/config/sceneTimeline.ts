/** Scroll-progress timing for everything that animates in the walkthrough (all values 0..1). */

/** Trapezoid fade: 0 before a, ramps to 1 at b, holds to c, back to 0 at d. Smoothstepped. */
export type Fade = readonly [number, number, number, number];

/**
 * Four checkpoints along the 3D track (journey %): 01 Exterior 0-20, door 20-30, 02 Interior 30-45,
 * chair approach 45-55, 03 Services 55-80, 04 Visit 80-100.
 */

/** Scroll length of the walkthrough, in viewport heights (was 760 / 900). */
export const TRACK_VH = { desktop: 400, mobile: 460 };

/** Entrance door swings outward around its left hinge, fully open before the camera reaches it. */
export const DOOR = { start: 0.15, end: 0.235, angle: -1.75 };

/** The empty hero chair turns from its mirror toward the approaching camera. */
export const HERO_CHAIR = { start: 0.38, end: 0.52, from: Math.PI / 2, to: -1.5 };

/** Daylight to interior lighting blend, centred on the moment the camera crosses the threshold. */
export const LIGHT_BLEND = { start: 0.2, end: 0.31 };

/** The About-in-the-mirror scene was removed from the walkthrough; the glow never triggers. */
export const MIRROR_GLOW = { start: 5, end: 6 };

/** Digital price-list screen standing beside the hero chair: x, z of its base; the camera rests on it at `at` for `hold`. */
export const TABLET_POS: [number, number] = [2.05, -4.6];
export const TABLET = { at: 0.675, hold: 0.25 };
/** The screen stands beside the hero chair so the price list and the chair share one frame. */

export const OVERLAYS: Record<'intro' | 'hint' | 'services' | 'final', Fade> = {
  intro: [-1, -1, 0.1, 0.2],
  hint: [-1, -1, 0.012, 0.035],
  services: [0.575, 0.6, 0.79, 0.815],
  final: [0.935, 0.96, 2, 2],
};

/** Exactly four checkpoints for the progress rail. */
export const SCENES = [
  { at: 0, key: 'expS1' },
  { at: 0.36, key: 'expS3' },
  { at: 0.675, key: 'expS4' },
  { at: 1, key: 'expS7' },
] as const;

export const SECTION_PROGRESS: Record<string, number> = { services: 0.675, visit: 1 };

// ---- helpers ---------------------------------------------------------------
export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smoothstep = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
export const ramp = (p: number, a: number, b: number) => smoothstep((p - a) / (b - a));
export function fade(p: number, [a, b, c, d]: Fade) {
  if (p <= a || p >= d) return a < 0 && p <= c ? 1 : 0;
  if (p < b) return ramp(p, a, b);
  if (p <= c) return 1;
  return 1 - ramp(p, c, d);
}
