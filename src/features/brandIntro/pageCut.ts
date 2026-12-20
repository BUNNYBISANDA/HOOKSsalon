/**
 * Geometry of the scissors page transition. Pure functions of progress (0..1) so they can be unit-tested.
 *
 * The scissors travel along the horizontal midline. Behind them the page "peels open": the opened gap has
 * the same half-angle as the blades, so it grows from a hairline at the pivot to the full height of the screen.
 */
export const CUT = {
  cover: 0.52,     // seconds: cut #1 (page → black)
  reveal: 0.52,    // seconds: cut #2 (black → new page)
  minHold: 0.08,   // never swap + reveal faster than this
  maxWait: 4.5,    // the next page gets this long to become ready, then it is shown regardless
  slope: 0.62,     // gap half-height per px behind the pivot (≈ 32° half angle)
  snips: 4,        // blade closings per cut
} as const;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const easeSine = (k: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(k));

/** How far the pivot is from the start edge, in px, for progress p — it travels until the gap fills the screen. */
export function sweepDistance(w: number, h: number) { return w + (h / 2) / CUT.slope + 140; }
export function pivotX(p: number, w: number, h: number) { return -120 + (sweepDistance(w, h) + 120) * easeSine(p); }

/** The opened gap as a polygon (px). `dir` +1 = left→right, −1 = right→left. Empty string while still closed. */
export function gapPolygon(xs: number, w: number, h: number, dir: 1 | -1, steps = 28): string {
  const mid = h / 2;
  const startX = Math.min(xs, w);
  if (startX <= 0) return '';
  const top: string[] = [], bottom: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const x = startX * (1 - i / steps);
    const g = Math.min(mid + 2, Math.max(0, (xs - x) * CUT.slope));
    const px = dir === 1 ? x : w - x;
    top.push(`${px.toFixed(1)} ${(mid - g).toFixed(1)}`);
    bottom.unshift(`${px.toFixed(1)} ${(mid + g).toFixed(1)}`);
  }
  return `M${top.join('L')}L${bottom.join('L')}Z`;
}

/** Blade half-opening (degrees) while snipping: closes and opens `CUT.snips` times as it travels. */
export function snipAngle(p: number) {
  return 4 + 15 * (0.5 + 0.5 * Math.cos(2 * Math.PI * CUT.snips * clamp01(p)));
}
