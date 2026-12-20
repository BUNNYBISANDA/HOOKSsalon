import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { env, type Quality } from './envStore';

const DROPS: Record<Quality, number> = { high: 1500, medium: 700, low: 300 };
const HEIGHT = 9;

const VERT = /* glsl */ `
attribute float aEnd;
attribute float aSeed;
uniform float uTime, uRain, uSlant;
varying float vA;
void main() {
  vec3 p = position;
  float speed = 9.0 + aSeed * 4.0;
  p.y = mod(p.y - uTime * speed, ${HEIGHT.toFixed(1)});
  p.x += (${HEIGHT.toFixed(1)} - p.y) * uSlant;
  float len = 0.28 + aSeed * 0.16;
  p += aEnd * vec3(-uSlant * len, len, 0.0);
  // Only a share of the drops fall, according to intensity; none under the canopy or inside the shop.
  bool hidden = aSeed > uRain || (abs(p.x) < 5.3 && p.z < 2.45 && p.y < 4.1);
  vA = hidden ? 0.0 : (1.0 - aEnd * 0.75);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uAlpha;
varying float vA;
void main() { if (vA <= 0.0) discard; gl_FragColor = vec4(uColor, vA * uAlpha); }`;

/** Gentle rain in front of the shopfront: GPU-animated streaks, density tracks the live rain intensity. */
export function WeatherEffects({ quality }: { quality: Quality }) {
  const n = DROPS[quality];
  const { geometry, material } = useMemo(() => {
    const pos = new Float32Array(n * 2 * 3), end = new Float32Array(n * 2), seed = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const x = (Math.random() - 0.5) * 34, y = Math.random() * HEIGHT, z = 0.5 + Math.random() * 17;
      const s = i / n; // seeds are evenly spread, so uRain thins the shower uniformly
      for (let k = 0; k < 2; k++) { pos.set([x, y, z], (i * 2 + k) * 3); end[i * 2 + k] = k; seed[i * 2 + k] = s; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const m = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, fog: false, toneMapped: false,
      uniforms: { uTime: { value: 0 }, uRain: { value: 0 }, uSlant: { value: 0.05 }, uColor: { value: new THREE.Color('#dfe6ec') }, uAlpha: { value: 0.3 } },
    });
    return { geometry: g, material: m };
  }, [n]);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);

  useFrame(() => {
    const u = material.uniforms, s = env.state;
    const rain = env.reducedMotion ? 0 : s.rain;
    u.uTime.value = env.time;
    u.uRain.value = rain;
    u.uSlant.value = 0.03 + s.wind * 0.16;
    // Streaks read as lighter than the air behind them, so tint from the fog colour.
    u.uColor.value.copy(s.fogColor).multiplyScalar(1.5).addScalar(0.06);
    u.uAlpha.value = 0.3 + 0.2 * rain;
    material.visible = rain > 0.01;
  });

  return <lineSegments geometry={geometry} material={material} frustumCulled={false} renderOrder={5} />;
}
