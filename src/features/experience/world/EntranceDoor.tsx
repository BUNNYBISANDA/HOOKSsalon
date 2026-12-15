import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { DOOR, ramp } from '../config/sceneTimeline';
import { progress } from '../progress';
import { Box, Cyl } from './parts';
import { useKit } from './kit';

/** Glass entrance door: aluminium frame, glass, barber-stripe kick panel, push bar. Swings outward on its left hinge. */
export function EntranceDoor() {
  const { mats } = useKit();
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    const t = ramp(progress.value, DOOR.start, DOOR.end);
    // ease-out so the door slows as it reaches fully open
    if (ref.current) ref.current.rotation.y = DOOR.angle * (1 - Math.pow(1 - t, 2.2));
  });
  const W = 1.14;
  return (
    <group ref={ref} position={[-2.37, 0, -0.06]}>
      <Box size={[0.06, 2.3, 0.05]} mat={mats.blackSatin} position={[0.03, 1.15, 0]} />
      <Box size={[0.06, 2.3, 0.05]} mat={mats.blackSatin} position={[W - 0.03, 1.15, 0]} />
      <Box size={[W, 0.08, 0.05]} mat={mats.blackSatin} position={[W / 2, 2.26, 0]} />
      <Box size={[W, 0.06, 0.05]} mat={mats.blackSatin} position={[W / 2, 0.98, 0]} />
      <Box size={[W, 0.08, 0.05]} mat={mats.blackSatin} position={[W / 2, 0.04, 0]} />
      <Box size={[W - 0.1, 1.2, 0.012]} mat={mats.glass} position={[W / 2, 1.615, 0]} cast={false} />
      <Box size={[W - 0.1, 0.88, 0.02]} mat={mats.doorPanel} position={[W / 2, 0.52, 0]} />
      {[1, -1].map((s) => (
        <group key={s} position={[W - 0.15, 0, s * 0.075]}>
          <Cyl r={0.016} h={0.62} mat={mats.chrome} position={[0, 1.18, 0]} />
          <Cyl r={0.01} h={0.06} mat={mats.chrome} position={[0, 0.95, -s * 0.03]} rotation={[Math.PI / 2, 0, 0]} />
          <Cyl r={0.01} h={0.06} mat={mats.chrome} position={[0, 1.41, -s * 0.03]} rotation={[Math.PI / 2, 0, 0]} />
        </group>
      ))}
    </group>
  );
}
