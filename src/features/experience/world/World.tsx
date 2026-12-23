import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { MENU_CHAIR, MENU_VIEW, ramp } from '../config/sceneTimeline';
import { rendererState } from '../debug';
import { onProgress, progress } from '../progress';
import { EnvironmentController } from '../environment/EnvironmentController';
import { BarberChair } from './BarberChair';
import { ChairTitle } from './ChairTitle';
import { CameraRig } from './CameraRig';
import { Dust } from './Dust';
import { EntranceDoor } from './EntranceDoor';
import { StreetTrees } from './StreetTrees';
import { StreetSign } from './StreetSign';
import { Exterior } from './Exterior';
import { Interior, Pendants, RoomShell, STATIONS } from './Interior';
import { createKit, KitContext } from './kit';
import { Lighting } from './Lighting';
import { StaticFurniture, StaticBatch } from './parts';
import { Reception } from './Reception';
import { Workstation } from './Workstation';

const StationMirrors = lazy(() => import('./StationMirrors'));

function InteriorReflections({ mobile }: { mobile: boolean }) {
  const [needed, setNeeded] = useState(false);
  useEffect(() => {
    if (!needed) return onProgress(p => { if (p > .14) setNeeded(true); });
  }, [needed]);
  return needed ? <Suspense fallback={null}><StationMirrors mobile={mobile} /></Suspense> : null;
}

/** A quarter turn toward the entrance leaves the chair at a three-quarter angle. */
function MenuChair() {
  const swivel = useRef<THREE.Group>(null);
  useFrame(() => {
    const seat = swivel.current;
    if (!seat) return;
    seat.rotation.y = THREE.MathUtils.lerp(Math.PI / 2, 0, ramp(progress.value, MENU_CHAIR.start, MENU_CHAIR.end));
  });
  return (
    <group name="MenuChair" ref={swivel} position={[1.7, 0, STATIONS[1]]} rotation={[0, Math.PI / 2, 0]}>
      <StaticFurniture><BarberChair position={[0, 0, 0]} /></StaticFurniture>
    </group>
  );
}

/** Keep moving shots responsive while limiting the visible, stationary exterior to 30 FPS and the settled interior to 12 FPS. */
function RenderBudget({ onReady }: { onReady: () => void }) {
  const last = useRef({
    deadline: -Infinity, width: 0, height: 0, frames: 0,
    position: new THREE.Vector3(), rotation: new THREE.Quaternion(), fov: -1,
  });
  const loop = useThree(s => s.frameloop);
  useEffect(() => { last.current.deadline = -Infinity; }, [loop]);
  useFrame(({ gl, scene, camera }) => {
    const now = performance.now();
    const previous = last.current;
    const fov = (camera as THREE.PerspectiveCamera).fov;
    const moving = previous.position.distanceToSquared(camera.position) > 0.000001
      || previous.rotation.angleTo(camera.quaternion) > 0.0005
      || Math.abs(previous.fov - fov) > 0.01;
    const interval = 1000 / (progress.value >= MENU_VIEW ? 12 : 30);
    // Resizing clears the WebGL drawing buffer. Never spend an idle interval
    // displaying a cleared buffer, even if the camera is at exactly the same pose.
    const { width, height } = gl.domElement;
    const resized = width !== previous.width || height !== previous.height;
    if (!moving && !resized && now < previous.deadline) return;
    gl.render(scene, camera);
    previous.width = width;
    previous.height = height;
    if (++previous.frames === 3) onReady();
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
  low: { dpr: 0.75, shadow: 512, probe: 32, dust: 0 },
  medium: { dpr: 1, shadow: 1024, probe: 64, dust: 120 },
  high: { dpr: 1.25, shadow: 2048, probe: 128, dust: 260 },
};

function World({ mobile, tier, onReady }: { mobile: boolean; tier: keyof typeof quality; onReady: () => void }) {
  const { shadow, probe, dust } = quality[tier];
  const kit = useMemo(() => createKit({ mobile }), [mobile]);
  useEffect(() => () => kit.dispose(), [kit]);
  return (
    <KitContext.Provider value={kit}>
      <DevProbe />
      <CameraRig />
      <EnvironmentController mobile={mobile} />
      <Lighting mobile={mobile} shadow={shadow} probe={probe} />
      <StaticBatch key={`shopfronts-${tier}`}><Exterior /></StaticBatch>
      <Suspense fallback={null}><StreetTrees /></Suspense>
      <StreetSign />
      <EntranceDoor />
      {/* Clear storefront glass exposes the stations even at the first camera hold. */}
      <group name="StationInterior">
        <Pendants />
        <StaticBatch><RoomShell /></StaticBatch>
        <Interior />
        <StaticFurniture key={`furniture-${tier}`}>
          {STATIONS.map((z, i) => (
            <group key={z} position={[-1.6, 0, 0]}>
              <Workstation z={z} n={i + 1} />
              {i !== 1 && <BarberChair position={[3.3, 0, z]} rotationY={Math.PI / 2 + [0, 0, -0.18, 0.12][i]} />}
            </group>
          ))}
          <Reception />
        </StaticFurniture>
        <MenuChair />
      </group>
      <ChairTitle />
      {tier !== 'low' && <InteriorReflections mobile={mobile} />}
      {dust > 0 && <Dust count={dust} />}
      <RenderBudget onReady={onReady} />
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
      // One owner for pixel ratio. Reconfiguring the canvas on scroll used
      // to undo the renderer's adaptive DPR and clear the settled chair frame.
      dpr={quality[tier].dpr}
      resize={{ scroll: false }}
      frameloop={active ? 'always' : 'never'}
      gl={{ alpha: false, antialias: true, powerPreference: 'high-performance' }}
      camera={{ fov: 40, near: 0.05, far: 80, position: [0.9, 1.75, 12.8] }}
      aria-hidden="true"
    >
      <World mobile={mobile} tier={tier} onReady={onReady} />
    </Canvas>
  );
}
