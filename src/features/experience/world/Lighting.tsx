import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { DOOR, LIGHT_BLEND, ramp } from '../config/sceneTimeline';
import { progress } from '../progress';
import { env } from '../environment/envStore';
import { useKit } from './kit';
import { PENDANTS } from './Interior';
import { DOWNLIGHTS } from './storefrontLayout';

// A separate world-space target keeps every cone vertical, including off-axis fixtures.
function Downlight({ x, y, z, power, exterior = false }: {
  x: number; y: number; z: number; power: number; exterior?: boolean;
}) {
  const target = useMemo(() => {
    const object = new THREE.Object3D();
    object.position.set(x, 0, z);
    object.updateMatrixWorld();
    return object;
  }, [x, z]);
  return <spotLight position={[x, y, z]} target={target} intensity={power} userData={{ base: power }}
    angle={exterior ? .59 : 1.39} penumbra={exterior ? .62 : .38} decay={2}
    distance={exterior ? 6 : 7} color={exterior ? '#ffddb1' : '#fff4e6'} />;
}


/**
 * Daylight outside (one shadow-casting sun), warm-white practicals inside. The blend follows the
 * camera through the door so exposure and fill shift smoothly from street to shop.
 */
export function Lighting({ mobile, shadow, probe }: { mobile: boolean; shadow: number; probe: number }) {
  const { gl, scene } = useThree();
  const { mats } = useKit();
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const inside = useRef<THREE.Group>(null);
  const shadowState = useRef({ direction: new THREE.Vector3(), door: -1 });

  // Image-based reflections for chrome / glass, generated locally (no HDR download).
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const roomTarget = pmrem.fromScene(room, 0.04, 0.1, 100, { size: probe });
    const roomEnv = roomTarget.texture;
    scene.environment = roomEnv;
    mats.mirror.envMap = roomEnv;
    mats.mirror.envMapIntensity = 0.75;
    mats.mirror.needsUpdate = true;
    scene.environmentIntensity = 0.42;
    const previousShadowUpdate = gl.shadowMap.autoUpdate;
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    scene.background = env.state.skyHorizon.clone(); // the sky dome covers it; this only backs any gap
    scene.fog = new THREE.Fog(env.state.fogColor.clone(), 28, 70);
    return () => {
      mats.mirror.envMap = null;
      mats.mirror.needsUpdate = true;
      gl.shadowMap.autoUpdate = previousShadowUpdate;
      roomTarget.dispose();
      pmrem.dispose();
      room.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
      scene.environment = null;
      scene.fog = null;
    };
  }, [gl, scene, mats, probe]);

  useFrame(() => {
    const k = ramp(progress.value, LIGHT_BLEND.start, LIGHT_BLEND.end); // 0 outside → 1 inside
    const e = env.state;
    // Outdoors follows the live environment; indoors settles to the same fixed shop lighting at any hour,
    // so walking through the door never produces a lighting jump.
    if (sun.current) {
      sun.current.intensity = e.sunIntensity * (1 - 0.33 * k);
      sun.current.color.copy(e.sunColor);
      sun.current.position.copy(env.lightDir).multiplyScalar(17.5);
    }
    const previous = shadowState.current;
    const door = ramp(progress.value, DOOR.start, DOOR.end);
    // The exterior sun and door are the only meaningful moving shadow casters.
    // Reuse the shadow map when the camera moves through a static scene.
    if (previous.direction.distanceToSquared(env.lightDir) > 0.000064 || Math.abs(previous.door - door) > 0.015 || (door === 1 && previous.door !== 1) || (door === 0 && previous.door !== 0)) {
      gl.shadowMap.needsUpdate = true;
      previous.direction.copy(env.lightDir);
      previous.door = door;
    }
    if (hemi.current) {
      hemi.current.intensity = THREE.MathUtils.lerp(e.hemiIntensity, 0.25, k);
      hemi.current.color.copy(e.hemiSky);
      hemi.current.groundColor.copy(e.hemiGround);
    }
    gl.toneMappingExposure = THREE.MathUtils.lerp(e.exposure, 1.05, k);
    scene.environmentIntensity = THREE.MathUtils.lerp(e.envIntensity, 0.22, k);
    const bg = scene.background as THREE.Color | null;
    if (bg && bg.isColor) bg.copy(e.skyHorizon);
    const fog = scene.fog as THREE.Fog | null;
    if (fog) { fog.color.copy(e.fogColor); fog.near = e.fogNear; fog.far = e.fogFar; }
    // Keep painted surfaces constant through the glass. Adapt only the room lights.
    const exposure = ramp(progress.value, 0.27, 0.45);
    // Approximate diffuse ceiling bounce without reintroducing specular
    // sources above the pendant shades or outside the shop.
    mats.ceiling.emissive.copy(mats.ceiling.color).multiplyScalar(.32 * e.interiorBoost);
    mats.wall.emissive.copy(mats.wall.color).multiplyScalar(.15 * e.interiorBoost);
    if (inside.current) {
      const s = (0.62 + 0.38 * exposure) * e.interiorBoost / 0.9;
      inside.current.children.forEach((l) => { const L = l as THREE.SpotLight; L.intensity = (L.userData.base as number) * s; });
    }

  });

  return (
    <>
      <hemisphereLight ref={hemi} args={['#ffffff', '#8e8c88', 1.15]} />
      <directionalLight
        ref={sun}
        position={[7, 12, 11]}
        intensity={2.7}
        castShadow
        shadow-mapSize={[shadow, shadow]}
        shadow-bias={-0.00014}
        shadow-radius={0.55}
        shadow-normalBias={0.009}
        shadow-camera-left={-19}
        shadow-camera-right={19}
        shadow-camera-top={17}
        shadow-camera-bottom={-10}
        shadow-camera-near={2}
        shadow-camera-far={45}
      />
      <group ref={inside}>
        {PENDANTS.map(({ x, z, warm }, i) => (!mobile || i % 2 === 0) &&
          <Downlight key={z} x={x} y={2.36} z={z} power={warm ? 8 : 12} />)}
      </group>
      {DOWNLIGHTS.map(({ x, y, z }) =>
        <Downlight key={x} x={x} y={y - .026} z={z} power={5.5} exterior />)}
    </>
  );
}
