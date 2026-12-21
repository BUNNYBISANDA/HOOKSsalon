import { forwardRef } from 'react';
import * as THREE from 'three';
import type { V3 } from '../config/cameraPath';
import { Box, ContactBlob, Cyl, Instances } from './parts';
import { useKit } from './kit';

/**
 * IN09, INT2022 / HRES01: padded rectangular hydraulic chair with polished
 * circular base, open metal arm supports and black tread in a metal footrest.
 * Front faces local +z; the swivel group and chair envelope remain unchanged.
 */
export const BarberChair = forwardRef<THREE.Group, { position: V3; rotationY?: number }>(function BarberChair({ position, rotationY = 0 }, ref) {
  const { mats, geo } = useKit();
  const g = geo.chair;
  const tilt = -0.14;
  return (
    <group position={position}>
      <ContactBlob position={[0, 0, 0.05]} size={[1.3, 1.4]} />
      <group ref={ref} rotation={[0, rotationY, 0]}>
        {/* Black rubber floor ring and polished circular platform, with the hydraulic pump above. */}
        <Cyl r={0.34} h={0.022} mat={mats.blackSatin} position={[0, 0.011, 0]} />
        <Cyl r={0.329} h={0.028} mat={mats.chrome} position={[0, 0.028, 0]} />
        <Cyl r={0.12} h={0.11} mat={mats.blackSatin} position={[0, 0.098, 0]} />
        <Cyl r={0.085} h={0.045} mat={mats.brushed} position={[0, 0.16, 0]} />
        <Cyl r={0.068} h={0.3} mat={mats.chrome} position={[0, 0.32, 0]} />
        <Box size={[0.105, 0.025, 0.03]} mat={mats.chrome} position={[0.1, 0.1, 0.145]} rotation={[0, -0.55, 0]} />
        <Box size={[0.11, 0.026, 0.07]} mat={mats.blackSatin} position={[0.16, 0.1, 0.2]} />
        <Box size={[0.5, 0.05, 0.5]} mat={mats.blackSatin} position={[0, 0.47, 0]} />

        {/* Full-width padded seat, separated from the metal base mechanism. */}
        <mesh geometry={g.seat} material={mats.leather} position={[0, 0.555, 0.02]} scale={[1, 1.08, 1]} castShadow receiveShadow />

        {/* Rectangular upholstered back, thin dark shell and a broad adjustable headrest. */}
        <group position={[0, 0.965, -0.27]} rotation={[tilt, 0, 0]}>
          <mesh geometry={g.back} material={mats.leather} scale={[1.03, 1.01, 1.08]} castShadow receiveShadow />
          <mesh geometry={g.back} material={mats.blackSatin} position={[0, 0, -0.077]} scale={[0.89, 0.91, 0.2]} />
          <Instances geometry={geo.cylLow} material={mats.chrome} items={[
            [[-0.075, 0.38, -0.04], [0.012, 0.16, 0.012]],
            [[0.075, 0.38, -0.04], [0.012, 0.16, 0.012]],
          ]} />
          <mesh geometry={g.head} material={mats.leather} position={[0, 0.477, -0.02]} scale={[1.12, 0.98, 1]} castShadow />
        </group>

        {/* Open chromed side frames, with the padded arm over the angled supports. */}
        {[1, -1].map((s) => (
          <group key={s} position={[s * 0.328, 0, 0]}>
            <mesh geometry={g.arm} material={mats.leather} position={[0, 0.8, 0.025]} scale={[1.12, 1, 1]} castShadow receiveShadow />
            <Box size={[0.025, 0.022, 0.40]} mat={mats.brushed} position={[0, 0.764, 0.025]} />
            <Box size={[0.028, 0.25, 0.028]} mat={mats.chrome} position={[0, 0.647, 0.17]} rotation={[0.18, 0, 0]} />
            <Box size={[0.028, 0.25, 0.028]} mat={mats.chrome} position={[0, 0.647, -0.17]} rotation={[-0.16, 0, 0]} />
            <Box size={[0.028, 0.027, 0.43]} mat={mats.chrome} position={[0, 0.525, 0]} />
          </group>
        ))}

        {/* The calf pad sits inside a visible chrome perimeter, like the actual chair. */}
        <group position={[0, 0.36, 0.36]} rotation={[-0.35, 0, 0]}>
          <mesh geometry={g.leg} material={mats.chrome} position={[0, 0, -0.018]} scale={[1.03, 1, 0.65]} castShadow />
          <mesh geometry={g.leg} material={mats.leather} position={[0, 0, 0.018]} scale={[0.94, 0.89, 0.79]} castShadow receiveShadow />
        </group>
        {[1, -1].map((s) => <Box key={s} size={[0.025, 0.35, 0.028]} mat={mats.chrome} position={[s * 0.215, 0.282, 0.429]} rotation={[-0.75, 0, 0]} />)}
        {/* Polished edge frames a black, non-slip central platform rather than a bare silver slab. */}
        <Box size={[0.48, 0.025, 0.2]} mat={mats.chrome} position={[0, 0.15, 0.53]} />
        <Box size={[0.425, 0.013, 0.15]} mat={mats.blackMatte} position={[0, 0.169, 0.53]} />
      </group>
    </group>
  );
});
