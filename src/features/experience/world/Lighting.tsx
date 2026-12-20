import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { LIGHT_BLEND, ramp } from '../config/sceneTimeline';
import { progress } from '../progress';
import { env } from '../environment/envStore';
import { STATIONS } from './Interior';

/**
 * Daylight outside (one shadow-casting sun), warm-white practicals inside. The blend follows the
 * camera through the door so exposure and fill shift smoothly from street to shop.
 */
export function Lighting({ mobile }: { mobile: boolean }) {
  const { gl, scene } = useThree();
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const inside = useRef<THREE.Group>(null);
  const spot = useRef<THREE.SpotLight>(null);
  const spotTarget = useMemo(() => { const o = new THREE.Object3D(); o.position.set(1.25, 0.95, -7.2); return o; }, []);

  // Image-based reflections for chrome / glass, generated locally (no HDR download).
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const roomEnv = pmrem.fromScene(room, 0.04).texture;
    scene.environment = roomEnv;
    scene.environmentIntensity = 0.42;
    scene.background = env.state.skyHorizon.clone(); // the sky dome covers it; this only backs any gap
    scene.fog = new THREE.Fog(env.state.fogColor.clone(), 28, 70);
    return () => { roomEnv.dispose(); pmrem.dispose(); room.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }); scene.environment = null; scene.fog = null; };
  }, [gl, scene]);

  useEffect(() => {
    if (spot.current) spot.current.target = spotTarget;
  }, [spotTarget]);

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
    if (inside.current) {
      const s = (0.6 + 0.4 * k) * e.interiorBoost / 0.9;
      inside.current.children.forEach((l) => { const L = l as THREE.PointLight; L.intensity = (L.userData.base as number) * s; });
    }
  });

  const interior: { p: [number, number, number]; i: number; d: number }[] = [
    ...STATIONS.map((z) => ({ p: [2.75, 2.3, z] as [number, number, number], i: 11, d: 6 })),
    { p: [-1.2, 2.6, -4.2] as [number, number, number], i: 7, d: 8 },
    { p: [-1.2, 2.6, -9.8] as [number, number, number], i: 7, d: 8 },
    { p: [-2.6, 2.3, -12.1] as [number, number, number], i: 8, d: 5 },
    { p: [1.5, 2.6, -13.2] as [number, number, number], i: 7, d: 5 },
  ].filter((_, i) => !mobile || i % 2 === 0);

  return (
    <>
      <hemisphereLight ref={hemi} args={['#ffffff', '#8e8c88', 1.15]} />
      <directionalLight
        ref={sun}
        position={[7, 12, 11]}
        intensity={2.7}
        castShadow
        shadow-mapSize={[mobile ? 1024 : 2048, mobile ? 1024 : 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
        shadow-camera-near={2}
        shadow-camera-far={45}
      />
      <group ref={inside}>
        {interior.map((l, i) => (
          <pointLight key={i} position={l.p} intensity={l.i} distance={l.d} decay={2} color="#fff4e6" userData={{ base: l.i }} />
        ))}
      </group>
      <primitive object={spotTarget} />
      <spotLight
        ref={spot}
        position={[1.25, 3.3, -7.2]}
        angle={0.5}
        penumbra={0.75}
        intensity={30}
        distance={6}
        decay={2}
        color="#ffffff"
        castShadow={!mobile}
        shadow-mapSize={[512, 512]}
        shadow-bias={-0.0006}
      />
    </>
  );
}
