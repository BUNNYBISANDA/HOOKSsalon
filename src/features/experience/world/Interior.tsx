import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { chairFocus, ramp } from '../config/sceneTimeline';
import { progress } from '../progress';
import * as THREE from 'three';
import type { V3 } from '../config/cameraPath';
import { Box, ContactBlob, Cyl, Instances, NoShadows } from './parts';
import { cushion, useKit } from './kit';
import { STOREFRONT } from './storefrontLayout';

export const STATIONS = [-3.2, -6.4, -9.6, -12.8];
export const PENDANTS = [
  ...STATIONS.map(z => ({ x: 1.25, z, warm: false })),
  ...[-4.8, -9.9].map(z => ({ x: -.9, z, warm: true })),
];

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
const SPOTS: [V3, V3, number?][] = [-1.4, 1.8].flatMap((x) => [-2, -4.5, -9, -11.5, -14].map((z): [V3, V3, number?] => [[x, 3.32, z], [0.115, 0.15, 0.115]]));

function Pendant({ x, z, warm, shade, mats }: { mats: Record<string, THREE.Material>; x: number; z: number; warm?: boolean; shade: THREE.BufferGeometry }) {
  const { geo } = useKit();
  return (
    <group position={[x, 0, z]}>
      <mesh geometry={geo.cylLow} material={mats.blackSatin} position={[0, 3.365, 0]} scale={[0.047, 0.06, 0.047]} />
      <mesh geometry={geo.cylLow} material={mats.blackMatte} position={[0, 2.99, 0]} scale={[0.005, 0.72, 0.005]} />
      <mesh geometry={shade} material={mats.blackSatin} position={[0, 2.5, 0]} />
      <mesh position={[0, 2.375, 0]} rotation={[Math.PI / 2, 0, 0]} material={warm ? mats.bulbWarm : mats.bulb}>
        <circleGeometry args={[0.226, 32]} />
      </mesh>
    </group>
  );
}

/** Room shell, ceiling details, lighting fixtures, waiting area and shelves. */
export function Pendants() {
  const kit = useKit();
  const fixtures = useRef<THREE.Group>(null);
  const materials = useMemo(() => {
    const { blackSatin, blackMatte, bulb, bulbWarm } = kit.mats;
    return Object.fromEntries(Object.entries({ blackSatin, blackMatte, bulb, bulbWarm }).map(([name, source]) => {
      const material = kit.keep(source.clone());
      material.transparent = true;
      return [name, material];
    }));
  }, [kit]);
  useFrame(() => {
    const opacity = ramp(progress.value, 0.33, 0.455);
    const fill = 1 - .978 * chairFocus(progress.value);
    materials.bulb.emissiveIntensity = 3 * fill;
    materials.bulbWarm.emissiveIntensity = 2.2 * fill;
    fixtures.current!.visible = opacity > 0;
    for (const material of Object.values(materials)) {
      material.opacity = opacity;
      material.depthWrite = opacity === 1;
    }
  });
  const shade = useMemo(() => kit.keep(new THREE.LatheGeometry([
      new THREE.Vector2(0.235, -0.125), new THREE.Vector2(0.248, -0.115),
      new THREE.Vector2(0.24, -0.055), new THREE.Vector2(0.215, 0.018),
      new THREE.Vector2(0.17, 0.077), new THREE.Vector2(0.105, 0.117),
      new THREE.Vector2(0.065, 0.13), new THREE.Vector2(0.056, 0.20),
      new THREE.Vector2(0.002, 0.20),
    ], 32)), [kit]);
  return <group ref={fixtures} visible={false}>
      {/* pendants over the chairs, a pair over the aisle */}
      {PENDANTS.map(p => <Pendant key={p.z} {...p} shade={shade} mats={materials} />)}
  </group>;
}

// Open rear-right alcove. Keep the floor pattern continuous across the threshold.
function RearAlcove() {
  const kit = useKit();
  const { mats } = kit;
  const floor = useMemo(() => {
    const plane = kit.keep(new THREE.PlaneGeometry(2.55, 3.2));
    const uv = plane.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (4.25 + uv.getX(i) * 2.55) / 6.8, 1 + uv.getY(i) * 3.2 / 15);
    }
    return plane;
  }, [kit]);
  return <>
    <Box size={[4.55, 3.4, .3]} mat={mats.wall} position={[-1.425, 1.7, -15.15]} />
    <Box size={[.3, 3.4, 2.9]} mat={mats.wall} position={[.7, 1.7, -16.75]} />
    <Box size={[.3, 3.4, 3.2]} mat={mats.wall} position={[3.55, 1.7, -16.6]} />
    <Box size={[3.15, 3.4, .3]} mat={mats.wall} position={[2.125, 1.7, -18.35]} />
    <Box size={[3.15, .8, 3.2]} mat={mats.ceiling} position={[2.125, 3.8, -16.9]} />
    <mesh geometry={floor} material={mats.floor} position={[2.125, 0, -16.6]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow />
    <Box size={[4.25,.08,.02]} mat={mats.blackMatte} position={[-1.275,.04,-14.99]} />
    <Box size={[2.55,.08,.02]} mat={mats.blackMatte} position={[2.125,.04,-18.19]} />
    {[.86,3.39].map(x => <Box key={x} size={[.02,.08,3.2]} mat={mats.blackMatte} position={[x,.04,-16.6]} />)}
  </>;
}

export function RoomShell() {
  const { geo, mats } = useKit();
  return <>
      {/* shell: front faces sit 5cm behind the shopfront wall (z -0.3) so they never z-fight with the facade */}
      <mesh geometry={geo.plane} material={mats.floor} position={[0, 0, -7.5]} rotation={[-Math.PI / 2, 0, 0]} scale={[6.8, 15, 1]} receiveShadow />
      <Box size={[7.4, 0.8, 14.95]} mat={mats.ceiling} position={[0, 3.8, -7.825]} />
      <Box size={[0.3, 3.4, 14.65]} mat={mats.wall} position={[-3.55, 1.7, -7.675]} />
      <Box size={[0.3, 3.4, 14.65]} mat={mats.wall} position={[3.55, 1.7, -7.675]} />
      <RearAlcove />
  </>;
}

export function Interior() {
  const kit = useKit();
  const { mats, geo } = kit;
  const g = useMemo(() => ({
    benchSeat: kit.keep(cushion(0.55, 0.14, 1.9, 0.04, 0.06)),
    benchBack: kit.keep(cushion(0.14, 0.5, 1.9, 0.04, 0.05)),

  }), [kit]);

  return (
    <group>
      {/* Painted inner face of the exterior cladding, terminating at the
          shared opening edges. The outer metal facade remains unchanged. */}
      <Box size={[STOREFRONT.left + 3.4, 3.4, 0.012]} mat={mats.wall} position={[(STOREFRONT.left - 3.4) / 2, 1.7, -0.306]} cast={false} />
      <Box size={[3.4 - STOREFRONT.right, 3.4, 0.012]} mat={mats.wall} position={[(3.4 + STOREFRONT.right) / 2, 1.7, -0.306]} cast={false} />
      <Box size={[STOREFRONT.right - STOREFRONT.left, 3.4 - STOREFRONT.top, 0.012]} mat={mats.wall} position={[(STOREFRONT.right + STOREFRONT.left) / 2, (3.4 + STOREFRONT.top) / 2, -0.306]} cast={false} />
      {/* skirting */}
      <Box size={[0.02, 0.08, 14.6]} mat={mats.blackMatte} position={[-3.39, 0.04, -7.7]} cast={false} />
      <Box size={[0.02, 0.08, 14.6]} mat={mats.blackMatte} position={[3.39, 0.04, -7.7]} cast={false} />

      <NoShadows>
      {/* Structural cross-beams and conduit visible in V01 and INT2022. */}
      {[-2.5,-6.2,-10.0,-13.7].map(z => <Box key={z} size={[6.8,0.16,0.23]} mat={mats.ceiling} position={[0,3.32,z]} />)}
      <Box size={[0.028,0.028,14.2]} mat={mats.brushed} position={[-3.28,3.16,-7.55]} />
      {/* V01 shows square surface-mounted downlights and pale conduit. */}
      {[-1.4, 1.8].map((x) => <Box key={x} size={[0.022, 0.023, 13.6]} mat={mats.ceiling} position={[x, 3.385, -7.8]} cast={false} />)}
      <Instances geometry={geo.box} material={mats.blackSatin} items={SPOTS} cast={false} />
      <Instances geometry={geo.cylLow} material={mats.bulb} items={SPOTS.map(([p]): [V3, V3] => [[p[0], p[1] - 0.078, p[2]], [0.042, 0.008, 0.042]])} cast={false} />
      <group position={[1.6, 0, 0]}>
      <Box size={[0.26, 0.3, 1.0]} mat={mats.white} position={[-4.86, 2.95, -6.6]} />
      <Box size={[0.015, 0.065, 0.86]} mat={mats.charcoal} position={[-4.721, 2.852, -6.6]} />



      {/* entrance wall on the left: black accent panel, console and string bulbs */}
      <Box size={[0.04, 3.4, 3.6]} mat={mats.darkWall} position={[-4.98, 1.7, -2.45]} cast={false} />
      <Box size={[0.45, 0.75, 1.9]} mat={mats.blackSatin} position={[-4.73, 0.375, -2.4]} />
      <Box size={[0.06, 0.06, 3.7]} mat={mats.charcoal} position={[-4.92, 2.66, -2.55]} />
      <Instances geometry={geo.sphere} material={mats.bulbWarm} items={BULBS} cast={false} />

      {/* waiting bench and side table */}
      <ContactBlob position={[-4.6, 0, -5.3]} size={[0.9, 2.4]} />
      <Box size={[0.5, 0.38, 1.85]} mat={mats.blackMatte} position={[-4.65, 0.19, -5.3]} />
      <mesh geometry={g.benchSeat} material={mats.leather} position={[-4.62, 0.46, -5.3]} castShadow receiveShadow />
      <mesh geometry={g.benchBack} material={mats.leather} position={[-4.9, 0.8, -5.3]} castShadow />
      <Cyl r={0.22} h={0.03} mat={mats.stone} position={[-4.55, 0.52, -6.6]} />
      <Cyl r={0.025} h={0.5} mat={mats.chrome} position={[-4.55, 0.25, -6.6]} />
      <Cyl r={0.16} h={0.015} mat={mats.chrome} position={[-4.55, 0.008, -6.6]} />
      <Box size={[0.2, 0.025, 0.27]} mat={mats.white} position={[-4.55, 0.548, -6.6]} />

      {/* retail shelves */}
      {SHELF_Y.map((y) => <Box key={y} size={[0.26, 0.03, 2.3]} mat={mats.blackSatin} position={[-4.87, y, -8.45]} />)}
      <Instances geometry={geo.cyl} material={mats.white} items={BOTTLES} />
      <Instances geometry={geo.cyl} material={mats.blackSatin} items={JARS} />
      </group>
      </NoShadows>
    </group>
  );
}
