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
import { CHAIR_HOLD } from './sceneTimeline';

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
  { at: 0.0, ease: 0, pos: [-5.4, 1.59, 10.9], target: [-0.38, 2.28, 0], fov: 35, mobilePos: [-3.8, 1.48, 12.2], mobileTarget: [-0.09, 1.48, 0], mobileFov: 43 },
  { at: 0.27, pos: [-1.4, 1.7, 7.0], target: [-1.5, 1.45, 0], fov: 40, ease: 0.1, mobilePos: [-1.4, 1.6, 8.0], mobileTarget: [-1.5, 0.8, 0] },
  // Door transition: approach and pass through the open door
  { at: 0.38, pos: [-1.62, 1.6, 4.2], target: [-1.8, 1.45, -2], fov: 42, ease: 0 },
  { at: 0.48, pos: [-1.78, 1.6, -0.9], target: [-0.5, 1.45, -7], fov: 46, ease: 0.15 },
  // 02 Interior: pass near the entrance and frame the first stations.
  { at: 0.57, ease: 0.35, pos: [-0.69, 1.6, -2.6], target: [0.05, 1.31, -8.6], fov: 48 },
  // chair approach: drift toward the hero chair as it turns to face us
  { at: 0.75, pos: [-1.8, 1.5, -4.1], target: [1.2, 1.0, -4.3], fov: 42, ease: 0.2 },
  // Finish on the first chair.
  {
    at: CHAIR_HOLD, hold: 1 - CHAIR_HOLD, pos: [-2.1, 1.35, -3.9], target: [1.7, 1.12, -3.2], fov: 44,
    mobilePos: [-2.54, 1.3, -3.9], mobileTarget: [1.7, 1.12, -3.2],
  },
];

/** Strength of the pointer parallax (metres) outside vs inside. Kept small to avoid motion sickness. */
export const PARALLAX = { outside: 0.22, inside: 0.05 };
