import { useLayoutEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import * as THREE from 'three';
import type { V3 } from '../config/cameraPath';
import { useKit } from './kit';

type MeshBits = { position?: V3; rotation?: V3; cast?: boolean; receive?: boolean; children?: ReactNode };

/** Unit box scaled to size (shared geometry). */
export function Box({ size, mat, position, rotation, cast = true, receive = true }: MeshBits & { size: V3; mat: THREE.Material }) {
  const { geo } = useKit();
  return <mesh geometry={geo.box} material={mat} position={position} rotation={rotation} scale={size} castShadow={cast} receiveShadow={receive} />;
}

/** Unit cylinder scaled: radius r, height h. */
export function Cyl({ r, h, mat, position, rotation, low, cast = true, receive = false }: MeshBits & { r: number; h: number; mat: THREE.Material; low?: boolean }) {
  const { geo } = useKit();
  return <mesh geometry={low ? geo.cylLow : geo.cyl} material={mat} position={position} rotation={rotation} scale={[r, h, r]} castShadow={cast} receiveShadow={receive} />;
}

/** Baked-looking soft contact shadow on the floor. */
export function ContactBlob({ position, size }: { position: V3; size: [number, number] }) {
  const { geo, mats } = useKit();
  return <mesh geometry={geo.plane} material={mats.shadow} position={[position[0], position[1] + 0.002, position[2]]} rotation={[-Math.PI / 2, 0, 0]} scale={[size[0], size[1], 1]} renderOrder={1} />;
}

/** Instanced copies of one geometry; `items` are [position, scale, rotationY?]. */
export function Instances({ geometry, material, items, cast = true, receive = true }: { geometry: THREE.BufferGeometry; material: THREE.Material; items: [V3, V3, number?][]; cast?: boolean; receive?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new THREE.Object3D();
    items.forEach(([p, s, ry], i) => {
      o.position.set(...p); o.scale.set(...s); o.rotation.set(0, ry ?? 0, 0); o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [items]);
  return <instancedMesh ref={ref} args={[geometry, material, items.length]} castShadow={cast} receiveShadow={receive} />;
}

/**
 * Children never cast shadows. The only real-time shadow casters are the sun (which can't reach
 * inside the shop past the roof slab) and the small tool spotlight, so interior furniture in the
 * shadow passes is pure cost. Applied once after mount; no per-frame work.
 */
export function NoShadows({ children }: { children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    ref.current?.traverse((o) => { o.castShadow = false; });
  });
  return <group ref={ref}>{children}</group>;
}
