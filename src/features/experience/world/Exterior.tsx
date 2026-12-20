import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { V3 } from '../config/cameraPath';
import { Box, Cyl, Instances } from './parts';
import { useKit } from './kit';

/** Facade pieces around the door (x -2.4..-1.2) and shop window (x -0.6..3.6). Wall is z -0.3..0. */
const FACADE: { x: [number, number]; y: [number, number] }[] = [
  { x: [-5, -2.4], y: [0, 4.2] },
  { x: [-2.4, -1.2], y: [2.35, 4.2] },
  { x: [-1.2, -0.6], y: [0, 4.2] },
  { x: [-0.6, 3.6], y: [0, 0.45] },
  { x: [-0.6, 3.6], y: [2.75, 4.2] },
  { x: [3.6, 5], y: [0, 4.2] },
];

const SLATS: [V3, V3, number?][] = Array.from({ length: 31 }, (_, i) => [[-5.25 + i * 0.35, 3.93, 1.15], [0.05, 0.07, 2.25]]);
const LEAVES: [V3, V3, number?][] = Array.from({ length: 34 }, (_, i) => {
  const r = Math.sin(i * 12.9898) * 43758.5453; const f = r - Math.floor(r);
  return [[-0.25 + (i / 33) * 3.5 + (f - 0.5) * 0.08, 0.42, 0.33 + (f - 0.5) * 0.2], [1, 0.55 + f * 0.6, 1], f * 6];
});

function BarberPole() {
  const { mats } = useKit();
  useFrame((_, dt) => { mats.pole.map!.offset.y -= dt * 0.22; });
  return (
    <group position={[4.3, 1.8, 0.3]}>
      <Box size={[0.06, 0.06, 0.3]} mat={mats.chrome} position={[0, 0.48, -0.15]} />
      <Box size={[0.06, 0.06, 0.3]} mat={mats.chrome} position={[0, -0.48, -0.15]} />
      <Cyl r={0.095} h={0.8} mat={mats.pole} />
      <Cyl r={0.115} h={0.07} mat={mats.chrome} position={[0, 0.43, 0]} />
      <Cyl r={0.115} h={0.07} mat={mats.chrome} position={[0, -0.43, 0]} />
      <mesh position={[0, 0.5, 0]} scale={0.09} material={mats.chrome}><sphereGeometry args={[1, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
    </group>
  );
}

export function Exterior() {
  const kit = useKit();
  const { mats, geo } = kit;
  const ribMats = useMemo(
    () => FACADE.map(({ x, y }) => {
      const m = kit.keep(mats.rib.clone());
      const t = kit.keep(mats.rib.map!.clone());
      t.repeat.set((x[1] - x[0]) / 1.2, (y[1] - y[0]) / 1.2);
      t.needsUpdate = true;
      m.map = t;
      return m;
    }),
    [kit, mats],
  );
  const leaf = useMemo(() => { const g = kit.keep(new THREE.ConeGeometry(0.03, 1, 4)); g.translate(0, 0.5, 0); return g; }, [kit]);

  return (
    <group>
      {/* Facade */}
      {FACADE.map(({ x, y }, i) => (
        <Box key={i} size={[x[1] - x[0], y[1] - y[0], 0.3]} mat={ribMats[i]} position={[(x[0] + x[1]) / 2, (y[0] + y[1]) / 2, -0.15]} />
      ))}
      <Box size={[10.6, 0.3, 0.4]} mat={mats.charcoal} position={[0, 4.35, -0.1]} />

      {/* Door frame (the leaf is <EntranceDoor/>) */}
      <Box size={[0.06, 2.35, 0.32]} mat={mats.blackSatin} position={[-2.43, 1.175, -0.15]} />
      <Box size={[0.06, 2.35, 0.32]} mat={mats.blackSatin} position={[-1.17, 1.175, -0.15]} />
      <Box size={[1.32, 0.06, 0.32]} mat={mats.blackSatin} position={[-1.8, 2.35, -0.15]} />
      <Box size={[1.2, 0.015, 0.3]} mat={mats.brushed} position={[-1.8, 0.008, -0.15]} />

      {/* Shop window: glass + black mullions */}
      <mesh geometry={geo.plane} material={mats.glass} position={[1.5, 1.6, -0.12]} scale={[4.2, 2.3, 1]} />
      {[-0.57, 0.83, 2.2, 3.57].map((x) => <Box key={x} size={[0.06, 2.3, 0.1]} mat={mats.blackSatin} position={[x, 1.6, -0.1]} />)}
      {[0.48, 2.72].map((y) => <Box key={y} size={[4.2, 0.06, 0.12]} mat={mats.blackSatin} position={[1.5, y, -0.08]} />)}
      <Box size={[4.25, 0.05, 0.25]} mat={mats.brushed} position={[1.5, 0.46, 0.05]} />

      {/* Hours panel and HOOK lightbox */}
      <mesh geometry={geo.plane} material={mats.hours} position={[-3.65, 1.4, 0.008]} scale={[1.15, 0.86, 1]} />
      <Box size={[0.72, 0.72, 0.14]} mat={mats.blackSatin} position={[-3.65, 2.75, 0.07]} />
      <mesh geometry={geo.plane} material={mats.lightbox} position={[-3.65, 2.75, 0.148]} scale={[0.68, 0.68, 1]} />

      {/* Canopy with slatted underside; sign on the fascia */}
      <Box size={[10.6, 0.1, 2.35]} mat={mats.charcoal} position={[0, 4.03, 1.12]} />
      <Instances geometry={geo.box} material={mats.blackSatin} items={SLATS} />
      <Box size={[10.6, 0.62, 0.1]} mat={mats.blackMatte} position={[0, 3.72, 2.3]} />
      <mesh geometry={geo.plane} material={mats.sign} position={[0, 3.72, 2.358]} scale={[10.6, 0.62, 1]} />
      <mesh geometry={geo.plane} material={mats.neonSign} position={[0, 3.72, 2.366]} scale={[10.6, 1.865, 1]} renderOrder={2} />

      <BarberPole />

      {/* Planter under the window + cactus by the door */}
      <Box size={[3.6, 0.42, 0.42]} mat={mats.blackMatte} position={[1.5, 0.21, 0.32]} />
      <Instances geometry={leaf} material={mats.plantSway} items={LEAVES} />
      <Cyl r={0.2} h={0.48} mat={mats.terracotta} position={[-4.45, 0.24, 0.5]} />
      <Cyl r={0.07} h={0.75} mat={mats.plant} position={[-4.45, 0.85, 0.5]} />
      <Cyl r={0.05} h={0.3} mat={mats.plant} position={[-4.33, 0.95, 0.5]} rotation={[0, 0, -0.5]} />

      {/* Street */}
      <mesh geometry={geo.plane} material={mats.pavement} position={[0, 0, 4.1]} rotation={[-Math.PI / 2, 0, 0]} scale={[30, 8.2, 1]} receiveShadow />
      <Box size={[30, 0.16, 0.26]} mat={mats.kerb} position={[0, 0.0, 8.33]} />
      <mesh geometry={geo.plane} material={mats.asphalt} position={[0, -0.12, 16]} rotation={[-Math.PI / 2, 0, 0]} scale={[60, 15.4, 1]} receiveShadow />
      <Box size={[0.08, 4.8, 0.08]} mat={mats.charcoal} position={[6.9, 2.4, 7.7]} />
      <Box size={[1.1, 0.06, 0.08]} mat={mats.charcoal} position={[6.4, 4.75, 7.7]} />
      <Box size={[0.42, 0.1, 0.18]} mat={mats.blackSatin} position={[5.9, 4.7, 7.7]} />

      {/* Neighbouring units: inner edge tucked 5cm under the facade so no sunlit side face (shadow acne) shows in the seam */}
      <Box size={[10, 5.0, 0.48]} mat={mats.concrete} position={[-9.95, 2.5, -0.26]} />
      <Box size={[4.4, 2.5, 0.06]} mat={mats.rib} position={[-8.6, 1.25, 0.03]} />
      <Box size={[9.8, 0.12, 1.8]} mat={mats.charcoal} position={[-10.05, 3.2, 0.9]} />
      <Box size={[10, 4.6, 0.48]} mat={mats.concreteDark} position={[9.95, 2.3, -0.26]} />
      <Box size={[5.2, 2.6, 0.06]} mat={mats.rib} position={[9.2, 1.3, 0.03]} />
      <Box size={[9.8, 0.12, 2.0]} mat={mats.charcoal} position={[10.05, 3.45, 1.0]} />
    </group>
  );
}
