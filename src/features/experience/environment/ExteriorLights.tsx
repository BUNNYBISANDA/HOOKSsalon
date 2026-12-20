import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useKit } from '../world/kit';
import { env } from './envStore';

/**
 * Artificial light that fades in as the day fades: signage glow, downlights under the canopy, warm light
 * spilling from the shop windows onto the pavement, and the street lamp. All driven by env.state.signGlow.
 */
export function ExteriorLights({ mobile }: { mobile: boolean }) {
  const { mats } = useKit();
  const group = useRef<THREE.Group>(null);
  const lampGlow = useRef<THREE.Mesh>(null);

  useFrame(() => {
    const g = env.state.signGlow;
    // Signage: white lettering stays crisp in daylight and glows a little more as the light drops.
    mats.sign.emissiveIntensity = 0.5 + 0.55 * g;
    mats.lightbox.emissiveIntensity = 0.55 + 0.6 * g;
    if (group.current) group.current.children.forEach((c) => {
      const l = c as THREE.PointLight;
      l.intensity = (l.userData.base as number) * g;
      l.visible = g > 0.02;
    });
    if (lampGlow.current) {
      const m = lampGlow.current.material as THREE.MeshBasicMaterial;
      m.color.setRGB(1, 0.86, 0.6).multiplyScalar(0.25 + 0.75 * g);
      m.opacity = g;
    }
  });

  const lights: { p: [number, number, number]; i: number; d: number; c: string }[] = [
    { p: [-2.6, 3.8, 1.2], i: 4.5, d: 6.5, c: '#ffd8a8' },   // canopy downlights
    { p: [2.2, 3.8, 1.2], i: 4.5, d: 6.5, c: '#ffd8a8' },
    { p: [5.9, 4.5, 7.7], i: 16, d: 13, c: '#ffd7a0' },      // street lamp over the kerb
    ...(mobile ? [] : [{ p: [1.5, 1.3, 1.6] as [number, number, number], i: 5, d: 6, c: '#ffcf96' }]), // window spill
  ];

  return (
    <>
      <group ref={group}>
        {lights.map((l, i) => <pointLight key={i} position={l.p} color={l.c} distance={l.d} decay={2} intensity={0} userData={{ base: l.i }} />)}
      </group>
      <mesh ref={lampGlow} position={[5.9, 4.64, 7.7]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.34, 0.12]} />
        <meshBasicMaterial transparent toneMapped={false} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </>
  );
}
