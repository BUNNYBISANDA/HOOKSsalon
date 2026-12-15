/** Scroll-progress timing for everything that animates in the walkthrough (all values 0..1). */

/** Trapezoid fade: 0 before a, ramps to 1 at b, holds to c, back to 0 at d. Smoothstepped. */
export type Fade = readonly [number, number, number, number];

export const TRACK_VH = { desktop: 900, mobile: 1050 };

/** Entrance door swings outward around its left hinge. */
export const DOOR = { start: 0.17, end: 0.255, angle: -1.75 };

/** The empty hero chair turns from its mirror toward the approaching camera. */
export const HERO_CHAIR = { start: 0.29, end: 0.43, from: Math.PI / 2, to: -1.15 };

/** Daylight → interior lighting blend. */
export const LIGHT_BLEND = { start: 0.19, end: 0.31 };

/** Mirror brightens into a frame for the HTML content. */
export const MIRROR_GLOW = { start: 0.74, end: 0.795 };

export type ToolId = 'scissors' | 'clippers' | 'razor' | 'comb';

/** Service tools. `serviceId` must be an id from the shop's service data (data/defaults.ts). */
export const TOOLS: { id: ToolId; serviceId: string; at: number; z: number }[] = [
  { id: 'scissors', serviceId: 'cut', at: 0.51, z: -6.45 },
  { id: 'clippers', serviceId: 'hair-tattoo', at: 0.565, z: -6.95 },
  { id: 'razor', serviceId: 'cut-shave', at: 0.62, z: -7.45 },
  { id: 'comb', serviceId: 'wash-set', at: 0.675, z: -7.95 },
];
/** How far (in progress) from a tool's key it still counts as "in focus". */
export const TOOL_FOCUS_RADIUS = 0.032;

export const OVERLAYS: Record<'intro' | 'takeSeat' | 'services' | 'mirror' | 'reception' | 'final', Fade> = {
  intro: [-1, -1, 0.06, 0.15],
  takeSeat: [0.31, 0.345, 0.42, 0.455],
  services: [0.478, 0.497, 0.7, 0.716],
  mirror: [0.772, 0.795, 0.85, 0.866],
  reception: [0.886, 0.906, 0.946, 0.962],
  final: [0.966, 0.99, 2, 2],
};

/** Scene markers for the progress rail and for nav links (Services / Visit). */
export const SCENES = [
  { at: 0, key: 'expS1' },
  { at: 0.3, key: 'expS3' },
  { at: 0.51, key: 'expS4' },
  { at: 0.8, key: 'expS5' },
  { at: 0.935, key: 'expS6' },
  { at: 1, key: 'expS7' },
] as const;

export const SECTION_PROGRESS: Record<string, number> = { services: 0.51, visit: 1 };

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
