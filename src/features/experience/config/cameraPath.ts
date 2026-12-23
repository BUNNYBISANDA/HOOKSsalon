/**
 * Camera choreography for the walkthrough. Units are metres; the shopfront is the plane z = 0,
 * the street is z > 0 and the shop interior runs from z = 0 to z = -15 (x from -3.4 to 3.4).
 *
 * Each key pins the camera position and look-target at a scroll progress `at` (0..1).
 * - `hold`: the camera rests on this shot from `at` to `at + hold` (a pause paced by scroll).
 * - `ease`: 0 = fly through the key, 1 = slow almost to a stop as it passes.
 * - `mobilePos` / `mobileTarget`: framing overrides for portrait screens.
 * Sampling (arc-length, monotone timing) lives in ../cameraSampler.ts.
 */
import { MENU_VIEW } from './sceneTimeline';

export type V3 = [number, number, number];

export interface CameraKey {
  at: number;
  pos: V3;
  target: V3;
  fov?: number;
  ease?: number;
  hold?: number;
  mobilePos?: V3;
  mobileTarget?: V3;
  mobileFov?: number;
}

export const CAMERA_KEYS: CameraKey[] = [
  // 01 Outside: street approach from the blade-sign side.
  { at: 0.0, ease: 0, pos: [-5.4, 1.59, 10.9], target: [-0.55, 1.92, 0], fov: 37.5, mobilePos: [-3.8, 1.48, 12.2], mobileTarget: [-0.09, 1.48, 0], mobileFov: 45 },
  { at: 0.20, pos: [-2.17, 1.6, 7.0], target: [-1.35, 1.49, 0], fov: 39, ease: 0, mobilePos: [-2.05, 1.55, 7.8], mobileTarget: [-1.46, 1.43, 0] },
  // Door transition: approach and pass through the open door
  { at: 0.31, pos: [-1.8, 1.6, 4.2], target: [-1.48, 1.47, -2], fov: 42, ease: 0 },
  { at: 0.48, pos: [-1.78, 1.6, -0.9], target: [-0.67, 1.44, -7], fov: 45, ease: 0 },
  // Sweep across the row, then settle on station two as the catalogue appears.
  { at: 0.58, ease: 0, pos: [-1.55, 1.39, -2.65], target: [1.56, 1.01, -6.46], fov: 47,
    mobilePos: [-1.94, 1.35, -2.68], mobileTarget: [1.28, 1.04, -7.5], mobileFov: 49 },
  { at: MENU_VIEW, hold: 1 - MENU_VIEW, pos: [-1.36, 1.19, -3.72], target: [1.7, 0.98, -6.4], fov: 42,
    mobilePos: [-1.56, 1.22, -3.42], mobileTarget: [1.7, 1, -6.4], mobileFov: 42 },
];

/** Strength of the pointer parallax (metres) outside vs inside. Kept small to avoid motion sickness. */
export const PARALLAX = { outside: 1.15, inside: 0.14 };
