import * as THREE from 'three';
import { createState, type PresetKey } from './environmentPresets';
import type { WeatherNow } from './weatherService';

/** Dev/preview overrides. `null` means "automatic". The production site never writes to this. */
export interface EnvOverrides {
  preset: 'auto' | PresetKey;
  /** Minutes after local midnight, Asia/Bangkok. */
  minutes: number | null;
  cloudCover: number | null;
  cloudSpeed: number;
  sunIntensity: number;
  /** Scene azimuth of the sun in degrees from the facade normal (negative = left, positive = right). */
  sunPhi: number | null;
  haze: number | null;
  rain: number | null;
  wet: number | null;
  wind: number | null;
  exposure: number;
  quality: 'auto' | 'high' | 'medium' | 'low';
}

export const defaultOverrides = (): EnvOverrides => ({
  preset: 'auto', minutes: null, cloudCover: null, cloudSpeed: 1, sunIntensity: 1, sunPhi: null,
  haze: null, rain: null, wet: null, wind: null, exposure: 1, quality: 'auto',
});

export const overrides: EnvOverrides = defaultOverrides();
const listeners = new Set<() => void>();
let version = 0;
export const subscribeOverrides = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const overridesVersion = () => version;
export function setOverrides(patch: Partial<EnvOverrides>) { Object.assign(overrides, patch); version++; listeners.forEach((f) => f()); }
export function resetOverrides() { Object.assign(overrides, defaultOverrides()); version++; listeners.forEach((f) => f()); }

export type Quality = 'high' | 'medium' | 'low';

/** The one authoritative, mutable environment state. Written by EnvironmentController, read by everything else. */
export const env = {
  state: createState(),
  /** Unit vector toward the sun in scene space (x right, y up, z toward the street). May point below the horizon. */
  sunDir: new THREE.Vector3(0, 1, 0),
  /** Direction the shadow-casting light comes from (sun by day, moon at night). */
  lightDir: new THREE.Vector3(0.4, 0.8, 0.45),
  sunElevation: 45,
  weather: null as WeatherNow | null,
  /** Accumulated ground wetness 0..1 (builds while raining, dries slowly). */
  wetness: 0,
  /** Seconds of simulated animation time (clamped delta, never jumps). */
  time: 0,
  /** Accumulated cloud drift in sky-projection units. */
  drift: new THREE.Vector2(),
  quality: 'high' as Quality,
  reducedMotion: false,
  /** Dev: jump straight to the target look on the next frame (no easing). */
  snap: false,
  /** Label of what the controller is currently showing (for the dev panel). */
  label: '',
};

/** Shader uniforms shared by every material that reacts to the environment. */
export const envUniforms = {
  uTime: { value: 0 },
  uWind: { value: 0.25 },
  uWet: { value: 0 },
};
