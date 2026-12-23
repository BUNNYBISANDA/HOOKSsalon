import type { V3 } from '../config/cameraPath';
import { Box, ContactBlob, Cyl, Instances } from './parts';
import { useKit } from './kit';

/** One station on the right wall: numbered mirror, capsule sconces, open cabinet and tools. */
export function Workstation({ z, n }: { z: number; n: number }) {
  const { mats, geo } = useKit();
  const at = (x: number, y: number, dz = 0): V3 => [x, y, z + dz];
  return (
    <group>
      <Box size={[0.05, 1.55, 1.35]} mat={mats.blackSatin} position={at(4.975, 1.62)} />
      <Box size={[0.012, 1.45, 1.25]} mat={mats.mirror} position={at(4.945, 1.62)} cast={false} />
      <mesh geometry={geo.plane} material={mats.numbers[n - 1]} position={at(4.985, 2.62)} rotation={[0, -Math.PI / 2, 0]} scale={[0.24, 0.24, 1]} />
      {[0.84, -0.84].map((dz) => (
        <group key={dz}>
          <mesh position={at(4.97, 1.78, dz)} scale={[0.36, 1, 1]} material={mats.blackSatin}>
            <capsuleGeometry args={[0.056, 0.11, 4, 12]} />
          </mesh>
          <mesh position={at(4.945, 1.78, dz)} scale={[0.23, 1, 1]} material={mats.bulb}>
            <capsuleGeometry args={[0.044, 0.1, 4, 12]} />
          </mesh>
        </group>
      ))}
      <ContactBlob position={at(4.67, 0)} size={[1.15, 2.15]} />
      {/* Open-front work cabinet with side supports and shallow tool drawer. */}
      <Box size={[0.5, 0.04, 1.35]} mat={mats.blackSatin} position={at(4.74, 0.9)} />
      <Instances geometry={geo.box} material={mats.blackMatte} items={[
        [at(4.79, 0.43, -0.54), [0.42, 0.86, 0.19]],
        [at(4.79, 0.43, 0.54), [0.42, 0.86, 0.19]],
        [at(4.79, 0.75), [0.42, 0.22, 0.9]],
      ]} />
      <Box size={[0.014, 0.022, 0.16]} mat={mats.brushed} position={at(4.573, 0.77)} />
      {/* Discreet unbranded equipment, arranged on the worktop rather than on the floor. */}
      <Box size={[0.24, 0.012, 0.32]} mat={mats.charcoal} position={at(4.68, 0.926, -0.23)} />
      <Box size={[0.13, 0.035, 0.044]} mat={mats.blackSatin} position={at(4.68, 0.949, -0.19)} rotation={[0, -0.25, 0]} />
      <Box size={[0.035, 0.027, 0.044]} mat={mats.brushed} position={at(4.602, 0.949, -0.21)} rotation={[0, -0.25, 0]} />
      <Box size={[0.15, 0.01, 0.025]} mat={mats.blackMatte} position={at(4.69, 0.939, -0.32)} rotation={[0, 0.16, 0]} />
      <Cyl r={0.03} h={0.17} mat={mats.white} position={at(4.72, 1.005, 0.36)} />
      <Cyl r={0.012} h={0.04} mat={mats.blackSatin} position={at(4.72, 1.11, 0.36)} />
      <Cyl r={0.042} h={0.075} mat={mats.blackSatin} position={at(4.84, 0.958, 0.14)} />
      <Instances geometry={geo.box} material={mats.white} items={[
        [at(4.78, 0.94, -0.02), [0.18, 0.04, 0.13]],
        [at(4.78, 0.978, -0.02), [0.172, 0.035, 0.12]],
      ]} />
      {/* cape hanging from the counter */}
      <Box size={[0.012, 0.72, 0.44]} mat={mats.cape} position={at(4.48, 0.52, 0.32)} />
    </group>
  );
}
