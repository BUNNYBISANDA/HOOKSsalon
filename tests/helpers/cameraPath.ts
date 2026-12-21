/* Geometry probes for the walkthrough camera (used by scripts/test.ts). */
import * as THREE from 'three';
import { createCameraSampler } from '@/features/experience/cameraSampler';
import { CAMERA_KEYS } from '@/features/experience/config/cameraPath';
import { DOOR, ramp } from '@/features/experience/config/sceneTimeline';
import { STOREFRONT, DOOR_HINGE_Z, DOOR_ENVELOPE } from '@/features/experience/world/storefrontLayout';

export const N = 6000;

export function samplePath(portrait: boolean) {
  const s = createCameraSampler(CAMERA_KEYS, portrait);
  const pts: THREE.Vector3[] = [];
  const tg = new THREE.Vector3();
  for (let k = 0; k <= N; k++) { const v = new THREE.Vector3(); s.sample(k / N, v, tg); pts.push(v); }
  return pts;
}

/** Largest ratio between consecutive per-step speeds while moving (1 = perfectly smooth). */
export function worstSpeedJump(pts: THREE.Vector3[]) {
  const speeds = pts.slice(1).map((c, k) => c.distanceTo(pts[k]) * N); // metres per unit progress
  const moving = speeds.filter((v) => v > 1e-3).sort((a, b) => a - b);
  const floor = 0.25 * moving[Math.floor(moving.length / 2)]; // ignore starts/stops at holds
  let worst = { ratio: 1, p: 0 };
  let prev = 0;
  for (let k = 1; k < pts.length; k++) {
    const v = speeds[k - 1];
    if (k > 1 && Math.min(v, prev) > floor) {
      const r = Math.max(v, prev) / Math.min(v, prev);
      if (r > worst.ratio) worst = { ratio: r, p: k / N };
    }
    prev = v;
  }
  return worst;
}

type Box = { name: string; x: [number, number]; z: [number, number]; yMax: number; yMin?: number };
const STATIONS = [-3.2, -6.4, -9.6, -12.8];
const BOXES: Box[] = [
  { name: 'tool plinth + tools', x: [0.94, 1.56], z: [-8.33, -6.07], yMax: 1.45 },
  { name: 'reception counter', x: [-3.04, -0.52], z: [-12.52, -11.68], yMax: 1.3 },
  { name: 'waiting bench', x: [-3.4, -2.7], z: [-6.3, -4.3], yMax: 1.1 },
  { name: 'console', x: [-3.4, -2.85], z: [-3.4, -1.4], yMax: 0.8 },
  { name: 'station counters', x: [2.85, 3.4], z: [-13.5, -2.6], yMax: 1.2 },
  ...STATIONS.map((z, i): Box => ({ name: `chair ${i + 1}`, x: [1.7 - 0.7, 1.7 + 0.7], z: [z - 0.7, z + 0.7], yMax: 1.55 })),
];

function boxDist(p: THREE.Vector3, b: Box) {
  if (p.y > b.yMax + 0.2 || p.y < (b.yMin ?? -1)) return Infinity;
  const dx = Math.max(b.x[0] - p.x, 0, p.x - b.x[1]);
  const dz = Math.max(b.z[0] - p.z, 0, p.z - b.z[1]);
  return Math.hypot(dx, dz);
}

/** Minimum clearance between the camera and solid geometry along the whole path. */
export function clearance(pts: THREE.Vector3[]) {
  let worst = { d: Infinity, what: '', p: 0 };
  const note = (d: number, what: string, k: number) => { if (d < worst.d) worst = { d, what, p: k / N }; };
  pts.forEach((c, k) => {
    const p = k / N;
    // facade wall (z -0.3..0): only the door opening x -2.4..-1.2 is passable
    if (c.z < 0.05 && c.z > -0.35) note(Math.min(c.x - STOREFRONT.left, STOREFRONT.doorWindowJoin - c.x), 'door frame', k);
    // the door leaf, swinging outward on its hinge at (-2.37, -0.06)
    const ang = DOOR.angle * (1 - Math.pow(1 - ramp(p, DOOR.start, DOOR.end), 2.2));
    const hx = STOREFRONT.left, hz = DOOR_HINGE_Z, tx = hx + Math.cos(ang) * DOOR_ENVELOPE.width, tz = hz - Math.sin(ang) * DOOR_ENVELOPE.width;
    const seg = new THREE.Vector2(tx - hx, tz - hz), rel = new THREE.Vector2(c.x - hx, c.z - hz);
    const t = THREE.MathUtils.clamp(rel.dot(seg) / seg.lengthSq(), 0, 1);
    note(Math.hypot(rel.x - seg.x * t, rel.y - seg.y * t), 'door leaf', k);
    if (c.z < -0.35) {
      note(Math.min(c.x + 3.4, 3.4 - c.x, c.z + 15), 'room walls', k);
      note(3.4 - c.y, 'ceiling', k);
      for (const b of BOXES) note(boxDist(c, b), b.name, k);
    }
  });
  return worst;
}

/** Progress at which the camera first comes within `z` metres of the door, and how open the door is then. */
export function doorWhenReached(pts: THREE.Vector3[], z = 0.6) {
  const k = pts.findIndex((c) => c.z < z);
  return { p: k / N, open: ramp(k / N, DOOR.start, DOOR.end) };
}
