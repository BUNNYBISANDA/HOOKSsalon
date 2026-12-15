/**
 * Central scroll-progress store for the walkthrough. Written once per animation frame by the
 * ScrollController, read by the 3D camera rig (in useFrame) and the HTML overlay. Nothing here
 * triggers React renders.
 */
type Listener = (p: number) => void;

export const progress = {
  /** Raw scroll position mapped to 0..1. */
  raw: 0,
  /** Damped value used for animation (adds a touch of inertia). */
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
export function publish() {
  for (const fn of listeners) fn(progress.value);
}

/** Set by the ScrollController so nav links can fly the camera to a scene. */
let jump: ((p: number) => void) | null = null;
export function setJumpHandler(fn: ((p: number) => void) | null) { jump = fn; }
export function jumpTo(p: number) { jump?.(p); return !!jump; }
