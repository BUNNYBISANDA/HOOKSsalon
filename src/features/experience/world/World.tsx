import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { HERO_CHAIR, ramp } from '../config/sceneTimeline';
import { rendererState } from '../debug';
import { progress } from '../progress';
import { EnvironmentController } from '../environment/EnvironmentController';
import { BarberChair } from './BarberChair';
import { CameraRig } from './CameraRig';
import { Dust } from './Dust';
import { EntranceDoor } from './EntranceDoor';
import { Exterior } from './Exterior';
import { Interior, Pendants, RoomShell, STATIONS } from './Interior';
import { createKit, KitContext } from './kit';
import { Lighting } from './Lighting';
import { NoShadows, StaticFurniture, StaticBatch } from './parts';
import { Reception } from './Reception';
import { Workstation } from './Workstation';

/** The hero chair at station 1 turns from its mirror to face the arriving camera. */
function HeroChair() {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    const t = ramp(progress.value, HERO_CHAIR.start, HERO_CHAIR.end);
    if (ref.current) ref.current.rotation.y = THREE.MathUtils.lerp(HERO_CHAIR.from, HERO_CHAIR.to, t);
  });
  return <BarberChair ref={ref} position={[1.7, 0, STATIONS[0]]} rotationY={HERO_CHAIR.from} />;
}

/** Signals readiness after the first frames, and trims pixel ratio if the device struggles. */
function Performance({ maxDpr, onReady }: { maxDpr: number; onReady: () => void }) {
  const s = useRef({ frames: 0, acc: 0, n: 0, ready: false, lowered: false });
  useFrame((state, dt) => {
    const r = s.current;
    r.frames++;
    if (!r.ready && r.frames > 2) { r.ready = true; onReady(); }
    r.acc += dt; r.n++;
    if (r.acc > 1.5) {
      const fps = r.n / r.acc;
      const dpr = state.viewport.dpr;
      const floor = Math.min(maxDpr, 1);
      if (fps < 42 && dpr > floor) { state.setDpr(Math.max(floor, dpr - 0.25)); r.lowered = true; }
      else if (fps > 58 && dpr < maxDpr && !r.lowered) state.setDpr(Math.min(maxDpr, dpr + 0.25));
      r.acc = 0; r.n = 0;
    }
  });
  return null;
}

/** Keep moving shots responsive while limiting the visible, stationary scene to 30 FPS. */
function RenderBudget() {
  const last = useRef({ deadline: -Infinity, position: new THREE.Vector3(), rotation: new THREE.Quaternion(), fov: -1 });
  useFrame(({ gl, scene, camera }) => {
    const now = performance.now();
    const previous = last.current;
    const fov = (camera as THREE.PerspectiveCamera).fov;
    const moving = previous.position.distanceToSquared(camera.position) > 0.000001
      || previous.rotation.angleTo(camera.quaternion) > 0.0005
      || Math.abs(previous.fov - fov) > 0.01;
    const interval = 1000 / 30;
    if (!moving && now < previous.deadline) return;
    gl.render(scene, camera);
    // Preserve fractional refresh intervals. Drop debt after a stall or a hidden tab.
    previous.deadline = moving || now - previous.deadline >= interval
      ? now + interval : previous.deadline + interval;
    previous.position.copy(camera.position);
    previous.rotation.copy(camera.quaternion);
    previous.fov = fov;
  }, 1);
  return null;
}

/** Dev-only handle for inspecting the camera from the console. */
function DevProbe() {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    rendererState.info = gl.info;
    const w = window as unknown as Record<string, unknown>;
    w.__xp = { ...(w.__xp as object), camera, gl, scene, progress };
    return () => { rendererState.info = null; };
  }, [camera, gl, scene]);
  return null;
}

const quality = {
  low: { maxDpr: 0.75, shadow: 512, probe: 32, dust: 0 },
  medium: { maxDpr: 1, shadow: 1024, probe: 64, dust: 120 },
  high: { maxDpr: 1.25, shadow: 2048, probe: 128, dust: 260 },
};

function World({ mobile, tier, onReady }: { mobile: boolean; tier: keyof typeof quality; onReady: () => void }) {
  const { maxDpr, shadow, probe, dust } = quality[tier];
  const kit = useMemo(() => createKit({ mobile }), [mobile]);
  useEffect(() => () => kit.dispose(), [kit]);
  return (
    <KitContext.Provider value={kit}>
      <Performance maxDpr={maxDpr} onReady={onReady} />
      <DevProbe />
      <CameraRig />
      <EnvironmentController mobile={mobile} />
      <Lighting mobile={mobile} shadow={shadow} probe={probe} />
      <StaticBatch key={tier}><Exterior /></StaticBatch>
      <EntranceDoor />
      {/* Clear storefront glass exposes the stations even at the first camera hold. */}
      <Pendants />
      <StaticBatch><RoomShell /></StaticBatch>
      <Interior />
      <StaticFurniture key={`furniture-${tier}`}>
        {STATIONS.map((z, i) => (
          <group key={z} position={[-1.6, 0, 0]}>
            <Workstation z={z} n={i + 1} />
            {i > 0 && <BarberChair position={[3.3, 0, z]} rotationY={Math.PI / 2 + [0, 0, -0.18, 0.12][i]} />}
          </group>
        ))}
        <Reception />
      </StaticFurniture>
      <NoShadows><HeroChair /></NoShadows>
      {dust > 0 && <Dust count={dust} />}
      <RenderBudget />
    </KitContext.Provider>
  );
}

export default function ExperienceCanvas({ active, mobile, onReady }: { active: boolean; mobile: boolean; onReady: () => void }) {
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const tier = (memory ?? 8) <= 2 || navigator.hardwareConcurrency <= 4
    ? 'low' : mobile || (memory ?? 8) <= 4 ? 'medium' : 'high';
  return (
    <Canvas
      shadows="percentage"
      dpr={Math.min(1, quality[tier].maxDpr)}
      frameloop={active ? 'always' : 'never'}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ fov: 40, near: 0.05, far: 80, position: [0.9, 1.75, 12.8] }}
      aria-hidden="true"
    >
      <World mobile={mobile} tier={tier} onReady={onReady} />
    </Canvas>
  );
}
