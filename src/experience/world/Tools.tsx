import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { TOOL_FOCUS_RADIUS, TOOLS, smoothstep } from '../config/sceneTimeline';
import type { ToolId } from '../config/sceneTimeline';
import { progress } from '../progress';
import type { V3 } from '../config/cameraPath';
import { Box, ContactBlob, Cyl, Instances } from './parts';
import { cushion, useKit } from './kit';
import type { Kit } from './kit';

const CLIPPER_TEETH: [V3, V3, number?][] = Array.from({ length: 13 }, (_, i) => [[-0.024 + i * 0.004, 0.086, 0.008], [0.0024, 0.012, 0.004]]);
const COMB_TEETH: [V3, V3, number?][] = Array.from({ length: 24 }, (_, i) => [[0.004, -0.094 + i * 0.0082, 0], [0.034, 0.0035, 0.005]]);

/** 0..1: how much this tool is the camera's focal point right now. */
const focusOf = (at: number) => smoothstep(1 - Math.abs(progress.value - at) / TOOL_FOCUS_RADIUS);

function extrude(kit: Kit, pts: [number, number][], depth: number, bevel = 0.0015) {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = kit.keep(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 }));
  g.translate(0, 0, -depth / 2);
  return g;
}

// Tools are modelled at real size in their local XY plane (face = +z, long axis = +y).
function Scissors({ at }: { at: number }) {
  const kit = useKit();
  const blade = useMemo(() => extrude(kit, [[-0.008, -0.02], [0.016, -0.02], [0.012, 0.15], [0, 0.172], [-0.008, 0.11]], 0.004), [kit]);
  const a = useRef<THREE.Group>(null);
  const b = useRef<THREE.Group>(null);
  const t = useRef(0);
  useFrame((_, dt) => {
    const f = focusOf(at);
    t.current += dt * (0.6 + f * 2.2);
    const snip = 0.05 + (0.06 + 0.2 * f) * (0.5 + 0.5 * Math.sin(t.current * 2.6));
    if (a.current) a.current.rotation.z = snip;
    if (b.current) b.current.rotation.z = -snip;
  });
  const half = (side: 1 | -1, ref: React.Ref<THREE.Group>) => (
    <group ref={ref}>
      <group scale={[side, 1, 1]}>
        <mesh geometry={blade} material={kit.mats.chrome} position={[0, 0, side * 0.0025]} castShadow />
        <Box size={[0.011, 0.06, 0.005]} mat={kit.mats.chrome} position={[0.014, -0.045, 0]} rotation={[0, 0, 0.45]} />
        <mesh position={[0.034, -0.085, 0]} material={kit.mats.chrome} castShadow><torusGeometry args={[0.026, 0.0055, 12, 32]} /></mesh>
      </group>
    </group>
  );
  return (
    <group>
      {half(1, a)}
      {half(-1, b)}
      <Cyl r={0.006} h={0.012} mat={kit.mats.blackSatin} rotation={[Math.PI / 2, 0, 0]} />
    </group>
  );
}

function Clippers({ at }: { at: number }) {
  const kit = useKit();
  const body = useMemo(() => kit.keep(cushion(0.052, 0.165, 0.038, 0.008, 0.02)), [kit]);
  const blade = useRef<THREE.Mesh>(null);
  const root = useRef<THREE.Group>(null);
  useFrame((state) => {
    const f = focusOf(at);
    const tt = state.clock.elapsedTime;
    if (blade.current) blade.current.position.x = Math.sin(tt * 90) * 0.0018 * f;
    if (root.current) root.current.position.x = Math.sin(tt * 70) * 0.00025 * f;
  });
  return (
    <group ref={root}>
      <mesh geometry={body} material={kit.mats.blackSatin} position={[0, -0.02, 0]} castShadow />
      <Box size={[0.054, 0.012, 0.04]} mat={kit.mats.chrome} position={[0, 0.045, 0]} />
      <Box size={[0.056, 0.022, 0.012]} mat={kit.mats.brushed} position={[0, 0.07, 0.006]} />
      <Instances geometry={kit.geo.box} material={kit.mats.brushed} items={CLIPPER_TEETH} cast={false} />
      <mesh ref={blade} position={[0, 0.074, 0.0145]} material={kit.mats.chrome} scale={[0.05, 0.016, 0.004]} geometry={kit.geo.box} />
      <Box size={[0.012, 0.024, 0.006]} mat={kit.mats.chrome} position={[0, 0.005, 0.021]} />
      <mesh position={[0, -0.07, 0.02]} material={kit.mats.bulb} scale={0.003} geometry={kit.geo.sphere} />
    </group>
  );
}

function Razor({ at }: { at: number }) {
  const kit = useKit();
  const handle = useMemo(() => kit.keep(cushion(0.019, 0.14, 0.009, 0.003, 0.008)), [kit]);
  const bladeGeo = useMemo(() => extrude(kit, [[-0.004, 0], [0.022, 0.004], [0.025, 0.105], [0.004, 0.115], [-0.006, 0.1]], 0.0025, 0.0008), [kit]);
  const blade = useRef<THREE.Group>(null);
  useFrame(() => {
    const f = focusOf(at);
    // folded inside the handle (π) → opened to a classic straight-razor angle
    const u = 0.15 + 0.85 * f;
    if (blade.current) blade.current.rotation.z = Math.PI - (Math.PI - 0.6) * u;
  });
  return (
    <group position={[0, 0.02, 0]}>
      <mesh geometry={handle} material={kit.mats.blackSatin} position={[0, -0.065, 0]} castShadow />
      <Cyl r={0.004} h={0.014} mat={kit.mats.chrome} rotation={[Math.PI / 2, 0, 0]} />
      <group ref={blade} position={[0, 0, 0.0065]}>
        <mesh geometry={bladeGeo} material={kit.mats.chrome} castShadow />
      </group>
    </group>
  );
}

function Comb({ at }: { at: number }) {
  const kit = useKit();
  const ref = useRef<THREE.Group>(null);
  const t = useRef(0);
  useFrame((_, dt) => {
    const f = focusOf(at);
    t.current += Math.min(dt, 0.1) * (0.4 + f * 0.6);
    // a slow turn either side of facing the camera, so the teeth always read
    if (ref.current) ref.current.rotation.y = Math.sin(t.current) * (0.25 + 0.45 * f);
  });
  return (
    <group ref={ref}>
      <Box size={[0.016, 0.2, 0.006]} mat={kit.mats.blackSatin} position={[-0.02, 0, 0]} />
      <Instances geometry={kit.geo.box} material={kit.mats.blackSatin} items={COMB_TEETH} />
    </group>
  );
}

const MODELS: Record<ToolId, (p: { at: number }) => React.ReactElement> = { scissors: Scissors, clippers: Clippers, razor: Razor, comb: Comb };

/** Display plinth in the aisle with the four service tools, each on a small pedestal. */
export function Tools() {
  const { mats } = useKit();
  const holders = useRef<(THREE.Group | null)[]>([]);
  useFrame((state) => {
    TOOLS.forEach((t, i) => {
      const g = holders.current[i];
      if (!g) return;
      const f = focusOf(t.at);
      g.position.y = 1.13 + f * 0.035 + Math.sin(state.clock.elapsedTime * 1.2 + i) * 0.004;
      g.scale.setScalar(1.5 + f * 0.15);
    });
  });
  return (
    <group>
      <ContactBlob position={[1.25, 0, -7.2]} size={[1.1, 2.7]} />
      <Box size={[0.5, 0.925, 2.1]} mat={mats.blackSatin} position={[1.25, 0.4625, -7.2]} />
      <Box size={[0.62, 0.05, 2.25]} mat={mats.stone} position={[1.25, 0.95, -7.2]} />
      {TOOLS.map((t, i) => {
        const Model = MODELS[t.id];
        return (
          <group key={t.id}>
            <Cyl r={0.07} h={0.03} mat={mats.blackSatin} position={[1.25, 0.99, t.z]} />
            <group ref={(el) => { holders.current[i] = el; }} position={[1.25, 1.13, t.z]} rotation={[0, -Math.PI / 2, 0]}>
              <group rotation={[-0.32, 0, 0]}>
                <Model at={t.at} />
              </group>
            </group>
          </group>
        );
      })}
    </group>
  );
}
