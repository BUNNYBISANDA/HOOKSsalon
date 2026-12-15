import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CAMERA_DAMPING, CAMERA_KEYS, PARALLAX } from '../config/cameraPath';
import { LIGHT_BLEND, clamp01, ramp } from '../config/sceneTimeline';
import { progress } from '../progress';

/** Cubic Hermite easing between keys: v0/v1 are the start/end speeds (0 = settle, 1 = fly through). */
function hermite(t: number, v0: number, v1: number) {
  const t2 = t * t, t3 = t2 * t;
  return (t3 - 2 * t2 + t) * v0 + (-2 * t3 + 3 * t2) + (t3 - t2) * v1;
}

const UP = new THREE.Vector3(0, 1, 0);

/**
 * Scroll-driven camera. Position and look-target each follow their own centripetal Catmull-Rom
 * curve through the keys in config/cameraPath.ts. Orientation is built from the look-target and
 * slerped, position is damped (inertia), and a small pointer parallax is layered on top.
 */
export function CameraRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const portrait = size.width / size.height < 0.9;

  const curves = useMemo(() => {
    const pts = (pick: 'pos' | 'target') => CAMERA_KEYS.map((k) => new THREE.Vector3(...((portrait ? (pick === 'pos' ? k.mobilePos : k.mobileTarget) : undefined) ?? k[pick])));
    return {
      pos: new THREE.CatmullRomCurve3(pts('pos'), false, 'centripetal'),
      target: new THREE.CatmullRomCurve3(pts('target'), false, 'centripetal'),
    };
  }, [portrait]);

  const tmp = useMemo(() => ({
    pos: new THREE.Vector3(), target: new THREE.Vector3(), dir: new THREE.Vector3(), right: new THREE.Vector3(), up: new THREE.Vector3(),
    m: new THREE.Matrix4(), q: new THREE.Quaternion(), smoothPointer: new THREE.Vector2(),
  }), []);
  const first = useRef(true);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.1);
    if (delta > 0.25) first.current = true; // resumed from a throttled/hidden tab: snap
    const p = progress.value;
    const keys = CAMERA_KEYS;
    const n = keys.length;
    let i = 0;
    while (i < n - 2 && p > keys[i + 1].at) i++;
    const a = keys[i], b = keys[i + 1];
    const local = clamp01((p - a.at) / (b.at - a.at));
    const f = hermite(local, 1 - (a.ease ?? 0.5), 1 - (b.ease ?? 0.5));
    const u = (i + f) / (n - 1);

    curves.pos.getPoint(u, tmp.pos);
    curves.target.getPoint(u, tmp.target);

    // pointer parallax in camera space, stronger outside than inside
    tmp.smoothPointer.lerp(state.pointer, 1 - Math.exp(-dt * 3));
    const inside = ramp(p, LIGHT_BLEND.start, LIGHT_BLEND.end);
    const amp = THREE.MathUtils.lerp(PARALLAX.outside, PARALLAX.inside, inside);
    tmp.dir.subVectors(tmp.target, tmp.pos).normalize();
    tmp.right.crossVectors(tmp.dir, UP).normalize();
    tmp.up.crossVectors(tmp.right, tmp.dir).normalize();
    tmp.pos.addScaledVector(tmp.right, tmp.smoothPointer.x * amp).addScaledVector(tmp.up, tmp.smoothPointer.y * amp * 0.45);

    // fov: interpolate, then widen on portrait screens so the frame still reads
    const fovA = a.fov ?? 42, fovB = b.fov ?? 42;
    let fov = THREE.MathUtils.lerp(fovA, fovB, f);
    const aspect = size.width / size.height;
    if (aspect < 1) fov = Math.min(74, fov * (1 + (1 - aspect) * 0.75));

    tmp.m.lookAt(tmp.pos, tmp.target, UP);
    tmp.q.setFromRotationMatrix(tmp.m);
    if (first.current) {
      camera.position.copy(tmp.pos);
      camera.quaternion.copy(tmp.q);
      camera.fov = fov;
      first.current = false;
    } else {
      camera.position.lerp(tmp.pos, 1 - Math.exp(-dt * CAMERA_DAMPING.position));
      camera.quaternion.slerp(tmp.q, 1 - Math.exp(-dt * CAMERA_DAMPING.rotation));
      camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt * 4));
    }
    camera.updateProjectionMatrix();
  });
  return null;
}
