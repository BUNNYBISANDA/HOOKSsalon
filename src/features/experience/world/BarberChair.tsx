import { forwardRef, useMemo } from 'react';
import * as THREE from 'three';
import type { V3 } from '../config/cameraPath';
import { Box, ContactBlob, Cyl } from './parts';
import { cushion, useKit } from './kit';

/**
 * Hydraulic barber chair: chrome base and column, black leather seat, reclining back,
 * headrest, armrests, leg rest and chrome footrest. Front faces local +z.
 */
let shared: Record<string, THREE.BufferGeometry> | null = null;

export const BarberChair = forwardRef<THREE.Group, { position: V3; rotationY?: number }>(function BarberChair({ position, rotationY = 0 }, ref) {
  const kit = useKit();
  const { mats } = kit;
  const g = useMemo(() => {
    if (!shared) {
      shared = {
        seat: cushion(0.58, 0.13, 0.56, 0.04, 0.08),
        back: cushion(0.56, 0.66, 0.13, 0.04, 0.12),
        head: cushion(0.3, 0.15, 0.1, 0.035, 0.06),
        arm: cushion(0.09, 0.06, 0.48, 0.022, 0.02),
        leg: cushion(0.5, 0.34, 0.08, 0.03, 0.05),
      };
      Object.values(shared).forEach((x) => kit.keep({ dispose: () => { x.dispose(); shared = null; } }));
    }
    return shared;
  }, [kit]);
  const tilt = -0.14;
  return (
    <group position={position}>
      <ContactBlob position={[0, 0, 0.05]} size={[1.3, 1.4]} />
      <group ref={ref} rotation={[0, rotationY, 0]}>
        {/* base & hydraulics */}
        <Cyl r={0.34} h={0.04} mat={mats.chrome} position={[0, 0.02, 0]} />
        <Cyl r={0.12} h={0.14} mat={mats.blackSatin} position={[0, 0.11, 0]} />
        <Cyl r={0.068} h={0.3} mat={mats.chrome} position={[0, 0.32, 0]} />
        <Box size={[0.13, 0.02, 0.07]} mat={mats.chrome} position={[0.16, 0.1, 0.2]} />
        <Box size={[0.5, 0.05, 0.5]} mat={mats.blackSatin} position={[0, 0.47, 0]} />
        {/* seat */}
        <mesh geometry={g.seat} material={mats.leather} position={[0, 0.56, 0.02]} castShadow receiveShadow />
        {/* back + shell + headrest */}
        <group position={[0, 0.98, -0.27]} rotation={[tilt, 0, 0]}>
          <mesh geometry={g.back} material={mats.leather} castShadow receiveShadow />
          <Box size={[0.5, 0.6, 0.03]} mat={mats.blackSatin} position={[0, 0, -0.075]} />
          <Cyl r={0.014} h={0.16} mat={mats.chrome} position={[0, 0.38, -0.04]} />
          <mesh geometry={g.head} material={mats.leather} position={[0, 0.47, -0.02]} castShadow />
        </group>
        {/* armrests */}
        {[1, -1].map((s) => (
          <group key={s} position={[s * 0.335, 0, 0]}>
            <mesh geometry={g.arm} material={mats.leather} position={[0, 0.8, 0.03]} castShadow />
            <Cyl r={0.018} h={0.27} mat={mats.chrome} position={[0, 0.655, 0.21]} />
            <Box size={[0.03, 0.27, 0.03]} mat={mats.chrome} position={[0, 0.655, -0.17]} />
            <Box size={[0.03, 0.03, 0.44]} mat={mats.chrome} position={[0, 0.525, 0.02]} />
          </group>
        ))}
        {/* leg rest + footrest */}
        <mesh geometry={g.leg} material={mats.leather} position={[0, 0.36, 0.36]} rotation={[-0.35, 0, 0]} castShadow />
        {[1, -1].map((s) => <Cyl key={s} r={0.012} h={0.3} mat={mats.chrome} position={[s * 0.19, 0.27, 0.46]} rotation={[-0.35, 0, 0]} />)}
        <Box size={[0.44, 0.025, 0.2]} mat={mats.chrome} position={[0, 0.15, 0.53]} />
      </group>
    </group>
  );
});
