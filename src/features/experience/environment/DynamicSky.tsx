import { useKit } from '../world/kit';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { env, type Quality } from './envStore';
import skyUrl from '@/assets/materials/sky-upper.webp';

import compactSkyUrl from '@/assets/materials/sky-compact.webp';

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  // Pin the dome to the far plane: it only shades pixels nothing else has covered (early-z skips the rest).
  gl_Position = vec4(p.xy, p.w * 0.99999, p.w);
}`;

/** One drifting photographic sky, relit continuously with the weather and time of day. */
const FRAG = /* glsl */ `
varying vec3 vDir;
uniform vec3 uSunDir;
uniform vec3 uZenith, uHorizon, uGround, uSunGlow, uCloudLit, uCloudShade;
uniform float uSunDisk, uHorizonGlow, uHaze, uCover, uDark, uTime;
uniform vec2 uDrift;
uniform sampler2D uSky;
uniform float uPhoto;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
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
  if (uPhoto > 0.0 && h > 0.0) {
    // Upper hemisphere of a 360 by 180 degree panorama, cropped at the horizon.
    vec2 uv = vec2(.127 + atan(dir.x, -dir.z) / 6.2831853,
                   asin(clamp(h, 0., 1.)) / 1.5707963);
    // Advect the panorama in longitude. Use continuous sky directions for
    // small, rolling changes along the cloud edges, including across the seam.
    float travel = uDrift.x;
    uv.x += travel * .024;
    vec2 flow = dir.xz * 9. + vec2(travel * 2.4, -travel * 1.7);
    vec2 eddy = vec2(vnoise(flow), vnoise(flow.yx + 13.)) - .5;
    uv += eddy * vec2(.0024, .006) * smoothstep(.02, .24, h) * (1. - smoothstep(.8, 1., h));
    vec3 photo = texture2D(uSky, uv).rgb;
    // Recover cloud coverage from the panorama's neutral highlights. Keep the
    // same silhouettes and motion when the light or weather changes.
    float neutral = photo.r / max(.001, photo.b);
    float veil = smoothstep(.55, 1., uCover);
    float daylight = smoothstep(.08, .35, uSunDir.y) * (1. - veil);
    float detail = smoothstep(.14, .92, photo.g);
    float mask = smoothstep(.29, .82, neutral) * smoothstep(.12, .38, photo.b);
    cloudA = mix(mask, 1., .72 * veil);
    vec3 cloud = mix(uCloudShade, uCloudLit, detail * (1. - .32 * uDark));
    cloud *= mix(.78, 1., smoothstep(-.28, -.04, uSunDir.y));
    // Scattered sky light softens the transition at thin cloud edges.
    cloud = mix(col, cloud, .5 + .5 * detail);
    vec3 relit = mix(col, cloud, cloudA);
    // Match the pale blue near the fascia and deeper blue overhead in the
    // daytime storefront reference. Preserve photographic cloud contours.
    float lowerSky = 1. - smoothstep(.10, .47, h);
    vec3 blue = mix(vec3(.195,.355,.61), vec3(.37,.59,.88), lowerSky);
    vec3 sunlit = mix(vec3(.61,.75,.91), vec3(1.,.99,1.), smoothstep(.32,.76,photo.g));
    vec3 clearDay = mix(blue, sunlit, smoothstep(.16,.64,photo.g))
                  + (photo.g - .21) * vec3(.23,.20,.13);
    col = mix(col, mix(relit, mix(photo * vec3(.64,.86,1.06) + vec3(.012,.035,.075), clearDay, smoothstep(.26,.55,uSunDir.y)), daylight), smoothstep(0., .09, h));
  }
  #endif
  // Stable world-direction stars. Fade in at dusk and let the drifting
  // cloud layers hide them; the sky remains one draw call.
  float night = 1.0 - smoothstep(-0.25, -0.07, uSunDir.y);
  if (night > 0.001 && h > 0.0) {
    vec2 starUV = vec2(atan(dir.x, dir.z), asin(clamp(h, -1.0, 1.0))) * 75.0;
    vec2 cell = floor(starUV);
    float seed = hash(cell + 91.3);
    vec2 center = vec2(hash(cell + 13.7), hash(cell + 47.2)) * 0.64 + 0.18;
    float dist = length(fract(starUV) - center);
    float size = mix(0.032, 0.095, hash(cell + 67.2));
    // Longitude jumps by 2? at the panorama seam. Measure the pixel
    // footprint on the continuous unit circle so a star cannot fill a column.
    vec2 bearing = normalize(dir.xz);
    float angularWidth = length(dFdx(bearing)) + length(dFdy(bearing));
    float aa = min(.25, max(75.0 * angularWidth, fwidth(starUV.y)) * .65);
    float star = (1.0 - smoothstep(size, size + aa, dist)) * step(0.964, seed);
    float brightness = mix(0.16, 0.72, hash(cell + 28.1));
    col += vec3(0.72, 0.82, 1.0) * star * brightness * night
      * smoothstep(0.025, 0.15, h) * pow(1.0 - cloudA, 3.0);
  }

  // Sun disk, hidden behind cloud and below the horizon
  float disk = smoothstep(0.99990, 0.99996, mu) * uSunDisk * aboveHorizon * (1.0 - cloudA * 0.92);
  col += vec3(1.0, 0.96, 0.88) * disk * 1.6;

  // Distance haze lifts the lowest sky toward the horizon colour
  col = mix(col, uHorizon, uHaze * exp(-max(h, 0.0) * 5.0) * 0.6);

  col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;   // dither: no banding in slow gradients
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

export function createSkyMaterial(showClouds: boolean) {
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    defines: { LAYERS: showClouds ? 1 : 0 },
    uniforms: {
      uSky: { value: null }, uPhoto: { value: 0 },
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
  const { signSky } = useKit();
  const material = useMemo(() => createSkyMaterial(true), []);
  useEffect(() => {
    const sky = new THREE.TextureLoader().load(quality === 'high' ? skyUrl : compactSkyUrl, () => { material.uniforms.uPhoto.value = 1; });
    sky.colorSpace = THREE.SRGBColorSpace;
    sky.wrapS = THREE.RepeatWrapping;
    material.uniforms.uSky.value = sky;
    signSky.value = sky;
    return () => { signSky.value = null; sky.dispose(); material.dispose(); };
  }, [material, quality, signSky]);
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
