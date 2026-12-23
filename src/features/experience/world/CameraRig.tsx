import { catalogueLayout } from '../config/catalogueLayout';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { createCameraSampler, fovForAspect } from '../cameraSampler';
import { CAMERA_KEYS, PARALLAX } from '../config/cameraPath';
import { LIGHT_BLEND, MENU_VIEW, PARALLAX_FADE_START, ramp } from '../config/sceneTimeline';
import { cameraState, debugFlags } from '../debug';
import { progress } from '../progress';

const UP = new THREE.Vector3(0, 1, 0);

// Smooth only the local camera offset. Scroll still drives the path directly.
function useParallax(goal: THREE.Vector2) {
  useEffect(() => {
    let neutral: [number, number] | undefined;
    let mouse = false;
    const reset = () => { neutral = undefined; mouse = false; goal.set(0, 0); };
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      mouse = true;
      goal.set(2 * e.clientX / window.innerWidth - 1, 1 - 2 * e.clientY / window.innerHeight);
    };
    const tilt = ({ beta, gamma }: DeviceOrientationEvent) => {
      if (mouse || document.hidden || beta == null || gamma == null ||
          !Number.isFinite(beta) || !Number.isFinite(gamma)) return;
      neutral ??= [beta, gamma];
      const angle = THREE.MathUtils.degToRad(screen.orientation?.angle ?? window.orientation ?? 0);
      const x = gamma - neutral[1];
      const y = THREE.MathUtils.euclideanModulo(beta - neutral[0] + 180, 360) - 180;
      goal.set((x * Math.cos(angle) + y * Math.sin(angle)) / 11,
        (x * Math.sin(angle) - y * Math.cos(angle)) / 13).clampScalar(-1, 1);
    };
    const api = window.DeviceOrientationEvent as (typeof DeviceOrientationEvent & {
      requestPermission?: () => Promise<string>;
    }) | undefined;
    let disposed = false;
    const listen = () => {
      if (!disposed) window.addEventListener('deviceorientation', tilt);
    };
    const request = async () => {
      try { if (await api?.requestPermission?.() === 'granted') listen(); }
      catch { /* Keep normal scrolling when motion access is unavailable. */ }
    };
    if (navigator.maxTouchPoints || matchMedia('(pointer: coarse)').matches) {
      listen();
      if (api?.requestPermission) window.addEventListener('click', request, { once: true });
    }
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('blur', reset);
    document.documentElement.addEventListener('mouseleave', reset);
    document.addEventListener('visibilitychange', reset);
    screen.orientation?.addEventListener('change', reset);
    return () => {
      disposed = true;
      window.removeEventListener('click', request);
      window.removeEventListener('deviceorientation', tilt);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('blur', reset);
      document.documentElement.removeEventListener('mouseleave', reset);
      document.removeEventListener('visibilitychange', reset);
      screen.orientation?.removeEventListener('change', reset);
    };
  }, [goal]);
}

/** Shared by the opening camera and the two trees at the edges of the shot. */
export function openingLens(width: number, height: number) {
  const aspect = width / height;
  const portrait = aspect < .9;
  const fov = portrait ? Math.max(fovForAspect(CAMERA_KEYS[0].mobileFov!, aspect), 60 + 13 * (1 - ramp(height, 640, 805)))
    : THREE.MathUtils.clamp(42 * 1.58 / aspect, 39, 55);
  const x = portrait ? 0 : THREE.MathUtils.clamp(.073 + (width - 1450) / 25000, .055, .09);
  const y = portrait ? .11 : -.018 - .042 * (1 - ramp(height, 770, 900)) * ramp(aspect, 1.48, 1.78);
  return { fov, x, y, portrait };
}

export function CameraRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const hero = useMemo(() => openingLens(size.width, size.height), [size.width, size.height]);
  const { portrait } = hero;
  const sampler = useMemo(() => createCameraSampler(CAMERA_KEYS, portrait), [portrait]);

  const tmp = useMemo(() => ({
    pos: new THREE.Vector3(), target: new THREE.Vector3(), dir: new THREE.Vector3(), right: new THREE.Vector3(), up: new THREE.Vector3(),
    pointer: new THREE.Vector2(), goal: new THREE.Vector2(),
  }), []);
  const lastLens = useRef({ x: 0, y: 0, width: 0, height: 0 });

  useParallax(tmp.goal);
  useFrame((_, delta) => {
    const p = progress.value;
    const baseFov = sampler.sample(p, tmp.pos, tmp.target);


    // pointer parallax in camera space; damped so a fast mouse never jerks the frame
    const response = 1 - Math.exp(-Math.min(delta, 0.1) * 5);
    if (debugFlags.parallax) tmp.pointer.lerp(tmp.goal, response);
    else tmp.pointer.multiplyScalar(1 - response);
    const amp = THREE.MathUtils.lerp(PARALLAX.outside, PARALLAX.inside, ramp(p, 0.08, LIGHT_BLEND.start))
      * (1 - ramp(p, PARALLAX_FADE_START, MENU_VIEW));
    tmp.dir.subVectors(tmp.target, tmp.pos).normalize();
    tmp.right.crossVectors(tmp.dir, UP).normalize();
    tmp.up.crossVectors(tmp.right, tmp.dir);
    tmp.pos.addScaledVector(tmp.right, tmp.pointer.x * amp).addScaledVector(tmp.up, tmp.pointer.y * amp * 0.45);

    // Follow a fraction of the dolly so the facade moves against the foreground.
    const follow = amp * (portrait ? 0.13 : 0.24);
    tmp.target.addScaledVector(tmp.right, tmp.pointer.x * follow)
      .addScaledVector(tmp.up, tmp.pointer.y * follow * 0.45);
    camera.position.copy(tmp.pos);
    camera.lookAt(tmp.target);
    tmp.target.toArray(cameraState.target);
    const aspect = size.width / size.height;
    const vertical = fovForAspect(baseFov, aspect);
    // Keep the first seat on the edge of the row shot across desktop widths.
    const row = portrait ? 0 : ramp(p, 0.48, 0.58) * (1 - ramp(p, 0.58, MENU_VIEW));
    const rowFov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(38)) / aspect));
    // Decentre the lens, leaving the physical path through the doorway intact.
    // The portrait composition reserves the lower part for the copy or catalogue.
    const opening = 1 - ramp(p, .02, .28);
    const seated = ramp(p, .52, MENU_VIEW);
    const { stacked, space } = catalogueLayout(size.width);
    const insideFov = stacked ? Math.max(vertical, 64) : 47 + 10 * (1 - ramp(aspect, 1, 1.5));
    const pathFov = THREE.MathUtils.lerp(vertical, THREE.MathUtils.clamp(rowFov, 39, 62), row);
    const fov = THREE.MathUtils.lerp(THREE.MathUtils.lerp(pathFov, hero.fov, opening), insideFov, seated);
    // Centre the chair in the space beside the printed menu.
    const chairShift = .5 - space / (2 * size.width);
    const x = size.width * (chairShift * seated - hero.x * opening);
    const y = size.height * (hero.y * opening + (stacked ? .176 : -.03) * seated);
    const lens = lastLens.current;
    if (lens.x !== x || lens.y !== y || lens.width !== size.width || lens.height !== size.height || camera.fov !== fov) {
      camera.fov = fov;
      camera.setViewOffset(size.width, size.height, x, y, size.width, size.height);
      Object.assign(lens, { x, y, width: size.width, height: size.height });
    }
    cameraState.pos[0] = camera.position.x; cameraState.pos[1] = camera.position.y; cameraState.pos[2] = camera.position.z;
    cameraState.fov = fov;
  });
  return null;
}
