/** Scroll-progress timing for everything that animates in the walkthrough (all values 0..1). */

/** Trapezoid fade: 0 before a, ramps to 1 at b, holds to c, back to 0 at d. Smoothstepped. */
export type Fade = readonly [number, number, number, number];

/** Scroll length of the walkthrough, in viewport heights. */
export const TRACK_VH = { desktop: 1150, mobile: 1300 };

/** Entrance door swings outward around its left hinge — fully open before the camera reaches it. */
export const DOOR = { start: 0.13, end: 0.215, angle: -1.75 };

/** The empty hero chair turns from its mirror toward the approaching camera. */
export const HERO_CHAIR = { start: 0.235, end: 0.335, from: Math.PI / 2, to: -1.15 };

/** Daylight → interior lighting blend, centred on the moment the camera crosses the threshold. */
export const LIGHT_BLEND = { start: 0.19, end: 0.265 };

/** Mirror brightens into a frame for the HTML content. */
export const MIRROR_GLOW = { start: 0.745, end: 0.785 };

export type ToolId = 'scissors' | 'clippers' | 'razor' | 'comb';

/**
 * Service tools. `serviceId` must be an id from the shop's service data (data/defaults.ts).
 * `at` is the centre of the tool's presentation: the camera holds there for ±TOOL_HOLD/2.
 */
export const TOOLS: { id: ToolId; serviceId: string; at: number; z: number }[] = [
  { id: 'scissors', serviceId: 'cut', at: 0.48, z: -6.45 },
  { id: 'clippers', serviceId: 'hair-tattoo', at: 0.55, z: -6.95 },
  { id: 'razor', serviceId: 'cut-shave', at: 0.62, z: -7.45 },
  { id: 'comb', serviceId: 'wash-set', at: 0.69, z: -7.95 },
];
/** Camera rests on each tool for this much progress (approach → presentation → departure). */
export const TOOL_HOLD = 0.032;
/** Tool animation strength ramps over this distance from the tool's centre. */
export const TOOL_FOCUS_RADIUS = 0.034;
/** Service copy: fully readable for ±READ, gone by ±GONE (next card starts after this one ends). */
export const SERVICE_TEXT = { read: 0.019, gone: 0.031 };
export const serviceFade = (at: number): Fade => [at - SERVICE_TEXT.gone, at - SERVICE_TEXT.read, at + SERVICE_TEXT.read, at + SERVICE_TEXT.gone];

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
  { at: 0.48, key: 'expS4' },
  { at: 0.8, key: 'expS5' },
  { at: 0.915, key: 'expS6' },
  { at: 1, key: 'expS7' },
] as const;

export const SECTION_PROGRESS: Record<string, number> = { services: 0.48, visit: 1 };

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
