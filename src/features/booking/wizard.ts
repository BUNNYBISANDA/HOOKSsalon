/** Pure wizard rules: which card can be shown, and how times are grouped. No React, no storage. */
export type StepNo = 1 | 2 | 3 | 4;

export interface Progress {
  hasService: boolean;
  /** A barber, a chair or "any available" has been chosen. */
  hasWho: boolean;
  hasSlot: boolean;
}

/** The furthest card the current selections allow. */
export function maxStep(p: Progress): StepNo {
  if (!p.hasService) return 1;
  if (!p.hasWho) return 2;
  return p.hasSlot ? 4 : 3;
}

/**
 * Where a visitor starts. Arriving with services only still shows the barber card, even though "any available"
 * is preselected there: only an explicit choice (`chose`) skips it.
 */
export function entryStep(p: Progress & { chose: boolean }): StepNo {
  return maxStep({ hasService: p.hasService, hasWho: p.hasWho && p.chose, hasSlot: p.hasSlot });
}

export type Period = 'morning' | 'afternoon' | 'evening';

export function periodOf(min: number): Period {
  if (min < 12 * 60) return 'morning';
  return min < 17 * 60 ? 'afternoon' : 'evening';
}
