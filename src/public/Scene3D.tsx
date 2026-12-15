import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/** Black & white barber-pole texture (diagonal stripes), tiled and scrolled. */
function useStripeTexture() {
  return useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    g.fillStyle = '#f4f4f4';
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#0a0a0a';
    for (let i = -2; i < 6; i++) {
      g.beginPath();
      g.moveTo(i * 64, 0); g.lineTo(i * 64 + 32, 0); g.lineTo(i * 64 + 32 + 256, 256); g.lineTo(i * 64 + 256, 256);
      g.closePath(); g.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 3);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);
}

function Pole({ spin }: { spin: boolean }) {
  const tex = useStripeTexture();
  useFrame((_, dt) => { if (spin) tex.offset.y -= dt * 0.25; });
  return (
    <group position={[-3.1, 0, 0]}>
      <mesh>
        <cylinderGeometry args={[0.55, 0.55, 3.6, 48, 1]} />
        <meshStandardMaterial map={tex} roughness={0.35} metalness={0.1} />
      </mesh>
      {[1.9, -1.9].map((y) => (
        <mesh key={y} position={[0, y, 0]}>
          <cylinderGeometry args={[0.62, 0.62, 0.26, 48]} />
          <meshStandardMaterial color="#f4f4f4" roughness={0.2} metalness={0.85} />
        </mesh>
      ))}
      <mesh position={[0, 2.18, 0]}>
        <sphereGeometry args={[0.3, 32, 24]} />
        <meshStandardMaterial color="#f4f4f4" roughness={0.2} metalness={0.85} />
      </mesh>
    </group>
  );
}

/** One scissor half: tapered blade + ring handle, pivoting at the origin. */
function Half({ side, angle }: { side: 1 | -1; angle: number }) {
  const blade = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-0.08, -0.2); s.lineTo(0.16, -0.2); s.lineTo(0.12, 2.1); s.lineTo(0.0, 2.55); s.lineTo(-0.08, 1.8); s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 });
  }, []);
  return (
    <group rotation={[0, 0, side * angle]} scale={[side, 1, 1]}>
      <mesh geometry={blade} position={[0, 0, -0.035]}>
        <meshStandardMaterial color="#e9e9e9" metalness={0.85} roughness={0.22} />
      </mesh>
      <mesh position={[0.5, -1.05, 0]} rotation={[0, 0, 0.5]}>
        <torusGeometry args={[0.42, 0.075, 16, 40]} />
        <meshStandardMaterial color="#e9e9e9" metalness={0.85} roughness={0.22} />
      </mesh>
      <mesh position={[0.22, -0.55, 0]} rotation={[0, 0, 0.5]}>
        <boxGeometry args={[0.12, 0.8, 0.09]} />
        <meshStandardMaterial color="#e9e9e9" metalness={0.85} roughness={0.22} />
      </mesh>
    </group>
  );
}

function Scissors({ animate }: { animate: boolean }) {
  const a = useRef<THREE.Group>(null);
  const b = useRef<THREE.Group>(null);
  const t = useRef(0);
  const angle = useRef(0.18);
  useFrame((_, dt) => {
    if (!animate) return;
    t.current += dt;
    // quick snip, then a pause
    const k = Math.max(0, Math.sin(t.current * 2.4));
    angle.current = 0.06 + 0.26 * (1 - Math.pow(k, 0.5));
    if (a.current) a.current.rotation.z = angle.current;
    if (b.current) b.current.rotation.z = -angle.current;
  });
  return (
    <group position={[0, 0.2, 0]} rotation={[0, 0, -0.35]}>
      <group ref={a} rotation={[0, 0, 0.18]}><Half side={1} angle={0} /></group>
      <group ref={b} rotation={[0, 0, -0.18]}><Half side={-1} angle={0} /></group>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.1, 0.1, 0.3, 24]} />
        <meshStandardMaterial color="#111" metalness={0.6} roughness={0.3} />
      </mesh>
    </group>
  );
}

function Comb() {
  const teeth = Array.from({ length: 16 }, (_, i) => i);
  return (
    <group position={[3.0, -0.2, 0]} rotation={[0, 0, 0.35]}>
      <mesh position={[0, 0.7, 0]}>
        <boxGeometry args={[2.1, 0.4, 0.22]} />
        <meshStandardMaterial color="#d9d9d9" roughness={0.45} metalness={0.15} />
      </mesh>
      {teeth.map((i) => (
        <mesh key={i} position={[-0.98 + i * 0.13, -0.15, 0]}>
          <boxGeometry args={[0.065, 1.2, 0.16]} />
          <meshStandardMaterial color="#d9d9d9" roughness={0.45} metalness={0.15} />
        </mesh>
      ))}
    </group>
  );
}

function Rig({ children, animate }: { children: React.ReactNode; animate: boolean }) {
  const g = useRef<THREE.Group>(null);
  const drag = useRef({ down: false, x: 0, y: 0, ry: 0, rx: 0 });
  useEffect(() => {
    const up = () => { drag.current.down = false; };
    window.addEventListener('pointerup', up);
    return () => window.removeEventListener('pointerup', up);
  }, []);
  useFrame((state, dt) => {
    const grp = g.current;
    if (!grp) return;
    const d = drag.current;
    const scroll = animate ? (typeof window !== 'undefined' ? window.scrollY * 0.0012 : 0) : 0;
    const targetY = d.ry + state.pointer.x * 0.35 + scroll;
    const targetX = d.rx - state.pointer.y * 0.2;
    grp.rotation.y += (targetY - grp.rotation.y) * Math.min(1, dt * 4);
    grp.rotation.x += (targetX - grp.rotation.x) * Math.min(1, dt * 4);
    if (animate) grp.position.y = Math.sin(state.clock.elapsedTime * 0.9) * 0.12;
  });
  return (
    <group
      ref={g}
      onPointerDown={(e) => { drag.current.down = true; drag.current.x = e.clientX; drag.current.y = e.clientY; (e.target as Element)?.setPointerCapture?.(e.pointerId); }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d.down) return;
        d.ry += (e.clientX - d.x) * 0.008; d.rx += (e.clientY - d.y) * 0.005;
        d.rx = Math.max(-0.8, Math.min(0.8, d.rx));
        d.x = e.clientX; d.y = e.clientY;
      }}
    >
      {/* invisible hit plane so dragging works anywhere on the stage */}
      <mesh visible={false}><planeGeometry args={[14, 8]} /><meshBasicMaterial /></mesh>
      {children}
    </group>
  );
}

export default function Scene3D({ active, reduced }: { active: boolean; reduced: boolean }) {
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: [0, 0, 8.2], fov: 38 }}
      frameloop={active && !reduced ? 'always' : 'demand'}
      gl={{ antialias: true, alpha: true }}
      aria-hidden="true"
    >
      <ambientLight intensity={0.7} />
      <directionalLight position={[4, 6, 5]} intensity={2.6} />
      <directionalLight position={[-5, -2, 3]} intensity={1.1} color="#cfd8ff" />
      <pointLight position={[0, 0, 4]} intensity={18} distance={14} />
      <Rig animate={!reduced}>
        <Pole spin={!reduced} />
        <Scissors animate={!reduced} />
        <Comb />
      </Rig>
    </Canvas>
  );
}
