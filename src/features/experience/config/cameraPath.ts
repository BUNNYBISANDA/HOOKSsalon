/**
 * Camera choreography for the walkthrough. Units are metres; the shopfront is the plane z = 0,
 * the street is z > 0 and the shop interior runs from z = 0 to z = -15 (x from -5 to 5).
 *
 * Each key pins the camera position and look-target at a scroll progress `at` (0..1).
 * - `hold`: the camera rests on this shot from `at` to `at + hold` (a pause paced by scroll).
 * - `ease`: 0 = fly through the key, 1 = slow almost to a stop as it passes.
 * - `mobilePos` / `mobileTarget`: framing overrides for portrait screens.
 * Sampling (arc-length, monotone timing) lives in ../cameraSampler.ts.
 */
import { TABLET, TABLET_POS } from './sceneTimeline';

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
}

export const CAMERA_KEYS: CameraKey[] = [
  // 01 Outside — across the street, facing the shop (mobile: on the pavement, looking slightly down
  // so the shop sits in the upper half and the type sits on light paving)
  { at: 0.0, hold: 0.035, pos: [0.9, 1.75, 12.8], target: [0.2, 1.35, 0], fov: 40, mobilePos: [-1.1, 1.6, 9.4], mobileTarget: [-1.1, 0.5, 0] },
  { at: 0.11, pos: [0.3, 1.7, 10.4], target: [-0.8, 1.5, 0], fov: 40, ease: 0.1, mobilePos: [-1.4, 1.6, 8.0], mobileTarget: [-1.5, 0.8, 0] },
  // 02 Approach and pass through the open door
  { at: 0.18, pos: [-1.62, 1.6, 4.2], target: [-1.8, 1.45, -2], fov: 42, ease: 0 },
  { at: 0.245, pos: [-1.78, 1.6, -0.9], target: [-0.5, 1.45, -7], fov: 46, ease: 0.15 },
  // 03 Welcome inside — a held moment while the hero chair turns
  { at: 0.3, hold: 0.05, pos: [-0.25, 1.6, -1.9], target: [2.95, 1.0, -4.0], fov: 44, mobileTarget: [2.9, 0.9, -3.3] },
  { at: 0.41, pos: [1.25, 1.55, -4.75], target: [3.25, 0.95, -3.6], fov: 42, ease: 0.15 },
    // 04 Services — price list on the digital signage screen
  {
    at: TABLET.at - TABLET.hold / 2, hold: TABLET.hold, pos: [-1.7, 1.05, TABLET_POS[1] + 0.02], target: [TABLET_POS[0], 1.05, TABLET_POS[1]], fov: 36,
    mobilePos: [-3.2, 1.05, TABLET_POS[1]], mobileTarget: [TABLET_POS[0], 1.05, TABLET_POS[1]],
  },
  // 05 The mirror fills the frame
  { at: 0.754, pos: [0.85, 1.6, -9.5], target: [1.4, 1.5, -14.5], fov: 44, ease: 0.1 },
  { at: 0.788, hold: 0.06, pos: [1.5, 1.55, -12.1], target: [1.5, 1.55, -15], fov: 40, mobilePos: [1.5, 1.55, -11.25] },
  // 06 Reception — the counter is in frame before its message appears
  { at: 0.878, pos: [0.5, 1.6, -9.4], target: [-2.3, 1.15, -10.9], fov: 42, ease: 0.2 },
  { at: 0.9, hold: 0.04, pos: [0.3, 1.55, -9.6], target: [-2.5, 1.1, -10.75], fov: 40, mobilePos: [-0.4, 1.55, -10.2], mobileTarget: [-2.75, 1.0, -11.95] },
  // 07 Final wide shot from the back of the shop toward the open door — stable from 0.985 to 1
  { at: 0.985, hold: 0.015, pos: [2.0, 2.15, -14.05], target: [-0.6, 1.25, -1.0], fov: 56 },
];

/** Strength of the pointer parallax (metres) outside vs inside. Kept small to avoid motion sickness. */
export const PARALLAX = { outside: 0.22, inside: 0.05 };
