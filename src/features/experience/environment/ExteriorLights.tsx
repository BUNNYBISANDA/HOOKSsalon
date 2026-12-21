import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { env } from './envStore';
import { WINDOW_BAYS } from '../world/storefrontLayout';

/** Neon spill only. Canopy lighting lives with the directional fixtures and follows the existing time-of-day system. */
export function ExteriorLights({ mobile }: { mobile: boolean }) {
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    const glow = env.state.signGlow;
    group.current?.children.forEach(child => {
      const light = child as THREE.PointLight;
      light.intensity = (light.userData.base as number) * glow;
      light.visible = glow > 0.02;
    });
  });
  const lights: { p: [number, number, number]; i: number; d: number; c: string }[] = [
    ...(mobile ? [] : [
      { p: [WINDOW_BAYS[0].center - 0.29, 2.12, -0.32] as [number, number, number], i: 0.16, d: 1.05, c: '#ff3c48' },
      { p: [WINDOW_BAYS[0].center + 0.29, 2.12, -0.32] as [number, number, number], i: 0.16, d: 1.05, c: '#36d8ff' },
    ]),
  ];
  return <group ref={group}>
    {lights.map((light, i) => <pointLight key={i} position={light.p} color={light.c} distance={light.d} decay={2} intensity={0} userData={{ base: light.i }} />)}
  </group>;
}
