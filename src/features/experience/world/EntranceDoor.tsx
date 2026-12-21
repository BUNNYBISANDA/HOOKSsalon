import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { DOOR, ramp } from '../config/sceneTimeline';
import { progress } from '../progress';
import { Box, Cyl, StaticBatch } from './parts';
import { useKit } from './kit';
import { STOREFRONT, DOOR_HINGE_Z } from './storefrontLayout';

/** Glass entrance door: aluminium frame, glass, barber-stripe kick panel, push bar. Swings outward on its left hinge. */
export function EntranceDoor() {
  const kit = useKit();
  const { mats, geo } = kit;
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    const t = ramp(progress.value, DOOR.start, DOOR.end);
    // ease-out so the door slows as it reaches fully open
    if (ref.current) ref.current.rotation.y = DOOR.angle * (1 - Math.pow(1 - t, 2.2));
  });
  const W = STOREFRONT.doorWindowJoin - STOREFRONT.left;
  return (
    <group ref={ref} position={[STOREFRONT.left, STOREFRONT.bottom, DOOR_HINGE_Z]}>
      <StaticBatch>
      <DoorFrame width={W} branded />
      <Box size={[W - 0.12, 1.50, 0.02]} mat={mats.doorPanel} position={[W / 2, 0.84, 0]} />
      <Box size={[W - 0.12, 0.79, 0.012]} mat={mats.hoursPaper} position={[W / 2, 2.23, 0]} cast={false} />
      <Box size={[W - 0.12, 0.205, 0.012]} mat={mats.doorClearGlass} position={[W / 2, 1.73, 0]} cast={false} />
      <mesh geometry={geo.plane} material={mats.hours} position={[W / 2, 2.23, .008]} scale={[W - .12, .79, 1]} receiveShadow />
      </StaticBatch>
    </group>
  );
}

/** Shared aluminium leaf and lockset. Only the striped entrance needs a middle rail. */
export function DoorFrame({ width: W, branded = false }: { width: number; branded?: boolean }) {
  const kit = useKit();
  const { mats } = kit;
  const pull = useMemo(() => {
    const path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -.19, .029), new THREE.Vector3(0, -.19, .061),
      new THREE.Vector3(0, -.17, .076), new THREE.Vector3(0, 0, .079),
      new THREE.Vector3(0, .17, .076), new THREE.Vector3(0, .19, .061),
      new THREE.Vector3(0, .19, .029),
    ]);
    return kit.keep(new THREE.TubeGeometry(path, 30, .017, 12, false));
  }, [kit]);
  // All rails butt against the inside edges of the full-height stiles.
  const left = .019 + .092, right = W - .013 - .118;
  const span = right - left, center = (left + right) / 2;
  const depth = .064, bottom = .0125, top = 2.6875;
  const panelBase = .09, panelTop = 1.59, glassBase = 1.6275, paperTop = 2.625;
  return (
    <>
      {/* APR2026: continuous full-height doorway alongside the glazed bays. */}
      <Box size={[.092, top - bottom, depth]} mat={mats.blackSatin} position={[left - .046, (top + bottom) / 2, 0]} />
      <Box size={[.118, top - bottom, depth]} mat={mats.blackSatin} position={[right + .059, (top + bottom) / 2, 0]} />
      {[[bottom, panelBase], ...(branded ? [[panelTop, glassBase]] : []), [paperTop, top]].map(([lo, hi]) => (
        <Box key={lo} size={[span, hi - lo, depth]} mat={mats.blackSatin} position={[center, (lo + hi) / 2, 0]} />
      ))}
      {(branded ? [1, -1] : [1]).map((s) => (
        <group key={s} position={[W - .068, 1.53, 0]} rotation={[0, s < 0 ? Math.PI : 0, 0]}>
          <mesh geometry={pull} material={mats.chrome} castShadow />
          {[-.19, .19].map(y => <Cyl key={y} r={.025} h={.012} mat={mats.brushed} position={[0, y, .037]} rotation={[Math.PI / 2, 0, 0]} />)}
        </group>
      ))}
      <Cyl r={.032} h={.019} mat={mats.brushed} position={[W - .068, 1.2, .041]} rotation={[Math.PI / 2, 0, 0]} />
      <Cyl r={.022} h={.006} mat={mats.chrome} position={[W - .068, 1.2, .053]} rotation={[Math.PI / 2, 0, 0]} />
      <Box size={[.006, .026, .004]} mat={mats.blackSatin} position={[W - .068, 1.2, .057]} />
    </>
  );
}
