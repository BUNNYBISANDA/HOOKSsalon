/**
 * Vercel serverless function: current weather for the shop, from MET Norway's Locationforecast
 * (free for commercial use under CC BY 4.0; requires an identifying User-Agent and caching).
 * The browser only ever talks to this endpoint, so MET is hit at most about once per 15 minutes per
 * region by Vercel's edge cache, not once per visitor. No API key is involved.
 * Coordinates mirror src/shared/config/shop.ts (kept inline so the function is self-contained).
 */
const LAT = 13.6884457;
const LNG = 100.3824744;
const UA = 'hook-menclub-website/1.0 (+https://hook-menclub.vercel.app)';

interface Res {
  status(code: number): Res;
  setHeader(name: string, value: string): void;
  json(body: unknown): void;
}

export default async function handler(_req: unknown, res: Res) {
  try {
    const r = await fetch(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${LAT.toFixed(4)}&lon=${LNG.toFixed(4)}`, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
    });
    if (!r.ok) throw new Error(`met.no ${r.status}`);
    const j = (await r.json()) as {
      properties: { meta: { updated_at: string }; timeseries: { time: string; data: { instant: { details: Record<string, number> }; next_1_hours?: { summary?: { symbol_code?: string }; details?: { precipitation_amount?: number } } } }[] };
    };
    const now = j.properties.timeseries[0];
    const d = now.data.instant.details;
    res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=1800');
    res.status(200).json({
      cloud: d.cloud_area_fraction ?? null, // %
      precip: now.data.next_1_hours?.details?.precipitation_amount ?? 0, // mm in the next hour
      windMs: d.wind_speed ?? 0, // m/s
      windFrom: d.wind_from_direction ?? 0, // degrees
      symbol: now.data.next_1_hours?.summary?.symbol_code ?? null,
      time: now.time,
      source: 'MET Norway (CC BY 4.0)',
    });
  } catch {
    res.setHeader('Cache-Control', 'public, s-maxage=60');
    res.status(502).json({ error: 'weather unavailable' });
  }
}
