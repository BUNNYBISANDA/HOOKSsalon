import { useEffect, useState } from 'react';
import { repo } from '../data';
import type { Interval } from './availability';
import { bangkokNow } from './time';
import type { Now } from './time';
import type { Booking, ShopConfig } from '../types';

/** Re-run an async repo query on mount, when deps change, and whenever the repo reports a change. */
function useRepoQuery<T>(query: () => Promise<T>, deps: unknown[]): T | null {
  const [value, setValue] = useState<T | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => repo.subscribe(() => setTick((t) => t + 1)), []);
  useEffect(() => {
    let live = true;
    query().then((v) => {
      if (live) setValue(v);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, ...deps]);
  return value;
}

export const useConfig = (): ShopConfig | null => useRepoQuery(() => repo.getConfig(), []);
export const useBusy = (date: string): Interval[] | null => useRepoQuery(() => repo.getBusy(date), [date]);
export const useBookings = (date: string): Booking[] | null => useRepoQuery(() => repo.listBookings(date), [date]);

/** Current Bangkok time, refreshed every `everyMs`. */
export function useNow(everyMs = 30_000): Now {
  const [now, setNow] = useState<Now>(() => bangkokNow());
  useEffect(() => {
    const id = setInterval(() => setNow(bangkokNow()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}
