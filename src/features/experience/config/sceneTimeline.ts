/** Scroll-progress timing for everything that animates in the walkthrough (all values 0..1). */

/** Trapezoid fade: 0 before a, ramps to 1 at b, holds to c, back to 0 at d. Smoothstepped. */
export type Fade = readonly [number, number, number, number];

/**
 * Two checkpoints along the 3D track (journey %): 01 Exterior 0-27, door 27-48, 02 Interior 48-60,
 * chair approach 60-75, chair close-up 75-100.
 */

/** Scroll length of the walkthrough, in viewport heights (was 760 / 900). */
export const TRACK_VH = { desktop: 288, mobile: 326 };

/** Entrance door swings outward around its left hinge, fully open before the camera reaches it. */
export const DOOR = { start: 0.24, end: 0.37, angle: -1.75 };

/** The empty hero chair turns from its mirror toward the approaching camera. */
export const HERO_CHAIR = { start: 0.60, end: 0.83, from: Math.PI / 2, to: -1.5 };

/** Daylight to interior lighting blend, centred on the moment the camera crosses the threshold. */
export const LIGHT_BLEND = { start: 0.32, end: 0.49 };

export const CHAIR_HOLD = 0.985;

export const OVERLAYS: Record<'intro' | 'hint' | 'catalogue' | 'greeting', Fade> = {
  intro: [-1, -1, 0.1, 0.2],
  hint: [-1, -1, 0.012, 0.035],
  // 02 Interior: the service catalogue, usable while the camera drifts through the first stations
  catalogue: [0.51, 0.55, 0.665, 0.715],
  // final chair shot: the welcome message holds until the end of the track
  greeting: [0.84, 0.9, 2, 3],
};

/** Two checkpoints for the progress rail. */
export const SCENES = [
  { at: 0, key: 'expS1' },
  { at: 0.57, key: 'expS3' },
] as const;

export const SECTION_PROGRESS: Record<string, number> = { services: CHAIR_HOLD };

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
