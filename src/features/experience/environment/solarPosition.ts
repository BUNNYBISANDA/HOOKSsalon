/**
 * Sun position and sunrise/sunset for the shop (NOAA / SunCalc-style low-precision algorithm, accurate
 * to well under a degree). Pure functions of an absolute instant, so the visitor's own timezone never
 * matters. Azimuth is a compass bearing in degrees (0 = north, 90 = east).
 */
const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;
const J1970 = 2440588;
const J2000 = 2451545;
const OBLIQUITY = RAD * 23.4397;

const toDays = (d: Date) => d.valueOf() / DAY_MS - 0.5 + J1970 - J2000;
const fromJulian = (j: number) => new Date((j + 0.5 - J1970) * DAY_MS);
const solarMeanAnomaly = (d: number) => RAD * (357.5291 + 0.98560028 * d);
const eclipticLongitude = (M: number) => {
  const C = RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  return M + C + RAD * 102.9372 + Math.PI;
};
const declination = (L: number) => Math.asin(Math.sin(OBLIQUITY) * Math.sin(L));
const rightAscension = (L: number) => Math.atan2(Math.sin(L) * Math.cos(OBLIQUITY), Math.cos(L));
const siderealTime = (d: number, lw: number) => RAD * (280.16 + 360.9856235 * d) - lw;

export interface SunPosition { elevation: number; azimuth: number }

export function solarPosition(date: Date, lat: number, lng: number): SunPosition {
  const lw = RAD * -lng, phi = RAD * lat, d = toDays(date);
  const L = eclipticLongitude(solarMeanAnomaly(d));
  const dec = declination(L);
  const H = siderealTime(d, lw) - rightAscension(L);
  const elevation = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
  const azimuth = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi)) + Math.PI;
  return { elevation: elevation / RAD, azimuth: ((azimuth / RAD) % 360 + 360) % 360 };
}

const julianCycle = (d: number, lw: number) => Math.round(d - 0.0009 - lw / (2 * Math.PI));
const approxTransit = (Ht: number, lw: number, n: number) => 0.0009 + (Ht + lw) / (2 * Math.PI) + n;
const solarTransitJ = (ds: number, M: number, L: number) => J2000 + ds + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
const hourAngle = (h: number, phi: number, dec: number) => Math.acos((Math.sin(h) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec)));

/** Sunrise and sunset (centre of the sun at the horizon, -0.833° for refraction) on the UTC day nearest `date`. */
export function sunTimes(date: Date, lat: number, lng: number): { sunrise: Date; sunset: Date; noon: Date } {
  const lw = RAD * -lng, phi = RAD * lat, d = toDays(date);
  const n = julianCycle(d, lw), ds = approxTransit(0, lw, n);
  const M = solarMeanAnomaly(ds), L = eclipticLongitude(M), dec = declination(L);
  const Jnoon = solarTransitJ(ds, M, L);
  const w = hourAngle(-0.833 * RAD, phi, dec);
  const Jset = solarTransitJ(approxTransit(w, lw, n), M, L);
  const Jrise = Jnoon - (Jset - Jnoon);
  return { sunrise: fromJulian(Jrise), sunset: fromJulian(Jset), noon: fromJulian(Jnoon) };
}

/** Bangkok has no daylight saving: UTC+7 all year. */
const BANGKOK_OFFSET_MIN = 7 * 60;

/** Minutes since local midnight in Asia/Bangkok. */
export function bangkokMinutes(date: Date): number {
  const t = new Date(date.getTime() + BANGKOK_OFFSET_MIN * 60_000);
  return t.getUTCHours() * 60 + t.getUTCMinutes() + t.getUTCSeconds() / 60;
}

/** The instant at `minutes` past midnight, Bangkok time, on the same Bangkok calendar day as `ref`. */
export function bangkokInstant(ref: Date, minutes: number): Date {
  const t = new Date(ref.getTime() + BANGKOK_OFFSET_MIN * 60_000);
  return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()) + minutes * 60_000 - BANGKOK_OFFSET_MIN * 60_000);
}
