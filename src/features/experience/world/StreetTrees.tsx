import { useMemo, useRef } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CAMERA_KEYS } from '../config/cameraPath';
import { progress } from '../progress';
import { env, envUniforms } from '../environment/envStore';
import { openingLens } from './CameraRig';
import branchUrl from '@/assets/materials/street-branch.webp';
import crownUrl from '@/assets/materials/park-canopy-near.webp';

// Start the foliage textures in parallel with the lazy world chunk's setup.
const cutouts = [branchUrl, crownUrl];
useLoader.preload(THREE.TextureLoader, cutouts);

// Only the nearby branch has visible wind movement. The distant tree is rigid.
// The trunk side stays pinned. Different depths give each layer its own phase.
const sway: THREE.MeshBasicMaterial['onBeforeCompile'] = shader => {
  Object.assign(shader.uniforms, { uTime: envUniforms.uTime, uWind: envUniforms.uWind });
  shader.vertexShader = 'uniform float uTime, uWind;\n' + shader.vertexShader.replace(
    '#include <begin_vertex>',
    `#include <begin_vertex>
    float tip = (1. - uv.y + uv.x) * .5;
    float phase = uTime * 1.42 + modelMatrix[3].x * 3. + uv.y * 4.;
    float breeze = sin(phase) + .38 * sin(phase * 2.26 + uv.x * 8.);
    transformed.xy += (.005 + .012 * uWind) * tip * vec2(breeze, .55 * cos(phase + uv.x * 4.));`
  );
};

export function StreetTrees() {
  const { width, height } = useThree(s => s.size);
  const [branch, crown] = useLoader(THREE.TextureLoader, cutouts);
  branch.colorSpace = crown.colorSpace = THREE.SRGBColorSpace;
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    const trees = group.current!;
    trees.visible = progress.value < .32;
    if (!trees.visible) return;
    const sun = THREE.MathUtils.smoothstep(env.sunDir.y, -.16, .5);
    for (const layer of trees.children) {
      const material = (layer as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>).material;
      const light = sun * layer.userData.brightness;
      material.color.setRGB(.018 + light, .025 + light, .05 + light * .94);
    }
  });

  // Solve once against the opening shot, never the moving camera. Both trees
  // stay in the street as the visitor walks in, even on a portrait screen.
  const layout = useMemo(() => {
    const lens = openingLens(width, height);
    const key = CAMERA_KEYS[0];
    const origin = new THREE.Vector3(...(lens.portrait ? key.mobilePos! : key.pos));
    const target = new THREE.Vector3(...(lens.portrait ? key.mobileTarget! : key.target));
    const rotation = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(origin, target, new THREE.Vector3(0,1,0)));
    const aspect = width / height;
    const span = 2 * Math.tan(THREE.MathUtils.degToRad(lens.fov / 2));
    const place = (x: number, y: number, depth: number) =>
      new THREE.Vector3((x - .5 - lens.x) * span * aspect, (.5 - y - lens.y) * span, -1)
        .multiplyScalar(depth).applyQuaternion(rotation).add(origin);
    const card = (map: THREE.Texture<HTMLImageElement>, depth: number, x: number, y: number, size: number, brightness: number) => {
      const w = size * span * depth;
      const scale: [number, number, number] = [w, w * map.image.height / map.image.width, 1];
      // Keep the entire branch in front of the projecting awning, including
      // the far left edge of the card at the widest supported aspect ratio.
      const position = place(x, y, depth);
      if (map === branch) {
        const corner = new THREE.Vector3(-scale[0] / 2, -scale[1] / 2, 0).applyQuaternion(rotation);
        const factor = Math.min(1, (origin.z - 2.65) / (origin.z - position.z - corner.z));
        position.lerp(origin, 1 - factor);
        scale[0] *= factor;
        scale[1] *= factor;
      }
      return { map, position, rotation, scale, brightness, depth };
    };
    const nearSize = lens.portrait ? aspect * .48 : THREE.MathUtils.clamp(aspect * .34, .48, .71);
    const farSize = lens.portrait ? aspect * .44 : THREE.MathUtils.clamp(aspect * .34, .49, .57);
    return [
      card(branch, 5.8, lens.portrait ? .045 : Math.min(.087, .164 / aspect), lens.portrait ? .07 : .112, nearSize, .54),
      card(branch, 6.15, .035, lens.portrait ? .075 : .101, nearSize * 1.12, .31),
      card(crown, 21, .974, lens.portrait ? .169 : .204 + .054 * (1 - THREE.MathUtils.smoothstep(aspect, 1.14, 1.75)), farSize, .89),
    ];
  }, [width, height, branch, crown]);
  return (
    <group ref={group} name="Street foliage">
      {layout.map(({ map, position, rotation, scale, brightness, depth }) => (
        <mesh key={depth} position={position} quaternion={rotation} scale={scale} userData={{ brightness }}>
          <planeGeometry args={map === branch ? [1, 1, 10, 8] : [1, 1]} />
          <meshBasicMaterial map={map} transparent depthWrite={false} alphaTest={.02} toneMapped={false} {...(map === branch ? { onBeforeCompile: sway } : {})} />
        </mesh>
      ))}
    </group>
  );
}
