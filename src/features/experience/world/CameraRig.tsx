import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { createCameraSampler, fovForAspect } from '../cameraSampler';
import { CAMERA_KEYS, PARALLAX } from '../config/cameraPath';
import { LIGHT_BLEND, ramp } from '../config/sceneTimeline';
import { cameraState, debugFlags } from '../debug';
import { progress } from '../progress';

const UP = new THREE.Vector3(0, 1, 0);
const coarsePointer = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

/**
 * Scroll-driven camera. Lenis is the only smoothing on scroll input; the camera sits exactly on
 * the sampled path for the current progress, so overlays and 3D always agree and the camera
 * never floats after scrolling stops. Only the pointer parallax offset is damped
 * (frame-rate independent), and it is disabled on touch screens.
 */
export function CameraRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const portrait = size.width / size.height < 0.9;
  const sampler = useMemo(() => createCameraSampler(CAMERA_KEYS, portrait), [portrait]);

  const tmp = useMemo(() => ({
    pos: new THREE.Vector3(), target: new THREE.Vector3(), dir: new THREE.Vector3(), right: new THREE.Vector3(), up: new THREE.Vector3(),
    pointer: new THREE.Vector2(), goal: new THREE.Vector2(),
  }), []);
  const lastFov = useRef(0);

  useFrame((state, delta) => {
    const p = progress.value;
    const baseFov = sampler.sample(p, tmp.pos, tmp.target);
    cameraState.target[0] = tmp.target.x; cameraState.target[1] = tmp.target.y; cameraState.target[2] = tmp.target.z;

    // pointer parallax in camera space; damped so a fast mouse never jerks the frame
    const usePointer = debugFlags.parallax && !coarsePointer;
    tmp.goal.set(usePointer ? state.pointer.x : 0, usePointer ? state.pointer.y : 0);
    tmp.pointer.lerp(tmp.goal, 1 - Math.exp(-Math.min(delta, 0.1) * 3));
    const amp = THREE.MathUtils.lerp(PARALLAX.outside, PARALLAX.inside, ramp(p, LIGHT_BLEND.start, LIGHT_BLEND.end))
      * ramp(p, CAMERA_KEYS[0].hold ?? 0, CAMERA_KEYS[1].at);
    tmp.dir.subVectors(tmp.target, tmp.pos).normalize();
    tmp.right.crossVectors(tmp.dir, UP).normalize();
    tmp.up.crossVectors(tmp.right, tmp.dir);
    tmp.pos.addScaledVector(tmp.right, tmp.pointer.x * amp).addScaledVector(tmp.up, tmp.pointer.y * amp * 0.45);

    camera.position.copy(tmp.pos);
    camera.lookAt(tmp.target);
    const fov = fovForAspect(baseFov, size.width / size.height);
    if (Math.abs(fov - lastFov.current) > 1e-4) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
      lastFov.current = fov;
    }
    cameraState.pos[0] = camera.position.x; cameraState.pos[1] = camera.position.y; cameraState.pos[2] = camera.position.z;
    cameraState.fov = fov;
  });
  return null;
}
