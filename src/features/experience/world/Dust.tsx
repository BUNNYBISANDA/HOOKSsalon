import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { progress } from '../progress';

/** Slow-drifting dust motes catching the interior light: subtle life in the air. */
export function Dust({ count = 260 }: { count?: number }) {
  const ref = useRef<THREE.Points>(null);
  const [geo, mat, base] = useMemo(() => {
    const pos = new Float32Array(count * 3);
    let s = 3;
    const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
    for (let i = 0; i < count; i++) {
      pos[i * 3] = -4 + r() * 8.5;
      pos[i * 3 + 1] = 0.3 + r() * 2.8;
      pos[i * 3 + 2] = -0.5 - r() * 14;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({ color: '#ffffff', size: 0.012, transparent: true, opacity: 0.5, depthWrite: false, sizeAttenuation: true });
    return [g, m, pos.slice()] as const;
  }, [count]);
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  useFrame((state) => {
    if (!progress.inView || progress.value < 0.285) return; // only drifts once you're inside
    const t = state.clock.elapsedTime * 0.12;
    const a = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < count; i++) {
      a.array[i * 3 + 1] = base[i * 3 + 1] + Math.sin(t + i * 1.7) * 0.08;
      a.array[i * 3] = base[i * 3] + Math.cos(t * 0.7 + i) * 0.05;
    }
    a.needsUpdate = true;
  });
  return <points ref={ref} geometry={geo} material={mat} />;
}
