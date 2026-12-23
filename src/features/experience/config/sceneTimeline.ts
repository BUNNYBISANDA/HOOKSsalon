/** Scroll-progress timing for everything that animates in the walkthrough (all values 0..1). */

/** Trapezoid fade: 0 before a, ramps to 1 at b, holds to c, back to 0 at d. Smoothstepped. */
export type Fade = readonly [number, number, number, number];

/** Scroll length of the walkthrough, in viewport heights. */
export const TRACK_VH = { desktop: 288, mobile: 326 };

/** Entrance door swings outward around its left hinge, fully open before the camera reaches it. */
export const DOOR = { start: 0.20, end: 0.35, angle: -1.75 };

/** Daylight to interior lighting blend, centred on the moment the camera crosses the threshold. */
export const LIGHT_BLEND = { start: 0.32, end: 0.49 };

export const MENU_VIEW = 0.70;
/** First point inside z=0 on both camera paths. */
export const SHOP_ENTRY = .445;

/** Area under a smoothstep velocity ramp, including the constant-speed tail. */
function rampDistance(time: number, span: number) {
  if (time <= 0) return 0;
  if (time >= span) return time - span / 2;
  const u = time / span;
  return span * u ** 3 * (1 - u / 2);
}

/** Match the camera's velocity at the door. Blend into the remaining dolly,
 * then brake to zero over the last 320 ms without a second scroll smoother. */
export function seatLanding(elapsedMs: number, from: number, speed: number) {
  const distance = MENU_VIEW - from;
  if (distance <= 0) return MENU_VIEW;
  const time = Math.max(0, elapsedMs / 1000);
  const duration = Math.min(1.28, Math.max(.72, distance / Math.max(speed, .01) + .16));
  if (time >= duration) return MENU_VIEW;
  const blend = Math.min(.16, distance * .6 / Math.max(speed, .01));
  const brake = .32;
  const cruise = (distance - speed * blend / 2) / (duration - (blend + brake) / 2);
  const moved = speed * time + (cruise - speed) * rampDistance(time, blend)
    - cruise * rampDistance(time - duration + brake, brake);
  return Math.min(MENU_VIEW, from + moved);
}
export const PARALLAX_FADE_START = 0.56;
export const MENU_CHAIR = { start: LIGHT_BLEND.start, end: 0.65 };
// Once inside the doorway, trade the room lights for station two's pendant.
export const chairFocus = (p: number) => ramp(p, .46, MENU_CHAIR.end);

/** Keep the original approach clock until the final 320 ms. Integrating a
 * smoothstep velocity from 1 to 0 over 640 ms covers the same distance. */
export function menuTourProgress(elapsed: number, from: number) {
  const duration = 5500 * (1 - from / MENU_VIEW);
  const half = Math.min(320, duration / 2);
  const start = duration - half;
  if (elapsed >= duration + half) return MENU_VIEW;
  const u = Math.max(0, (elapsed - start) / (2 * half));
  const clock = elapsed - 2 * half * u ** 3 * (1 - u / 2);
  const t = clock / duration;
  return from + (MENU_VIEW - from) * t * t * (2 - t);
}

export const OVERLAYS: Record<'intro' | 'catalogue', Fade> = {
  intro: [-1, -1, 0.038, 0.135],
  // The menu scrolls away with the stage at the end of the tour.
  catalogue: [0.604, MENU_VIEW, 2, 3],
};

/** Two checkpoints for the progress rail. */
export const SCENES = [
  { at: 0, key: 'expS1' },
  { at: MENU_VIEW, key: 'expS3' },
] as const;

export const SECTION_PROGRESS: Record<string, number> = { services: MENU_VIEW };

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
