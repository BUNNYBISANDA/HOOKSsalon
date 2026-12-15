import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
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

/** Large back-wall mirror that becomes the frame for the About content. */
export function FeatureMirror() {
  const kit = useKit();
  const { mats, geo } = kit;
  const halo = useMemo(() => kit.keep(mats.bulb.clone()), [kit, mats]);
  useFrame(() => {
    const k = ramp(progress.value, MIRROR_GLOW.start, MIRROR_GLOW.end);
    mats.featureMirror.emissive.setScalar(0.05 * k);
    mats.featureMirror.roughness = 0.04 + 0.16 * k;
    halo.emissiveIntensity = 0.6 + 1.6 * k;
  });
  return (
    <group position={[1.5, 1.55, -14.97]}>
      <mesh geometry={geo.plane} material={halo} position={[0, 0, -0.005]} scale={[2.78, 2.18, 1]} />
      <Box size={[2.6, 2.0, 0.05]} mat={mats.blackSatin} position={[0, 0, 0.02]} />
      <Box size={[2.42, 1.82, 0.012]} mat={mats.featureMirror} position={[0, 0, 0.05]} cast={false} />
    </group>
  );
}
