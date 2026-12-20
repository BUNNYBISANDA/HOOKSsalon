import { useSyncExternalStore } from 'react';

/**
 * "The page behind the overlay is usable" — the one signal the intro and the page-cut transition wait for.
 * A page sets it once its first useful frame exists (the 3D shop's first frame, or any plain page after mount).
 */
let ready = false;
const listeners = new Set<() => void>();

export function setAppReady(v: boolean) {
  if (ready === v) return;
  ready = v;
  listeners.forEach((l) => l());
}
export const isAppReady = () => ready;

export function useAppReady() {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    () => ready,
    () => ready,
  );
}
