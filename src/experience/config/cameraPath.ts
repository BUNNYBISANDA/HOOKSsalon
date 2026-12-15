/**
 * Camera choreography for the walkthrough. Units are metres; the shopfront is the plane z = 0,
 * the street is z > 0 and the shop interior runs from z = 0 to z = -15 (x from -5 to 5).
 *
 * Each key pins the camera position and look-target at a scroll progress (`at`, 0..1).
 * Positions and targets are interpolated on separate centripetal Catmull-Rom curves.
 * `ease` (0..1) controls how much the camera settles at a key (1 = full stop, 0 = fly through).
 * `mobilePos` / `mobileTarget` override framing on portrait screens.
 */
export type V3 = [number, number, number];

export interface CameraKey {
  at: number;
  pos: V3;
  target: V3;
  fov?: number;
  ease?: number;
  mobilePos?: V3;
  mobileTarget?: V3;
}

/** z of the four service tools on the display plinth (see sceneTimeline.TOOLS). */
const T = [-6.45, -6.95, -7.45, -7.95];
const toolKey = (at: number, z: number): CameraKey => ({
  at,
  pos: [0.05, 1.38, z - 0.1],
  target: [1.25, 1.06, z - 0.32], // tool sits right of centre; copy sits on the left
  fov: 36,
  ease: 0.85,
  mobilePos: [0.15, 1.3, z],
  mobileTarget: [1.25, 0.88, z],
});

export const CAMERA_KEYS: CameraKey[] = [
  // 01 Outside — across the street, facing the shop
  { at: 0.0, pos: [0.9, 1.75, 12.8], target: [0.2, 1.35, 0], fov: 40, ease: 0.4, mobilePos: [-1.1, 1.6, 9.2], mobileTarget: [-1.1, 2.15, 0] },
  { at: 0.14, pos: [0.4, 1.7, 11.0], target: [-0.7, 1.45, 0], fov: 40, ease: 0.2, mobilePos: [-1.5, 1.6, 7.6], mobileTarget: [-1.7, 1.9, 0] },
  // 02 Approach and pass through the door
  { at: 0.225, pos: [-1.65, 1.6, 4.0], target: [-1.8, 1.45, -2], fov: 42, ease: 0.15 },
  { at: 0.3, pos: [-1.75, 1.6, -1.0], target: [-0.4, 1.45, -7], fov: 46, ease: 0.3 },
  // 03 Welcome inside — the hero chair turns to meet you
  { at: 0.38, pos: [-0.25, 1.6, -1.9], target: [3.0, 0.95, -3.35], fov: 44, ease: 0.6, mobileTarget: [2.9, 0.9, -3.3] },
  { at: 0.45, pos: [1.25, 1.55, -4.75], target: [3.25, 0.9, -3.3], fov: 42, ease: 0.2 },
  // 04 Services — a close-up per tool
  toolKey(0.51, T[0]),
  toolKey(0.565, T[1]),
  toolKey(0.62, T[2]),
  toolKey(0.675, T[3]),
  // 05 The mirror fills the frame
  { at: 0.735, pos: [0.85, 1.6, -9.5], target: [1.4, 1.5, -14.5], fov: 44, ease: 0.1 },
  { at: 0.8, pos: [1.5, 1.55, -12.05], target: [1.5, 1.55, -15], fov: 40, ease: 0.9, mobilePos: [1.5, 1.55, -11.2] },
  { at: 0.845, pos: [1.5, 1.55, -12.15], target: [1.5, 1.55, -15], fov: 40, ease: 0.6, mobilePos: [1.5, 1.55, -11.3] },
  // 06 Reception
  { at: 0.9, pos: [0.5, 1.6, -9.4], target: [-2.3, 1.15, -10.9], fov: 42, ease: 0.3 },
  { at: 0.935, pos: [0.3, 1.55, -9.6], target: [-2.5, 1.1, -10.75], fov: 40, ease: 0.8, mobilePos: [-0.4, 1.55, -10.2], mobileTarget: [-2.75, 1.0, -11.95] },
  // 07 Final wide shot from the back of the shop toward the open door
  { at: 1.0, pos: [2.0, 2.15, -14.05], target: [-0.6, 1.25, -1.0], fov: 56, ease: 1 },
];

/** Strength of the pointer parallax (metres) outside vs inside. Kept small to avoid motion sickness. */
export const PARALLAX = { outside: 0.28, inside: 0.06 };
/** Camera inertia: higher = snappier. */
export const CAMERA_DAMPING = { position: 5.5, rotation: 6.5 };
