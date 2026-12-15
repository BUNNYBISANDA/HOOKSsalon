/**
 * Pure booking-availability rules. No storage, no React.
 * The chair (station) is the bookable resource; barbers map onto stations.
 */
import { SHOP } from '@/shared/config/shop';
import type { Now } from './time';

export interface Interval {
  stationId: number;
  startMin: number;
  endMin: number;
}

export const OPEN_MIN: number = SHOP.openMin;
export const CLOSE_MIN: number = SHOP.closeMin;
export const STEP_MIN: number = SHOP.slotStepMin;
export const STATION_IDS: readonly number[] = SHOP.stationIds;

/** Every selectable start time: 10:30, 11:00 … 19:00 (a 30-min service at 19:00 ends at 19:30). */
export function slotStarts(): number[] {
  const out: number[] = [];
  for (let m = OPEN_MIN; m < CLOSE_MIN; m += STEP_MIN) out.push(m);
  return out;
}

export function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

/** Ends by closing time and starts on the grid within opening hours. */
export function fitsInHours(startMin: number, durationMin: number): boolean {
  return startMin >= OPEN_MIN && startMin + durationMin <= CLOSE_MIN && (startMin - OPEN_MIN) % STEP_MIN === 0;
}

/** A start time is in the past if it is on an earlier day, or today at/before the current time. */
export function isPastSlot(date: string, startMin: number, now: Now): boolean {
  if (date < now.date) return true;
  if (date === now.date) return startMin <= now.minutes;
  return false;
}

export function stationFree(busy: Interval[], stationId: number, startMin: number, endMin: number): boolean {
  return !busy.some((b) => b.stationId === stationId && overlaps(startMin, endMin, b.startMin, b.endMin));
}

export function freeStations(busy: Interval[], startMin: number, endMin: number): number[] {
  return STATION_IDS.filter((s) => stationFree(busy, s, startMin, endMin));
}

/** "Any available": the free chair with the fewest bookings that day (ties → lowest station number). */
export function pickAnyStation(busy: Interval[], startMin: number, endMin: number): number | null {
  const free = freeStations(busy, startMin, endMin);
  if (free.length === 0) return null;
  const count = (s: number) => busy.filter((b) => b.stationId === s).length;
  return [...free].sort((a, b) => count(a) - count(b) || a - b)[0];
}

export type SlotState = 'ok' | 'past' | 'closed' | 'taken';

export interface SlotQuery {
  date: string;
  startMin: number;
  durationMin: number;
  /** null = "any available" */
  stationId: number | null;
  /** Active (non-cancelled) bookings of that date */
  busy: Interval[];
  now: Now;
}

export function slotState(q: SlotQuery): SlotState {
  if (isPastSlot(q.date, q.startMin, q.now)) return 'past';
  if (!fitsInHours(q.startMin, q.durationMin)) return 'closed';
  const end = q.startMin + q.durationMin;
  if (q.stationId === null) return freeStations(q.busy, q.startMin, end).length > 0 ? 'ok' : 'taken';
  return stationFree(q.busy, q.stationId, q.startMin, end) ? 'ok' : 'taken';
}
