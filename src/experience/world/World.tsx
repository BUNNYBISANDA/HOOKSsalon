import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { HERO_CHAIR, ramp } from '../config/sceneTimeline';
import { progress } from '../progress';
import { BarberChair } from './BarberChair';
import { CameraRig } from './CameraRig';
import { Dust } from './Dust';
import { EntranceDoor } from './EntranceDoor';
import { Exterior } from './Exterior';
import { Interior, STATIONS } from './Interior';
import { createKit, KitContext } from './kit';
import { Lighting } from './Lighting';
import { FeatureMirror, Reception } from './Reception';
import { Tools } from './Tools';
import { Workstation } from './Workstation';

/** The hero chair at station 1 turns from its mirror to face the arriving camera. */
function HeroChair() {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    const t = ramp(progress.value, HERO_CHAIR.start, HERO_CHAIR.end);
    if (ref.current) ref.current.rotation.y = THREE.MathUtils.lerp(HERO_CHAIR.from, HERO_CHAIR.to, t);
  });
  return <BarberChair ref={ref} position={[3.3, 0, STATIONS[0]]} rotationY={HERO_CHAIR.from} />;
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
      if (fps < 42 && dpr > 1) { state.setDpr(Math.max(1, dpr - 0.25)); r.lowered = true; }
      else if (fps > 58 && dpr < maxDpr && !r.lowered) state.setDpr(Math.min(maxDpr, dpr + 0.25));
      r.acc = 0; r.n = 0;
    }
  });
  return null;
}

/** Dev-only handle for inspecting the camera from the console. */
function DevProbe() {
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as Record<string, unknown>).__xp = { camera, progress };
  }, [camera]);
  return null;
}

function World({ mobile, maxDpr, onReady }: { mobile: boolean; maxDpr: number; onReady: () => void }) {
  const kit = useMemo(() => createKit({ mobile }), [mobile]);
  useEffect(() => () => kit.dispose(), [kit]);
  return (
    <KitContext.Provider value={kit}>
      <Performance maxDpr={maxDpr} onReady={onReady} />
      <DevProbe />
      <CameraRig />
      <Lighting mobile={mobile} />
      <Exterior />
      <EntranceDoor />
      <Interior />
      {STATIONS.map((z, i) => <Workstation key={z} z={z} n={i + 1} />)}
      <HeroChair />
      <BarberChair position={[3.3, 0, STATIONS[1]]} rotationY={Math.PI / 2} />
      <BarberChair position={[3.3, 0, STATIONS[2]]} rotationY={Math.PI / 2 - 0.18} />
      <BarberChair position={[3.3, 0, STATIONS[3]]} rotationY={Math.PI / 2 + 0.12} />
      <Tools />
      <Reception />
      <FeatureMirror />
      <Dust count={mobile ? 120 : 260} />
    </KitContext.Provider>
  );
}

export default function ExperienceCanvas({ active, mobile, onReady }: { active: boolean; mobile: boolean; onReady: () => void }) {
  const maxDpr = mobile ? 1.5 : 2;
  return (
    <Canvas
      shadows="soft"
      dpr={[1, maxDpr]}
      frameloop={active ? 'always' : 'never'}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ fov: 40, near: 0.03, far: 90, position: [0.6, 1.65, 12.5] }}
      aria-hidden="true"
    >
      <World mobile={mobile} maxDpr={maxDpr} onReady={onReady} />
    </Canvas>
  );
}
