import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { V3 } from '../config/cameraPath';
import { MIRROR_GLOW, ramp } from '../config/sceneTimeline';
import { progress } from '../progress';
import { Box, ContactBlob, Cyl, Instances } from './parts';
import { cushion, useKit } from './kit';

const FLUTES: [V3, V3, number?][] = Array.from({ length: 30 }, (_, i) => [[-2.53, 0.5, -13.25 + i * 0.079], [0.03, 0.94, 0.055]]);

/** Reception counter at the back-left with the booking tablet, plus the wordmark wall. */
export function Reception() {
  const kit = useKit();
  const { mats, geo } = kit;
  const tablet = useMemo(() => kit.keep(cushion(0.27, 0.19, 0.012, 0.004, 0.012)), [kit]);
  return (
    <group>
      <ContactBlob position={[-2.9, 0, -12.1]} size={[1.4, 3.0]} />
      <Box size={[0.7, 1.02, 2.4]} mat={mats.blackSatin} position={[-2.9, 0.51, -12.1]} />
      <Instances geometry={geo.box} material={mats.blackMatte} items={FLUTES} />
      <Box size={[0.84, 0.05, 2.52]} mat={mats.stone} position={[-2.9, 1.045, -12.1]} />
      {/* booking tablet on a chrome stand, turned toward the aisle */}
      <group position={[-2.72, 1.07, -11.85]} rotation={[0, Math.PI / 2 - 0.35, 0]}>
        <Cyl r={0.05} h={0.01} mat={mats.chrome} position={[0, 0.005, 0]} />
        <Cyl r={0.01} h={0.1} mat={mats.chrome} position={[0, 0.055, -0.01]} rotation={[-0.3, 0, 0]} />
        <group position={[0, 0.16, 0]} rotation={[-0.42, 0, 0]}>
          <mesh geometry={tablet} material={mats.blackSatin} castShadow />
          <mesh geometry={geo.plane} material={mats.tablet} position={[0, 0, 0.0075]} scale={[0.25, 0.17, 1]} />
        </group>
      </group>
      <Box size={[0.3, 0.035, 0.22]} mat={mats.white} position={[-2.85, 1.087, -12.5]} />
      <Cyl r={0.05} h={0.12} mat={mats.blackMatte} position={[-2.85, 1.13, -13.05]} />
      {/* stool behind the counter */}
      <Cyl r={0.19} h={0.06} mat={mats.leather} position={[-3.7, 0.72, -12.3]} />
      <Cyl r={0.022} h={0.7} mat={mats.chrome} position={[-3.7, 0.35, -12.3]} />
      <Cyl r={0.2} h={0.015} mat={mats.chrome} position={[-3.7, 0.008, -12.3]} />
      {/* charcoal wall panel with the wordmark */}
      <Box size={[3.8, 3.4, 0.04]} mat={mats.darkWall} position={[-3.1, 1.7, -14.98]} cast={false} />
      <mesh geometry={geo.plane} material={mats.wallMark} position={[-3.1, 2.35, -14.955]} scale={[1.9, 0.475, 1]} />
      {/* small pendants over the counter */}
      {[-11.4, -12.8].map((z) => (
        <group key={z} position={[-2.9, 0, z]}>
          <Cyl r={0.004} h={1.2} mat={mats.blackMatte} position={[0, 2.8, 0]} cast={false} />
          <Cyl r={0.07} h={0.2} mat={mats.blackSatin} position={[0, 2.12, 0]} />
          <mesh geometry={geo.sphere} material={mats.bulbWarm} position={[0, 2.0, 0]} scale={0.045} />
        </group>
      ))}
    </group>
  );
}

const MIRROR_POS: V3 = [1.5, 1.55, -14.97];
/** Visible glass of the feature mirror, in metres (the black frame adds 0.09 on each side). */
const GLASS = { w: 2.42, h: 1.82 };
const SMOKE = new THREE.Color('#15171a');
const SILVER = new THREE.Color('#3a3e42');

/**
 * Large back-wall mirror that becomes the frame for the About content. As the camera arrives it
 * darkens to smoked glass, and its on-screen rectangle is published as CSS variables
 * (--mirror-x/y/w/h on <html>) so the HTML content sits exactly inside the glass.
 */
export function FeatureMirror() {
  const kit = useKit();
  const { mats, geo } = kit;
  const halo = useMemo(() => kit.keep(mats.bulb.clone()), [kit, mats]);
  const tmp = useMemo(() => ({ v: new THREE.Vector3(), last: [0, 0, 0, 0] }), []);
  const published = useRef(false);
  useFrame(({ camera, size }) => {
    const p = progress.value;
    const k = ramp(p, MIRROR_GLOW.start, MIRROR_GLOW.end);
    const m = mats.featureMirror;
    m.color.lerpColors(SILVER, SMOKE, k);
    m.emissive.setScalar(0);
    m.roughness = 0.04 + 0.26 * k; // soften the bright light reflections into a gentle haze
    m.envMapIntensity = 1 - 0.75 * k;
    halo.emissiveIntensity = 0.6 + 1.2 * k;

    // project the glass corners only around the mirror scene
    const root = document.documentElement.style;
    if (p < MIRROR_GLOW.start - 0.03 || p > 0.87) {
      if (published.current) { ['x', 'y', 'w', 'h'].forEach((n) => root.removeProperty(`--mirror-${n}`)); published.current = false; tmp.last.fill(0); }
      return;
    }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      tmp.v.set(MIRROR_POS[0] + (sx * GLASS.w) / 2, MIRROR_POS[1] + (sy * GLASS.h) / 2, MIRROR_POS[2] + 0.056).project(camera);
      const px = (tmp.v.x * 0.5 + 0.5) * size.width;
      const py = (-tmp.v.y * 0.5 + 0.5) * size.height;
      x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
    }
    const next = [x0, y0, x1 - x0, y1 - y0];
    if (next.some((n, i) => Math.abs(n - tmp.last[i]) > 0.5)) {
      ['x', 'y', 'w', 'h'].forEach((n, i) => root.setProperty(`--mirror-${n}`, `${next[i].toFixed(1)}px`));
      tmp.last = next;
      published.current = true;
    }
  });
  return (
    <group position={MIRROR_POS}>
      <mesh geometry={geo.plane} material={halo} position={[0, 0, -0.005]} scale={[2.78, 2.18, 1]} />
      <Box size={[2.6, 2.0, 0.05]} mat={mats.blackSatin} position={[0, 0, 0.02]} />
      <Box size={[GLASS.w, GLASS.h, 0.012]} mat={mats.featureMirror} position={[0, 0, 0.05]} cast={false} />
    </group>
  );
}
