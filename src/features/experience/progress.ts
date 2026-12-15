/**
 * The single source of truth for walkthrough progress (0..1). Written by the scroll controller
 * whenever the page scrolls (Lenis drives native scroll, so its smoothing is the only smoothing),
 * read by the camera rig and 3D animations every frame, and pushed to HTML overlays only when it
 * changes. Nothing here triggers React renders.
 */
type Listener = (p: number) => void;

export const progress = {
  value: 0,
  /** Is the experience stage on screen? */
  inView: true,
};

const listeners = new Set<Listener>();
export function onProgress(fn: Listener) {
  listeners.add(fn);
  fn(progress.value);
  return () => { listeners.delete(fn); };
}

let lastPublished = -1;
/** Set the progress value and notify listeners if it changed (or if `force`). */
export function setProgress(p: number, force = false) {
  progress.value = p;
  if (!force && Math.abs(p - lastPublished) < 1e-6) return;
  lastPublished = p;
  for (const fn of listeners) fn(p);
}
export function resetProgress() { lastPublished = -1; }

/** Set by the scroll controller so nav links can fly the camera to a scene. */
let jump: ((p: number, instant?: boolean) => void) | null = null;
export function setJumpHandler(fn: ((p: number, instant?: boolean) => void) | null) { jump = fn; }
export function jumpTo(p: number, instant = false) { jump?.(p, instant); return !!jump; }
