import * as THREE from 'three';
import { SHOP } from '@/shared/config/shop';
import {
  chase, createState, mixInto, paramsOf, PRESET_SUN, PRESETS, timePair, type EnvParams, type EnvState,
} from './environmentPresets';
import { bangkokInstant, solarPosition, sunTimes } from './solarPosition';
import type { EnvOverrides } from './envStore';
import type { WeatherNow } from './weatherService';

export { chase, createState };

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Scene orientation is art-directed, not surveyed: across the day the sun swings from the left of the
 * facade at sunrise, high and angled at noon, to the right at sunset (±PHI_MAX° from the facade normal),
 * so golden hour rakes across the ribbed cladding like the art-direction board. Light and visible sun
 * always agree because both come from the same vector.
 */
export const PHI_MAX = 100;
const PHI_PRESET: Record<string, number> = { sunrise: -82, daylight: -56, golden: 84, blue: 96, night: 96, monsoon: 25 };

export interface SolveResult { elevation: number; phi: number; morning: boolean; label: string }

const _storm = createState();
const _night = PRESETS.night;

/**
 * Fill `out` with the target environment for an instant, weather and overrides.
 * Auto: solar elevation picks the time-of-day look, live weather blends toward overcast / rain.
 */
export function solveEnvironment(out: EnvState, now: Date, weather: WeatherNow | null, ov: EnvOverrides): SolveResult {
  const date = ov.minutes !== null && ov.preset === 'auto' ? bangkokInstant(now, ov.minutes) : now;
  const sun = solarPosition(date, SHOP.lat, SHOP.lng);
  const times = sunTimes(date, SHOP.lat, SHOP.lng);
  let elevation = sun.elevation;
  let morning = date.getTime() < times.noon.getTime();
  const span = Math.max(1, times.sunset.getTime() - times.sunrise.getTime());
  let phi = -PHI_MAX + 2 * PHI_MAX * clamp((date.getTime() - times.sunrise.getTime()) / span);
  // Offset the storefront from solar south while preserving dawn and dusk endpoints.
  phi -= 56 * Math.cos(Math.PI * phi / (2 * PHI_MAX));
  let label = '';

  if (ov.preset !== 'auto') {
    const ps = PRESET_SUN[ov.preset];
    elevation = ps.elevation; morning = ps.morning; phi = PHI_PRESET[ov.preset];
    mixInto(out, PRESETS[ov.preset], PRESETS[ov.preset], 0);
    label = `preset: ${ov.preset}`;
  } else {
    const { a, b, t } = timePair(elevation, morning);
    mixInto(out, PRESETS[a], PRESETS[b], t);
    label = `auto: ${t < 0.02 || a === b ? a : `${a}→${b} ${Math.round(t * 100)}%`}`;

    if (weather) {
      // Daylight factor: how much of the "storm" look is daylight grey vs dark night overcast.
      const f = smooth(-10, 8, elevation);
      const mw = clamp(weather.rain * 1.25 + smooth(0.72, 1, weather.cloud) * 0.4);
      const timeP: EnvParams = paramsOf(out);
      timeP.cloudCover = lerp(timeP.cloudCover, 0.12 + 0.88 * weather.cloud, 0.8);
      mixInto(_storm, _night, PRESETS.monsoon, f);
      const stormP = paramsOf(_storm);
      mixInto(out, timeP, stormP, mw);
      // A storm at golden hour keeps a trace of warmth on the horizon.
      out.skyHorizon.lerp(new THREE.Color(timeP.skyHorizon), 0.3 * mw * f);
      out.cloudLit.lerp(new THREE.Color(timeP.cloudLit), 0.25 * mw * f);
      out.rain = weather.rain;
      out.wind = lerp(out.wind, clamp(weather.windMs / 9, 0.08, 1), 0.85);
      label += ` + weather(cloud ${Math.round(weather.cloud * 100)}%, rain ${weather.rainMm.toFixed(1)}mm)`;
    }
  }

  // Manual dials
  if (ov.sunPhi !== null) phi = ov.sunPhi;
  if (ov.cloudCover !== null) out.cloudCover = ov.cloudCover;
  if (ov.haze !== null) out.haze = ov.haze;
  if (ov.rain !== null) out.rain = ov.rain;
  if (ov.wind !== null) out.wind = ov.wind;
  out.sunIntensity *= ov.sunIntensity;
  out.exposure *= ov.exposure;
  return { elevation, phi, morning, label };
}

const MOON = new THREE.Vector3(-0.35, 0.8, 0.5).normalize();
const _sun = new THREE.Vector3();

/** Unit vector toward the sun for a solar elevation and scene azimuth (both degrees). */
export function sunVector(out: THREE.Vector3, elevation: number, phi: number) {
  const e = THREE.MathUtils.degToRad(elevation), p = THREE.MathUtils.degToRad(phi);
  return out.set(Math.sin(p) * Math.cos(e), Math.sin(e), Math.cos(p) * Math.cos(e));
}

/**
 * Shadow-casting light direction: the sun (never flatter than 12° so shadows stay on the shadow map),
 * handing over to a fixed cool moon as the sun sets.
 */
export function lightVector(out: THREE.Vector3, elevation: number, phi: number) {
  sunVector(_sun, Math.max(elevation, 12), phi);
  return out.copy(MOON).lerp(_sun, smooth(-4, 3, elevation)).normalize();
}
