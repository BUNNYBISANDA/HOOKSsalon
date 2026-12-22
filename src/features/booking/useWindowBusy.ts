import { useCallback, useEffect, useState } from 'react';
import type { Interval } from '@/shared/lib/availability';
import { repo } from '@/services/data';

/**
 * Busy intervals for every day of the booking window, so the date selector can show which days are open.
 * A result is only applied if it answers the latest request, and a day never shows another day's bookings.
 */
export function useWindowBusy(days: string[]) {
  const [busy, setBusy] = useState<ReadonlyMap<string, Interval[]> | null>(null);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  useEffect(() => repo.subscribe(reload), [reload]);
  useEffect(() => {
    // Someone else may have booked while this tab was in the background.
    const onVisible = () => { if (document.visibilityState === 'visible') reload(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [reload]);
  useEffect(() => {
    let live = true;
    setFailed(false);
    Promise.all(days.map(async (d) => [d, await repo.getBusy(d)] as const))
      .then((entries) => { if (live) setBusy(new Map(entries)); })
      .catch((e) => {
        console.error('[booking] could not load availability', e);
        if (live) { setBusy(null); setFailed(true); }
      });
    return () => { live = false; };
  }, [days, tick]);
  return { busy, failed, reload };
}
