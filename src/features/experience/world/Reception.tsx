import type { V3 } from '../config/cameraPath';
import { Box, ContactBlob, Cyl, Instances } from './parts';
import { useKit } from './kit';

const FLUTES: [V3, V3, number?][] = Array.from({ length: 30 }, (_, i) => [[0.37, 0.5, -1.15 + i * 0.079], [0.03, 0.94, 0.055]]);

/** Simple reception furniture in the distant interior; no decorative branded screens. */
export function Reception() {
  const { mats, geo } = useKit();
  return (
    <group position={[-1.78, 0, -12.1]} rotation={[0, -Math.PI / 2, 0]}>
      <ContactBlob position={[0, 0, 0]} size={[1.4, 3.0]} />
      <Box size={[0.7, 1.02, 2.4]} mat={mats.blackSatin} position={[0, 0.51, 0]} />
      <Instances geometry={geo.box} material={mats.blackMatte} items={FLUTES} />
      <Box size={[0.84, 0.05, 2.52]} mat={mats.stone} position={[0, 1.045, 0]} />
      <Cyl r={0.19} h={0.06} mat={mats.leather} position={[-0.8, 0.72, -0.2]} />
      <Cyl r={0.022} h={0.7} mat={mats.chrome} position={[-0.8, 0.35, -0.2]} />
      <Cyl r={0.2} h={0.015} mat={mats.chrome} position={[-0.8, 0.008, -0.2]} />
    </group>
  );
}
