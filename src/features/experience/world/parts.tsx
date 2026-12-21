import { useLayoutEffect, useMemo, useRef } from 'react';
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
export function Instances({ geometry, material, items, cast = true, receive = true, renderOrder = 0 }: { geometry: THREE.BufferGeometry; material: THREE.Material; items: [V3, V3, number?][]; renderOrder?: number; cast?: boolean; receive?: boolean }) {
  // A kit refresh can replace geometry and material while placements stay
  // identical. Populate every new mesh before R3F attaches it to the scene.
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(geometry, material, items.length);
    const o = new THREE.Object3D();
    items.forEach(([p, s, ry], i) => {
      o.position.set(...p); o.scale.set(...s); o.rotation.set(0, ry ?? 0, 0); o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    return m;
  }, [geometry, material, items]);
  useLayoutEffect(() => () => mesh.dispose(), [mesh]);
  return <primitive object={mesh} renderOrder={renderOrder} castShadow={cast} receiveShadow={receive} />;
}

/**
 * Interior furniture does not need to participate in the exterior sun shadow pass.
 * Applied once after mount; no per-frame work.
 */
export function NoShadows({ children }: { children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    ref.current?.traverse((o) => { o.castShadow = false; });
  });
  return <group ref={ref}>{children}</group>;
}

/** Batch repeated opaque parts of static furniture, retaining exact transforms and materials. */
export function StaticFurniture({ children }: { children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    const group = ref.current;
    if (!group) return;
    group.updateWorldMatrix(true, true);
    const inverse = group.matrixWorld.clone().invert();
    const matrix = new THREE.Matrix4();
    const sets = new Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]>();
    group.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      object.castShadow = false;
      if (object instanceof THREE.InstancedMesh || Array.isArray(object.material) || object.material.transparent || !object.visible) return;
      const key = `${object.geometry.uuid}:${object.material.uuid}:${object.receiveShadow}:${object.renderOrder}`;
      const members = sets.get(key) ?? [];
      members.push(object);
      sets.set(key, members);
    });
    const batches: THREE.InstancedMesh[] = [];
    const hidden: THREE.Mesh[] = [];
    for (const members of sets.values()) {
      if (members.length < 2) continue;
      const first = members[0];
      const batch = new THREE.InstancedMesh(first.geometry, first.material, members.length);
      batch.receiveShadow = first.receiveShadow;
      batch.renderOrder = first.renderOrder;
      members.forEach((mesh, i) => {
        matrix.multiplyMatrices(inverse, mesh.matrixWorld);
        batch.setMatrixAt(i, matrix);
        mesh.visible = false;
        hidden.push(mesh);
      });
      batch.instanceMatrix.needsUpdate = true;
      batch.computeBoundingSphere();
      group.add(batch);
      batches.push(batch);
    }
    return () => {
      hidden.forEach(mesh => { mesh.visible = true; });
      batches.forEach(batch => { group.remove(batch); batch.dispose(); });
    };
  }, []);
  return <group ref={ref}>{children}</group>;
}

/** Group only static exterior pieces. Preserve caster flags, material identity and render order. */
export function StaticBatch({ children }: { children: ReactNode }) {
  const kit = useKit();
  const root = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    // Door pieces are static relative to their moving hinge, never relative to the facade.
    const group = root.current!;
    group.updateWorldMatrix(true, true);
    const inverse = group.matrixWorld.clone().invert();
    const sets = new Map<string, THREE.Mesh[]>();
    group.traverseVisible(mesh => {
      if (!(mesh instanceof THREE.Mesh) || mesh instanceof THREE.InstancedMesh || mesh.children.length
          || Array.isArray(mesh.material) || mesh.material.transparent) return;
      const key = [mesh.geometry.uuid, mesh.material.uuid, mesh.castShadow, mesh.receiveShadow, mesh.renderOrder].join('/');
      const set = sets.get(key) ?? [];
      set.push(mesh);
      sets.set(key, set);
    });
    const batches: THREE.InstancedMesh[] = [];
    const matrix = new THREE.Matrix4();
    for (const set of sets.values()) {
      if (set.length < 2) continue;
      const first = set[0];
      const batch = new THREE.InstancedMesh(first.geometry, first.material, set.length);
      batch.castShadow = first.castShadow;
      batch.receiveShadow = first.receiveShadow;
      batch.renderOrder = first.renderOrder;
      set.forEach((mesh, index) => {
        batch.setMatrixAt(index, matrix.multiplyMatrices(inverse, mesh.matrixWorld));
        mesh.visible = false;
      });
      group.add(batch);
      batches.push(batch);
    }
    return () => {
      batches.forEach(batch => { group.remove(batch); batch.dispose(); });
      sets.forEach(set => set.forEach(mesh => { mesh.visible = true; }));
    };
  }, [kit]);
  return <group ref={root}>{children}</group>;
}
