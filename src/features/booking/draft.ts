/**
 * The customer's in-progress choice (services + preferred barber), shared by the walkthrough catalogue and the
 * booking page. Kept in localStorage so it survives scrolling, language changes, sign-in and reloads.
 * It stores ids only; prices and durations are always re-read from the current catalogue.
 */
import { useSyncExternalStore } from 'react';

export interface Draft {
  serviceIds: string[];
  /** null = any available barber. */
  barberId: number | null;
}

const KEY = 'hook.v1.draft';
const EMPTY: Draft = { serviceIds: [], barberId: null };
const listeners = new Set<() => void>();
let cache: { raw: string | null; value: Draft } | null = null;

function parse(raw: string | null): Draft {
  if (!raw) return EMPTY;
  try {
    const d = JSON.parse(raw) as Partial<Draft>;
    const ids = Array.isArray(d.serviceIds) ? d.serviceIds.filter((x): x is string => typeof x === 'string') : [];
    const b = typeof d.barberId === 'number' ? d.barberId : null;
    return ids.length === 0 && b === null ? EMPTY : { serviceIds: ids, barberId: b };
  } catch {
    return EMPTY;
  }
}

export function getDraft(): Draft {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    /* storage blocked: behave as empty */
  }
  if (!cache || cache.raw !== raw) cache = { raw, value: parse(raw) };
  return cache.value;
}

export function setDraft(next: Draft): void {
  const empty = next.serviceIds.length === 0 && next.barberId === null;
  try {
    if (empty) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  listeners.forEach((cb) => cb());
}

export const clearDraft = () => setDraft(EMPTY);

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => { if (e.key === KEY || e.key === null) cb(); };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener('storage', onStorage);
  };
}

export function useDraft(): Draft {
  return useSyncExternalStore(subscribe, getDraft, () => EMPTY);
}
