import { useEffect, useState } from 'react';
import { bangkokNow } from './time';
import type { Now } from './time';

/** Current Bangkok time, refreshed every `everyMs`. */
export function useNow(everyMs = 30_000): Now {
  const [now, setNow] = useState<Now>(() => bangkokNow());
  useEffect(() => {
    const id = setInterval(() => setNow(bangkokNow()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}
