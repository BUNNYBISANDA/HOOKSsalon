import type { V3 } from '../config/cameraPath';
import { Box, Cyl } from './parts';
import { useKit } from './kit';

/** One station on the right wall: numbered mirror, round wall lamps, counter with products, striped cape. */
export function Workstation({ z, n }: { z: number; n: number }) {
  const { mats, geo } = useKit();
  const at = (x: number, y: number, dz = 0): V3 => [x, y, z + dz];
  return (
    <group>
      <Box size={[0.05, 1.55, 1.15]} mat={mats.blackSatin} position={at(4.975, 1.62)} />
      <Box size={[0.012, 1.45, 1.05]} mat={mats.mirror} position={at(4.945, 1.62)} cast={false} />
      <mesh geometry={geo.plane} material={mats.numbers[n - 1]} position={at(4.985, 2.62)} rotation={[0, -Math.PI / 2, 0]} scale={[0.24, 0.24, 1]} />
      {[0.74, -0.74].map((dz) => (
        <mesh key={dz} position={at(4.965, 1.78, dz)} rotation={[0, Math.PI / 2, 0]} material={mats.bulb}>
          <torusGeometry args={[0.07, 0.012, 10, 28]} />
        </mesh>
      ))}
      {/* counter */}
      <Box size={[0.5, 0.04, 1.15]} mat={mats.blackSatin} position={at(4.74, 0.9)} />
      <Box size={[0.42, 0.86, 1.0]} mat={mats.blackMatte} position={at(4.79, 0.43)} />
      <Cyl r={0.03} h={0.17} mat={mats.white} position={at(4.72, 1.005, 0.36)} />
      <Cyl r={0.012} h={0.04} mat={mats.blackSatin} position={at(4.72, 1.11, 0.36)} />
      <Cyl r={0.042} h={0.075} mat={mats.blackSatin} position={at(4.75, 0.958, -0.28)} />
      <Box size={[0.2, 0.06, 0.16]} mat={mats.white} position={at(4.76, 0.95, -0.02)} />
      {/* cape hanging from the counter */}
      <Box size={[0.012, 0.72, 0.44]} mat={mats.cape} position={at(4.48, 0.52, 0.32)} />
    </group>
  );
}
