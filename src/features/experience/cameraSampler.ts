import * as THREE from 'three';
import type { CameraKey, V3 } from './config/cameraPath';

/**
 * Pure camera-path sampler shared by the CameraRig and the automated tests.
 *
 * Position and look-target each run on their own centripetal Catmull-Rom curve, sampled by
 * ARC LENGTH so the camera moves at an even speed in metres. Scroll progress is mapped to arc
 * length with a monotone cubic (Fritsch–Carlson) spline through the keys, so speed changes are
 * continuous (no lurch at key boundaries) and the camera never moves backwards. A key's `hold`
 * creates a plateau where the camera rests while the visitor keeps scrolling; `ease` controls
 * how much the camera slows when passing a key.
 */

/** Monotone cubic Hermite interpolation y(x), with per-knot tangent scale (0 = flat). */
export class MonotoneSpline {
  private m: number[];
  constructor(private xs: number[], private ys: number[], scale: number[]) {
    const n = xs.length;
    const d: number[] = [];
    for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
    const m = new Array<number>(n).fill(0);
    m[0] = d[0];
    m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) {
      if (d[i - 1] * d[i] <= 0) m[i] = 0;
      else {
        // weighted harmonic mean (Fritsch–Butland) keeps the curve monotone
        const w1 = 2 * (xs[i + 1] - xs[i]) + (xs[i] - xs[i - 1]);
        const w2 = (xs[i + 1] - xs[i]) + 2 * (xs[i] - xs[i - 1]);
        m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
      }
    }
    this.m = m.map((v, i) => v * scale[i]);
  }
  at(x: number): number {
    const { xs, ys, m } = this;
    const n = xs.length;
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (i < n - 2 && x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i];
    const t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  }
}

function arcFractions(curve: THREE.CatmullRomCurve3, nPoints: number) {
  const per = 160;
  curve.arcLengthDivisions = (nPoints - 1) * per;
  const L = curve.getLengths();
  const total = L[L.length - 1] || 1;
  return Array.from({ length: nPoints }, (_, i) => L[i * per] / total);
}

export interface CameraSample { fov: number }

export function createCameraSampler(keys: CameraKey[], portrait: boolean) {
  const pick = (k: CameraKey, which: 'pos' | 'target'): V3 => (portrait ? (which === 'pos' ? k.mobilePos : k.mobileTarget) : undefined) ?? k[which];
  const posCurve = new THREE.CatmullRomCurve3(keys.map((k) => new THREE.Vector3(...pick(k, 'pos'))), false, 'centripetal');
  const tgtCurve = new THREE.CatmullRomCurve3(keys.map((k) => new THREE.Vector3(...pick(k, 'target'))), false, 'centripetal');
  const sPos = arcFractions(posCurve, keys.length);
  const sTgt = arcFractions(tgtCurve, keys.length);

  // knots: every key at `at`; held keys repeat at `at + hold` with flat tangents
  const xs: number[] = [], yPos: number[] = [], yTgt: number[] = [], yFov: number[] = [], scale: number[] = [];
  keys.forEach((k, i) => {
    const fov = (portrait ? k.mobileFov : undefined) ?? k.fov ?? 42;
    const flat = k.hold ? 0 : 1 - (k.ease ?? 0.5);
    xs.push(k.at); yPos.push(sPos[i]); yTgt.push(sTgt[i]); yFov.push(fov); scale.push(flat);
    if (k.hold) { xs.push(k.at + k.hold); yPos.push(sPos[i]); yTgt.push(sTgt[i]); yFov.push(fov); scale.push(0); }
  });
  const mapPos = new MonotoneSpline(xs, yPos, scale);
  const mapTgt = new MonotoneSpline(xs, yTgt, scale);
  const mapFov = new MonotoneSpline(xs, yFov, scale);

  return {
    /** Writes the camera position and look-target for progress p (0..1); returns the base fov. */
    sample(p: number, outPos: THREE.Vector3, outTarget: THREE.Vector3): number {
      posCurve.getPointAt(THREE.MathUtils.clamp(mapPos.at(p), 0, 1), outPos);
      tgtCurve.getPointAt(THREE.MathUtils.clamp(mapTgt.at(p), 0, 1), outTarget);
      return mapFov.at(p);
    },
  };
}

/** Widen the vertical field of view on portrait screens so the frame still reads. */
export function fovForAspect(fov: number, aspect: number) {
  return aspect < 1 ? Math.min(74, fov * (1 + (1 - aspect) * 0.75)) : fov;
}
