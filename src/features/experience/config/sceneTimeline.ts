/** Scroll-progress timing for everything that animates in the walkthrough (all values 0..1). */

/** Trapezoid fade: 0 before a, ramps to 1 at b, holds to c, back to 0 at d. Smoothstepped. */
export type Fade = readonly [number, number, number, number];

/** Scroll length of the walkthrough, in viewport heights. */
export const TRACK_VH = { desktop: 760, mobile: 900 };

/** Entrance door swings outward around its left hinge — fully open before the camera reaches it. */
export const DOOR = { start: 0.13, end: 0.215, angle: -1.75 };

/** The empty hero chair turns from its mirror toward the approaching camera. */
export const HERO_CHAIR = { start: 0.235, end: 0.335, from: Math.PI / 2, to: -1.15 };

/** Daylight → interior lighting blend, centred on the moment the camera crosses the threshold. */
export const LIGHT_BLEND = { start: 0.19, end: 0.265 };

/** Mirror brightens into a frame for the HTML content. */
export const MIRROR_GLOW = { start: 0.745, end: 0.785 };

/** Digital price-list screen standing in the aisle: x, z of its base; the camera rests on it at `at` for `hold`. */
export const TABLET_POS: [number, number] = [1.25, -7.2];
export const TABLET = { at: 0.62, hold: 0.04 };

export const OVERLAYS: Record<'intro' | 'hint' | 'takeSeat' | 'mirror' | 'reception' | 'final', Fade> = {
  intro: [-1, -1, 0.045, 0.11],
  hint: [-1, -1, 0.012, 0.035],
  takeSeat: [0.278, 0.3, 0.365, 0.385],
  mirror: [0.762, 0.782, 0.83, 0.846],
  reception: [0.888, 0.903, 0.935, 0.95],
  final: [0.955, 0.975, 2, 2],
};

/** Scene markers for the progress rail and for nav links (Services / Visit). */
export const SCENES = [
  { at: 0, key: 'expS1' },
  { at: 0.3, key: 'expS3' },
  { at: 0.56, key: 'expS4' },
  { at: 0.8, key: 'expS5' },
  { at: 0.915, key: 'expS6' },
  { at: 1, key: 'expS7' },
] as const;

export const SECTION_PROGRESS: Record<string, number> = { services: 0.62, visit: 1 };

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
