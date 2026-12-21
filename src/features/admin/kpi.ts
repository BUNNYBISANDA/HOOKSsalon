import { CLOSE_MIN, OPEN_MIN } from '@/shared/lib/availability';
import type { Booking } from '@/shared/types';

export interface DayKpis {
  /** Non-cancelled bookings */
  bookings: number;
  cancelled: number;
  /**
   * ESTIMATED revenue: booked price of every non-cancelled, non-no-show booking.
   * The data model has no payment records, so nothing here is "collected".
   */
  estimatedRevenue: number;
  /** Bookings with status "done" */
  completed: number;
  /** Bookings still to happen: confirmed or arrived, not finished yet */
  remaining: number;
  /** The next confirmed/arrived booking that has not ended (today) or the first of the day (other days) */
  next: Booking | null;
  /** Bookings starting in each hour from opening: [{hour, count}] */
  perHour: Array<{ hour: number; count: number }>;
}

/** Pure: everything the overview cards show, derived from the day's real bookings. */
export function dayKpis(list: Booking[], nowMinutes: number, isToday: boolean, isPast: boolean): DayKpis {
  const active = list.filter((b) => b.status !== 'cancelled');
  const billable = active.filter((b) => b.status !== 'no-show');
  const upcoming = active
    .filter((b) => (b.status === 'confirmed' || b.status === 'arrived') && (isToday ? b.endMin > nowMinutes : !isPast))
    .sort((a, b) => a.startMin - b.startMin || a.stationId - b.stationId);
  const firstHour = Math.floor(OPEN_MIN / 60);
  const lastHour = Math.ceil(CLOSE_MIN / 60) - 1;
  const perHour: DayKpis['perHour'] = [];
  for (let h = firstHour; h <= lastHour; h++) {
    perHour.push({ hour: h, count: active.filter((b) => Math.floor(b.startMin / 60) === h).length });
  }
  return {
    bookings: active.length,
    cancelled: list.length - active.length,
    estimatedRevenue: billable.reduce((s, b) => s + b.price, 0),
    completed: active.filter((b) => b.status === 'done').length,
    remaining: upcoming.length,
    next: upcoming[0] ?? null,
    perHour,
  };
}

export type GreetingPart = 'morning' | 'afternoon' | 'evening';
/** Bangkok-local part of day from minutes after midnight. */
export const greetingPart = (minutes: number): GreetingPart => (minutes < 12 * 60 ? 'morning' : minutes < 17 * 60 ? 'afternoon' : 'evening');
