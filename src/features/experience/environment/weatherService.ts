/**
 * Live weather for the shop (never the visitor's location). The browser calls our own /api/weather, a
 * serverless proxy of MET Norway data that is cached for 15 minutes at the edge. Here we add a second
 * cache (memory + sessionStorage, 20 min) so navigating around never re-requests, and treat every
 * failure as "no weather": the environment then falls back to a time-of-day look.
 */
export interface WeatherNow {
  /** 0..1 cloud cover. */
  cloud: number;
  /** Rain amount expected in the next hour, mm. */
  rainMm: number;
  /** 0..1 perceptual rain strength derived from rainMm. */
  rain: number;
  windMs: number;
  windFrom: number;
  fetchedAt: number;
}

const ENDPOINT = '/api/weather';
const TTL_MS = 20 * 60_000;
const STORE_KEY = 'hook-weather-v1';
let memo: WeatherNow | null = null;

/** mm/h → 0..1: drizzle ≈ 0.1, steady rain ≈ 0.4–0.6, downpour ≥ 8 mm/h = 1. */
export const rainStrength = (mm: number) => Math.min(1, Math.sqrt(Math.max(0, mm) / 8));

/** Validate and normalise the proxy's JSON. Returns null for anything unusable. */
export function normaliseWeather(j: unknown, now = Date.now()): WeatherNow | null {
  if (!j || typeof j !== 'object') return null;
  const o = j as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const cloud = num(o.cloud);
  if (cloud === null) return null;
  const rainMm = Math.max(0, num(o.precip) ?? 0);
  return {
    cloud: Math.min(1, Math.max(0, cloud / 100)),
    rainMm,
    rain: rainStrength(rainMm),
    windMs: Math.max(0, num(o.windMs) ?? 0),
    windFrom: num(o.windFrom) ?? 0,
    fetchedAt: now,
  };
}

function readStored(): WeatherNow | null {
  try {
    const raw = sessionStorage.getItem(STORE_KEY);
    return raw ? (JSON.parse(raw) as WeatherNow) : null;
  } catch { return null; }
}

/** Fresh cached weather, a new fetch, or null. Never throws. */
export async function getWeather(signal?: AbortSignal): Promise<WeatherNow | null> {
  const cached = memo ?? (memo = readStored());
  if (cached && Date.now() - cached.fetchedAt < TTL_MS) return cached;
  try {
    const r = await fetch(ENDPOINT, { signal, headers: { Accept: 'application/json' } });
    if (!r.ok) return cached && Date.now() - cached.fetchedAt < TTL_MS * 3 ? cached : null;
    const w = normaliseWeather(await r.json());
    if (w) {
      memo = w;
      try { sessionStorage.setItem(STORE_KEY, JSON.stringify(w)); } catch { /* storage unavailable */ }
    }
    return w;
  } catch {
    return cached && Date.now() - cached.fetchedAt < TTL_MS * 3 ? cached : null;
  }
}

export const WEATHER_REFRESH_MS = TTL_MS;
