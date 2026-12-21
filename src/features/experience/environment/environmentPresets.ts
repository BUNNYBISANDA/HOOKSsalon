import * as THREE from 'three';

/**
 * Everything the environment varies, as plain data. Presets are art-directed snapshots; the live state is
 * interpolated between them (by solar elevation and weather), so values here are easy to tune by eye.
 * Colours are authored as sRGB hex.
 */
export interface EnvParams {
  // sky dome
  skyZenith: string; skyHorizon: string; skyGround: string; sunGlow: string;
  sunDisk: number; horizonGlow: number; haze: number;
  // clouds
  cloudCover: number; cloudLit: string; cloudShade: string; cloudDark: number;
  // lighting
  sunColor: string; sunIntensity: number; hemiSky: string; hemiGround: string; hemiIntensity: number;
  envIntensity: number; exposure: number; fogColor: string; fogNear: number; fogFar: number;
  // artificial light, 0..1
  signGlow: number; interiorBoost: number;
  // weather
  rain: number; wet: number; wind: number;
}

export type PresetKey = 'sunrise' | 'daylight' | 'golden' | 'blue' | 'night' | 'monsoon';
export const PRESET_KEYS: PresetKey[] = ['sunrise', 'daylight', 'golden', 'blue', 'night', 'monsoon'];
export const PRESET_LABEL: Record<PresetKey, string> = { sunrise: 'Sunrise', daylight: 'Daylight', golden: 'Golden Hour', blue: 'Blue Hour', night: 'Night', monsoon: 'Monsoon' };

export const PRESETS: Record<PresetKey, EnvParams> = {
  sunrise: {
    skyZenith: '#6c94c8', skyHorizon: '#f1c3a0', skyGround: '#a89aa0', sunGlow: '#ffd2a0', sunDisk: 0.8, horizonGlow: 0.75, haze: 0.38,
    cloudCover: 0.32, cloudLit: '#ffe3cf', cloudShade: '#a59cb0', cloudDark: 0.1,
    sunColor: '#ffcfa6', sunIntensity: 3.4, hemiSky: '#dfe3f2', hemiGround: '#8d827c', hemiIntensity: 1.05,
    envIntensity: 0.36, exposure: 1.02, fogColor: '#e6cdbd', fogNear: 24, fogFar: 68,
    signGlow: 0.3, interiorBoost: 0.9, rain: 0, wet: 0, wind: 0.2,
  },
  daylight: {
    skyZenith: '#4c86c6', skyHorizon: '#bcd3e6', skyGround: '#a1abb0', sunGlow: '#fff2da', sunDisk: 1, horizonGlow: 0.15, haze: 0.22,
    cloudCover: 0.42, cloudLit: '#ffffff', cloudShade: '#8c9bab', cloudDark: 0.15,
    sunColor: '#fff1db', sunIntensity: 4.35, hemiSky: '#cde3ff', hemiGround: '#a19384', hemiIntensity: 0.83,
    envIntensity: 0.31, exposure: 0.95, fogColor: '#c9d6e0', fogNear: 28, fogFar: 70,
    signGlow: 0, interiorBoost: 0.8, rain: 0, wet: 0, wind: 0.25,
  },
  golden: {
    skyZenith: '#4d77b3', skyHorizon: '#f0a566', skyGround: '#8b7a72', sunGlow: '#ffae5a', sunDisk: 1, horizonGlow: 1, haze: 0.4,
    cloudCover: 0.5, cloudLit: '#ffcf9c', cloudShade: '#8a7089', cloudDark: 0.2,
    sunColor: '#ffbd86', sunIntensity: 4.2, hemiSky: '#d4d9ea', hemiGround: '#807a72', hemiIntensity: 1.0,
    envIntensity: 0.34, exposure: 1.05, fogColor: '#e2b996', fogNear: 22, fogFar: 66,
    signGlow: 0.25, interiorBoost: 0.95, rain: 0, wet: 0, wind: 0.25,
  },
  blue: {
    skyZenith: '#1d3270', skyHorizon: '#b87a9e', skyGround: '#3a3652', sunGlow: '#e58aa0', sunDisk: 0, horizonGlow: 0.7, haze: 0.35,
    cloudCover: 0.42, cloudLit: '#c88cb4', cloudShade: '#4a4b80', cloudDark: 0.25,
    sunColor: '#8294da', sunIntensity: 0.55, hemiSky: '#6e82c4', hemiGround: '#2a2a3c', hemiIntensity: 0.7,
    envIntensity: 0.24, exposure: 1.08, fogColor: '#6b6a98', fogNear: 20, fogFar: 62,
    signGlow: 1, interiorBoost: 1.05, rain: 0, wet: 0, wind: 0.2,
  },
  night: {
    skyZenith: '#070d20', skyHorizon: '#232c4a', skyGround: '#121724', sunGlow: '#3a3a5a', sunDisk: 0, horizonGlow: 0.25, haze: 0.3,
    cloudCover: 0.48, cloudLit: '#7485a7', cloudShade: '#303c57', cloudDark: 0.4,
    sunColor: '#7088c0', sunIntensity: 0.32, hemiSky: '#34456e', hemiGround: '#0e1018', hemiIntensity: 0.4,
    envIntensity: 0.14, exposure: 1.22, fogColor: '#10172a', fogNear: 18, fogFar: 58,
    signGlow: 1, interiorBoost: 1.1, rain: 0, wet: 0, wind: 0.2,
  },
  monsoon: {
    skyZenith: '#5f6973', skyHorizon: '#a9b0b5', skyGround: '#8a8f93', sunGlow: '#dfe6ea', sunDisk: 0, horizonGlow: 0, haze: 0.62,
    cloudCover: 1, cloudLit: '#b7bec5', cloudShade: '#39414a', cloudDark: 0.95,
    sunColor: '#e6edf1', sunIntensity: 0.3, hemiSky: '#cdd6dc', hemiGround: '#6f7274', hemiIntensity: 0.78,
    envIntensity: 0.3, exposure: 0.94, fogColor: '#a3abb0', fogNear: 14, fogFar: 52,
    signGlow: 0.55, interiorBoost: 1, rain: 0.55, wet: 1, wind: 0.7,
  },
};

const COLOR_KEYS = ['skyZenith', 'skyHorizon', 'skyGround', 'sunGlow', 'cloudLit', 'cloudShade', 'sunColor', 'hemiSky', 'hemiGround', 'fogColor'] as const;
type ColorKey = (typeof COLOR_KEYS)[number];

/** Live state: numbers plus THREE.Colors, mutated in place every frame (no allocation, no React rerender). */
export type EnvState = { [K in keyof EnvParams]: EnvParams[K] extends string ? THREE.Color : number };

const NUMERIC_KEYS = (Object.keys(PRESETS.daylight) as (keyof EnvParams)[]).filter((k) => !(COLOR_KEYS as readonly string[]).includes(k));

export function createState(p: EnvParams = PRESETS.daylight): EnvState {
  const s = {} as Record<string, number | THREE.Color>;
  for (const k of NUMERIC_KEYS) s[k] = p[k] as number;
  for (const k of COLOR_KEYS) s[k] = new THREE.Color(p[k]);
  return s as unknown as EnvState;
}

const _c = new THREE.Color();
const _c2 = new THREE.Color();
/** out = a→b by t. Works on params or states. */
export function mixInto(out: EnvState, a: EnvParams, b: EnvParams, t: number) {
  for (const k of NUMERIC_KEYS) (out as unknown as Record<string, number>)[k] = (a[k] as number) + ((b[k] as number) - (a[k] as number)) * t;
  for (const k of COLOR_KEYS) (out[k as ColorKey] as THREE.Color).copy(_c.set(a[k])).lerp(_c2.set(b[k]), t);
}

/** Smoothly chase `target` with an exponential response (rate in 1/s), frame-rate independent. */
export function chase(cur: EnvState, target: EnvState, dt: number, rate: number) {
  const k = 1 - Math.exp(-rate * dt);
  for (const key of NUMERIC_KEYS) { const c = cur as unknown as Record<string, number>; c[key] += ((target as unknown as Record<string, number>)[key] - c[key]) * k; }
  for (const key of COLOR_KEYS) (cur[key as ColorKey] as THREE.Color).lerp(target[key as ColorKey] as THREE.Color, k);
}

export function paramsOf(s: EnvState): EnvParams {
  const p = {} as Record<string, number | string>;
  for (const k of NUMERIC_KEYS) p[k] = (s as unknown as Record<string, number>)[k];
  for (const k of COLOR_KEYS) p[k] = '#' + (s[k as ColorKey] as THREE.Color).getHexString();
  return p as unknown as EnvParams;
}

/**
 * Time-of-day keyframes by solar elevation (degrees). Evening and morning differ: the same low sun is
 * "golden hour" after noon and a pale "sunrise" before it; both pass through blue hour into night.
 */
type Key = [elevation: number, preset: PresetKey];
const EVENING: Key[] = [[-14, 'night'], [-6, 'blue'], [-0.5, 'golden'], [5, 'golden'], [22, 'daylight']];
const MORNING: Key[] = [[-14, 'night'], [-6, 'blue'], [-0.5, 'sunrise'], [6, 'sunrise'], [20, 'daylight']];

/** Pick the two presets bracketing this solar elevation and the blend between them. */
export function timePair(elevation: number, morning: boolean): { a: PresetKey; b: PresetKey; t: number } {
  const keys = morning ? MORNING : EVENING;
  if (elevation <= keys[0][0]) return { a: keys[0][1], b: keys[0][1], t: 0 };
  for (let i = 1; i < keys.length; i++) {
    if (elevation <= keys[i][0]) {
      const [e0, p0] = keys[i - 1], [e1, p1] = keys[i];
      const x = (elevation - e0) / (e1 - e0);
      return { a: p0, b: p1, t: x * x * (3 - 2 * x) };
    }
  }
  const last = keys[keys.length - 1][1];
  return { a: last, b: last, t: 0 };
}

/** Representative solar position per preset, used when a preset is chosen by hand. */
export const PRESET_SUN: Record<PresetKey, { elevation: number; morning: boolean }> = {
  sunrise: { elevation: 3, morning: true },
  daylight: { elevation: 52, morning: false },
  golden: { elevation: 4, morning: false },
  blue: { elevation: -5, morning: false },
  night: { elevation: -30, morning: false },
  monsoon: { elevation: 40, morning: false },
};
