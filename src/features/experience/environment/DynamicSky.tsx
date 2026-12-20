import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { env, type Quality } from './envStore';

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  // Pin the dome to the far plane: it only shades pixels nothing else has covered (early-z skips the rest).
  gl_Position = vec4(p.xy, p.w * 0.99999, p.w);
}`;

/**
 * Procedural sky: a physically-motivated gradient with sun glow, plus two planar-projected cloud layers
 * (a high thin one and a low cumulus one). Clouds are lit by sampling the density a step toward the sun,
 * which gives bright sun-facing edges, grey undersides and silver linings without any ray marching.
 * Noise is procedural, so it never tiles or seams, and the dome is centred on the camera (infinitely far).
 */
const FRAG = /* glsl */ `
varying vec3 vDir;
uniform vec3 uSunDir;
uniform vec3 uZenith, uHorizon, uGround, uSunGlow, uCloudLit, uCloudShade;
uniform float uSunDisk, uHorizonGlow, uHaze, uCover, uDark, uTime;
uniform vec2 uDrift;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  mat2 r = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < OCT; i++) { s += a * vnoise(p); p = r * p + 7.1; a *= 0.5; }
  return s;
}

// Cloud density 0..1 at a projected sky position. 'cover' moves the threshold: 0 = clear, 1 = overcast.
float density(vec2 p, float cover, float sharp) {
  vec2 q = p + vnoise(p * 0.7 + 3.1) * 0.6;              // domain warp: breaks up regular blobs
  float billow = 1.0 - abs(2.0 * vnoise(q * 0.9) - 1.0);  // puffy ridges give cauliflower edges
  float banks = fbm(p * 0.3 + 11.0);                     // large-scale cloud banks and clear gaps
  float base = fbm(q) * 0.62 + billow * 0.22 + banks * 0.45;
  float th = mix(0.95, 0.40, cover);
  float soft = mix(sharp, 0.55, smoothstep(0.6, 1.0, cover)); // overcast: gradual thickness changes, not hard-edged puffs
  return smoothstep(th, th + soft, base);
}

void main() {
  vec3 dir = normalize(vDir);
  float h = dir.y;
  float mu = dot(dir, uSunDir);

  // Base atmosphere
  float t = pow(clamp(h, 0.0, 1.0), 0.42);
  vec3 col = mix(uHorizon, uZenith, t);
  col = mix(col, uGround, smoothstep(0.0, -0.18, h));

  // Warm scattering concentrated at the horizon toward the sun
  vec2 az = normalize(dir.xz + 1e-4), sz = normalize(uSunDir.xz + 1e-4);
  float toSun = pow(max(dot(az, sz), 0.0), 1.6);
  float horizonBand = exp(-abs(h) * 3.6);
  float sunLow = smoothstep(0.55, -0.05, uSunDir.y);          // strongest when the sun is low
  col += uSunGlow * horizonBand * toSun * uHorizonGlow * (0.35 + 0.65 * sunLow) * 0.7;
  col += uSunGlow * (pow(max(mu, 0.0), 6.0) * 0.18 + pow(max(mu, 0.0), 48.0) * 0.55) * (0.4 + 0.6 * smoothstep(-0.25, 0.1, uSunDir.y));

  float aboveHorizon = smoothstep(0.0, 0.06, h);
  float cloudA = 0.0;

#if LAYERS > 0
  if (h > 0.0) {
    float fade = smoothstep(0.015, 0.2, h);
    vec2 so = normalize(uSunDir.xz + 1e-4) * mix(0.16, 0.30, clamp(uSunDir.y, 0.0, 1.0));

    // High, thin layer (drifts a little slower, stretched along the wind)
    #if LAYERS > 1
    {
      vec2 p = dir.xz / (h + 0.10) * vec2(0.55, 1.05) + uDrift * 0.55 + 20.0;
      float d = density(p, uCover * 0.65, 0.3) * 0.5;
      float ds = density(p + so * 0.5, uCover * 0.65, 0.3) * 0.5;
      vec3 c = mix(uCloudLit, uCloudShade, clamp(ds * 1.2, 0.0, 1.0) * 0.55);
      c = mix(c, uHorizon, (1.0 - smoothstep(0.0, 0.4, h)) * 0.55);
      float a = d * fade;
      col = mix(col, c, a);
      cloudA = max(cloudA, a * 0.5);
    }
    #endif

    // Low cumulus layer
    {
      vec2 p = dir.xz / (h + 0.075) * 1.25 + uDrift;
      float d = density(p, uCover, 0.17);
      float ds = density(p + so * 0.45, uCover, 0.17);
      // Density falling toward the sun = a sun-facing edge (bright); rising = cloud body behind it (shaded).
      float shade = 0.38 + (ds - d) * 3.2 + d * 0.3 + uDark * d * 0.55;
      shade += (0.5 - vnoise(p * 1.1 + 9.0)) * 0.85 * uDark * d;     // layered greys inside storm cloud
      shade = clamp(shade, 0.0, 1.0);
      vec3 c = mix(uCloudLit, uCloudShade, shade);
      float rim = clamp((1.0 - d) * d * 4.0, 0.0, 1.0);                      // thin edges catch light
      c += uCloudLit * pow(max(mu, 0.0), 5.0) * rim * 0.9 * (1.0 - uDark);   // silver lining
      c = mix(c, uHorizon, (1.0 - smoothstep(0.0, 0.45, h)) * (0.3 + uHaze * 0.55)); // aerial perspective
      float a = d * fade;
      col = mix(col, c, a);
      cloudA = max(cloudA, a);
    }
  }
#endif

  // Sun disk, hidden behind cloud and below the horizon
  float disk = smoothstep(0.99990, 0.99996, mu) * uSunDisk * aboveHorizon * (1.0 - cloudA * 0.92);
  col += vec3(1.0, 0.96, 0.88) * disk * 1.6;

  // Distance haze lifts the lowest sky toward the horizon colour
  col = mix(col, uHorizon, uHaze * exp(-max(h, 0.0) * 5.0) * 0.6);

  col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;   // dither: no banding in slow gradients
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

export interface SkyOptions { octaves: number; layers: number }
export const SKY_BY_QUALITY: Record<Quality, SkyOptions> = {
  high: { octaves: 5, layers: 2 },
  medium: { octaves: 4, layers: 1 },
  low: { octaves: 3, layers: 1 },
};

export function createSkyMaterial(o: SkyOptions) {
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    defines: { OCT: o.octaves, LAYERS: o.layers },
    uniforms: {
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uGround: { value: new THREE.Color() },
      uSunGlow: { value: new THREE.Color() }, uCloudLit: { value: new THREE.Color() }, uCloudShade: { value: new THREE.Color() },
      uSunDisk: { value: 1 }, uHorizonGlow: { value: 0 }, uHaze: { value: 0 }, uCover: { value: 0.4 }, uDark: { value: 0 },
      uTime: { value: 0 }, uDrift: { value: new THREE.Vector2() },
    },
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
}

/** Copy the live environment into a sky material's uniforms. */
export function syncSky(m: THREE.ShaderMaterial) {
  const u = m.uniforms, s = env.state;
  u.uSunDir.value.copy(env.sunDir);
  u.uZenith.value.copy(s.skyZenith); u.uHorizon.value.copy(s.skyHorizon); u.uGround.value.copy(s.skyGround);
  u.uSunGlow.value.copy(s.sunGlow); u.uCloudLit.value.copy(s.cloudLit); u.uCloudShade.value.copy(s.cloudShade);
  u.uSunDisk.value = s.sunDisk; u.uHorizonGlow.value = s.horizonGlow; u.uHaze.value = s.haze;
  u.uCover.value = s.cloudCover; u.uDark.value = s.cloudDark;
  u.uTime.value = env.time; u.uDrift.value.copy(env.drift);
}

export function DynamicSky({ quality }: { quality: Quality }) {
  const mesh = useRef<THREE.Mesh>(null);
  const material = useMemo(() => createSkyMaterial(SKY_BY_QUALITY[quality]), [quality]);
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ camera }) => {
    if (!mesh.current) return;
    mesh.current.position.copy(camera.position);
    syncSky(material);
  });
  return (
    <mesh ref={mesh} material={material} frustumCulled={false} renderOrder={1000} scale={60}>
      <sphereGeometry args={[1, 32, 20]} />
    </mesh>
  );
}
