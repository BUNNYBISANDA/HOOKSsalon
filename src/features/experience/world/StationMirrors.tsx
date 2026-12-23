import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { progress } from '../progress';
import { chairFocus, MENU_VIEW, ramp } from '../config/sceneTimeline';
import { STATIONS } from './Interior';

// The regular lit scene needs a second set of PBR shader variants when drawn
// into a linear target. Share the room geometry, but use one unlit instanced
// material in the reflection. Only the swivel changes its transform.
function reflectedRoom(interior: THREE.Object3D) {
  const room = new THREE.Scene();
  const material = new THREE.MeshBasicMaterial();
  const swivel = interior.getObjectByName('MenuChair')!;
  const moving = new THREE.Group();
  room.add(moving);
  const matrix = new THREE.Matrix4();
  const inverse = swivel.matrixWorld.clone().invert();
  const batches: THREE.InstancedMesh[] = [];
  const stationary = new Map<THREE.BufferGeometry, [THREE.Matrix4, THREE.Color][]>();
  const rotating = new Map<THREE.BufferGeometry, [THREE.Matrix4, THREE.Color][]>();
  const movingParts = new Set<THREE.Object3D>();
  swivel.traverse(obj => movingParts.add(obj));
  interior.traverseVisible(mesh => {
    if (!(mesh instanceof THREE.Mesh)) return;
    const surface = mesh.material;
    if (!(surface instanceof THREE.MeshStandardMaterial) || surface.opacity < .5) return;
    const turns = movingParts.has(mesh);
    const groups = turns ? rotating : stationary;
    const instances = groups.get(mesh.geometry) ?? [];
    groups.set(mesh.geometry, instances);
    const paint = surface.color.clone().multiplyScalar(.48 * (1 - .75 * surface.metalness));
    for (let i = 0; i < (mesh instanceof THREE.InstancedMesh ? mesh.count : 1); i++) {
      if (mesh instanceof THREE.InstancedMesh) {
        mesh.getMatrixAt(i, matrix);
        matrix.premultiply(mesh.matrixWorld);
      } else matrix.copy(mesh.matrixWorld);
      if (turns) matrix.premultiply(inverse);
      instances.push([matrix.clone(), paint]);
    }
  });
  for (const groups of [stationary, rotating]) {
    for (const [geometry, entries] of groups) {
      const batch = new THREE.InstancedMesh(geometry, material, entries.length);
      entries.forEach(([transform, paint], i) => {
        batch.setMatrixAt(i, transform);
        batch.setColorAt(i, paint);
      });
      batches.push(batch);
      (groups === rotating ? moving : room).add(batch);
    }
  }
  moving.matrixAutoUpdate = false;
  moving.matrix = swivel.matrixWorld;
  return { room, dispose() {
    batches.forEach(batch => batch.dispose());
    material.dispose();
  } };
}

/** The four panes lie in one plane. Use a single reflected view for the row,
 * with the existing silver surfaces underneath while entering or on low tiers. */
export default function StationMirrors({ mobile }: { mobile: boolean }) {
  const mirror = useMemo(() => {
    const panes = STATIONS.map(z => new THREE.PlaneGeometry(1.25, 1.45).translate(z, 0, 0));
    const geometry = mergeGeometries(panes);
    panes.forEach(pane => pane.dispose());
    const surface = new Reflector(geometry, {
      textureWidth: mobile ? 256 : 768, textureHeight: mobile ? 480 : 448,
      color: 0xa9adae, multisample: 0,
    });
    surface.position.set(3.337, 1.62, 0);
    surface.rotation.y = -Math.PI / 2;
    const material = surface.material as THREE.ShaderMaterial;
    material.transparent = true;
    material.uniforms.strength = { value: 0 };
    material.fragmentShader = 'uniform float strength;\n' + material.fragmentShader.replace(
      '#include <colorspace_fragment>', '#include <colorspace_fragment>\ngl_FragColor.a = strength;');
    let proxy: ReturnType<typeof reflectedRoom> | undefined;
    const draw = surface.onBeforeRender.bind(surface);
    const previous = new THREE.Matrix4();
    const view = new THREE.Matrix4();
    let next = 0;
    surface.onBeforeRender = (...args) => {
      const camera = args[2];
      const now = performance.now();
      if (now < next && progress.value < MENU_VIEW) return;
      view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      if (view.equals(previous)) return;
      const root = args[1].getObjectByName('StationInterior');
      if (!root) return;
      proxy ??= reflectedRoom(root);
      args[1] = proxy.room;
      draw(...args);
      previous.copy(view);
      next = now + (mobile ? 100 : 50);
    };
    return { surface, release: () => { proxy?.dispose(); proxy = undefined; } };
  }, [mobile]);
  useFrame(() => {
    const strength = ramp(progress.value, .48, .58);
    mirror.surface.visible = strength > 0;
    const tint = .054 + .46 * (1 - chairFocus(progress.value));
    const shader = mirror.surface.material as THREE.ShaderMaterial;
    shader.uniforms.color.value.setRGB(tint, tint, tint);
    shader.uniforms.strength.value = strength;
  });
  useEffect(() => () => { mirror.release(); mirror.surface.geometry.dispose(); mirror.surface.dispose(); }, [mirror]);
  return <primitive object={mirror.surface} />;
}
