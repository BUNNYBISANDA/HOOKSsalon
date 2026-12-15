import { useEffect, useState } from 'react';
import type { Interval } from '@/shared/lib/availability';
import type { Booking, ShopConfig } from '@/shared/types';
import { repo } from '.';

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
