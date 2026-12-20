import { useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '../config/cameraPath';
import { Box, ContactBlob, Cyl, Instances, NoShadows } from './parts';
import { cushion, useKit } from './kit';

export const STATIONS = [-3.2, -6.4, -9.6, -12.8];

// Products on the left-wall shelves (bottles + jars), and string bulbs by the entrance.
const SHELF_Y = [1.05, 1.45, 1.85];
const BOTTLES: [V3, V3, number?][] = [];
const JARS: [V3, V3, number?][] = [];
SHELF_Y.forEach((y, si) => {
  for (let i = 0; i < 11; i++) {
    const z = -7.5 - i * 0.19 - (si % 2) * 0.06;
    if ((i + si) % 3 === 0) JARS.push([[-4.86, y + 0.055, z], [0.045, 0.08, 0.045]]);
    else BOTTLES.push([[-4.86, y + 0.1 + (i % 2) * 0.015, z], [0.032, 0.17 + (i % 2) * 0.03, 0.032]]);
  }
});
const BULBS: [V3, V3, number?][] = Array.from({ length: 11 }, (_, i) => [[-4.86, 2.55 - Math.sin((i / 10) * Math.PI) * 0.12, -0.9 - i * 0.33], [0.035, 0.035, 0.035]]);
const SPOTS: [V3, V3, number?][] = [-1.4, 1.8].flatMap((x) => [-2, -4.5, -9, -11.5, -14].map((z): [V3, V3, number?] => [[x, 3.33, z], [0.055, 0.12, 0.055]]));

function Pendant({ x, z, warm }: { x: number; z: number; warm?: boolean }) {
  const { mats, geo } = useKit();
  return (
    <group position={[x, 0, z]}>
      <mesh geometry={geo.cylLow} material={mats.blackMatte} position={[0, 3.0, 0]} scale={[0.006, 0.8, 0.006]} />
      <mesh position={[0, 2.5, 0]} castShadow>
        <cylinderGeometry args={[0.06, 0.25, 0.24, 36, 1, true]} />
        <meshStandardMaterial attach="material" color="#161616" roughness={0.35} metalness={0.3} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 2.39, 0]} rotation={[Math.PI / 2, 0, 0]} material={warm ? mats.bulbWarm : mats.bulb}>
        <circleGeometry args={[0.2, 32]} />
      </mesh>
    </group>
  );
}

/** Room shell, ceiling details, lighting fixtures, waiting area, shelves and the TV wall. */
export function Interior() {
  const kit = useKit();
  const { mats, geo } = kit;
  const g = useMemo(() => ({
    benchSeat: kit.keep(cushion(0.55, 0.14, 1.9, 0.04, 0.06)),
    benchBack: kit.keep(cushion(0.14, 0.5, 1.9, 0.04, 0.05)),
    leaf: (() => { const c = kit.keep(new THREE.ConeGeometry(0.03, 1, 4)); c.translate(0, 0.5, 0); return c; })(),
  }), [kit]);
  const plantLeaves = useMemo<[V3, V3, number?][]>(() => Array.from({ length: 16 }, (_, i) => [[-4.6 + Math.cos(i) * 0.08, 0.55, -4.05 + Math.sin(i * 2) * 0.08], [1, 0.5 + (i % 4) * 0.15, 1], i]), []);

  return (
    <group>
      {/* shell: front faces sit 5cm behind the shopfront wall (z -0.3) so they never z-fight with the facade */}
      <mesh geometry={geo.plane} material={mats.floor} position={[0, 0, -7.5]} rotation={[-Math.PI / 2, 0, 0]} scale={[10, 15, 1]} receiveShadow />
      <Box size={[10.6, 0.8, 14.95]} mat={mats.ceiling} position={[0, 3.8, -7.825]} />
      <Box size={[0.3, 3.4, 14.65]} mat={mats.wall} position={[-5.15, 1.7, -7.675]} />
      <Box size={[0.3, 3.4, 14.65]} mat={mats.wall} position={[5.15, 1.7, -7.675]} />
      <Box size={[10.6, 3.4, 0.3]} mat={mats.wall} position={[0, 1.7, -15.15]} />
      {/* skirting */}
      <Box size={[0.02, 0.08, 14.6]} mat={mats.blackMatte} position={[-4.99, 0.04, -7.7]} cast={false} />
      <Box size={[0.02, 0.08, 14.6]} mat={mats.blackMatte} position={[4.99, 0.04, -7.7]} cast={false} />

      <NoShadows>
      {/* ceiling: track rails with spot cans, AC unit */}
      {[-1.4, 1.8].map((x) => <Box key={x} size={[0.04, 0.035, 13.6]} mat={mats.blackMatte} position={[x, 3.385, -7.8]} cast={false} />)}
      <Instances geometry={geo.cylLow} material={mats.blackSatin} items={SPOTS} cast={false} />
      <Box size={[0.26, 0.3, 1.0]} mat={mats.white} position={[-4.86, 2.95, -6.6]} />

      {/* pendants over the chairs, a pair over the aisle */}
      {STATIONS.map((z) => <Pendant key={z} x={2.85} z={z} />)}
      <Pendant x={-0.9} z={-4.8} warm />
      <Pendant x={-0.9} z={-9.9} warm />

      {/* entrance wall on the left: black accent panel, HOOK screen, console, string bulbs */}
      <Box size={[0.04, 3.4, 3.6]} mat={mats.darkWall} position={[-4.98, 1.7, -2.45]} cast={false} />
      <Box size={[0.05, 0.64, 1.08]} mat={mats.blackSatin} position={[-4.93, 1.85, -2.4]} />
      <mesh geometry={geo.plane} material={mats.tv} position={[-4.896, 1.85, -2.4]} rotation={[0, Math.PI / 2, 0]} scale={[1.0, 0.56, 1]} />
      <Box size={[0.45, 0.75, 1.9]} mat={mats.blackSatin} position={[-4.73, 0.375, -2.4]} />
      <Box size={[0.06, 0.06, 3.7]} mat={mats.charcoal} position={[-4.92, 2.66, -2.55]} />
      <Instances geometry={geo.sphere} material={mats.bulbWarm} items={BULBS} cast={false} />

      {/* waiting bench + side table + plant */}
      <ContactBlob position={[-4.6, 0, -5.3]} size={[0.9, 2.4]} />
      <Box size={[0.5, 0.38, 1.85]} mat={mats.blackMatte} position={[-4.65, 0.19, -5.3]} />
      <mesh geometry={g.benchSeat} material={mats.leather} position={[-4.62, 0.46, -5.3]} castShadow receiveShadow />
      <mesh geometry={g.benchBack} material={mats.leather} position={[-4.9, 0.8, -5.3]} castShadow />
      <Cyl r={0.22} h={0.03} mat={mats.stone} position={[-4.55, 0.52, -6.6]} />
      <Cyl r={0.025} h={0.5} mat={mats.chrome} position={[-4.55, 0.25, -6.6]} />
      <Cyl r={0.16} h={0.015} mat={mats.chrome} position={[-4.55, 0.008, -6.6]} />
      <Box size={[0.2, 0.025, 0.27]} mat={mats.white} position={[-4.55, 0.548, -6.6]} />
      <Cyl r={0.17} h={0.4} mat={mats.blackMatte} position={[-4.6, 0.2, -4.05]} />
      <Instances geometry={g.leaf} material={mats.plant} items={plantLeaves} />

      {/* retail shelves */}
      {SHELF_Y.map((y) => <Box key={y} size={[0.26, 0.03, 2.3]} mat={mats.blackSatin} position={[-4.87, y, -8.45]} />)}
      <Instances geometry={geo.cyl} material={mats.white} items={BOTTLES} />
      <Instances geometry={geo.cyl} material={mats.blackSatin} items={JARS} />
      </NoShadows>
    </group>
  );
}
