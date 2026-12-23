import { createContext, useContext } from 'react';
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { SHOP } from '@/shared/config/shop';
import { fmtTime } from '@/shared/lib/time';
import { env, envUniforms } from '../environment/envStore';
import { WINDOW_BAYS, ENTRANCE_CACTUS, TROUGH_CENTER, TROUGH_WIDTH } from './storefrontLayout';
import streetUrl from '@/assets/materials/bang-khae-street.webp';
import logoUrl from '../../../../HOOK-MENCLUB.svg';
import sidewalkColorUrl from '@/assets/materials/sidewalk-concrete-color.webp';
import sidewalkNormalUrl from '@/assets/materials/sidewalk-concrete-normal.webp';
import asphaltColorUrl from '@/assets/materials/road-asphalt-color.webp';
import asphaltNormalUrl from '@/assets/materials/road-asphalt-normal.webp';

/**
 * Shared textures, materials and geometry for the whole world. Built once, shared by every mesh,
 * and disposed together when the experience unmounts.
 */

// ---------- deterministic noise (same look every load) ----------
function rng(seed: number) {
  return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
}
function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!] as const;
}
function speckle(g: CanvasRenderingContext2D, w: number, h: number, n: number, alpha: number, seed: number) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const v = r() > 0.5 ? 255 : 0;
    g.fillStyle = `rgba(${v},${v},${v},${alpha * r()})`;
    g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
}
const DISPLAY = '"Inter Variable", "Arial Black", Arial, sans-serif';


/** Wet-ground response: darker, glossier, with irregular puddles. Driven by the shared uWet uniform. */
function makeWettable(m: THREE.MeshStandardMaterial, leaves: THREE.Texture, surface: 'concrete' | 'asphalt') {
  m.userData.streetFill = new THREE.Color(0, 0, 0);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uLeaves = { value: leaves };
    sh.uniforms.uTime = envUniforms.uTime;
    sh.uniforms.uWind = envUniforms.uWind;
    sh.uniforms.uWet = envUniforms.uWet;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vWPos; uniform float uWet;
uniform sampler2D uLeaves; uniform float uTime, uWind;
float wh(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float wn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', surface === 'concrete' ? `
  // Unfold the curb into the apron. Blend three independent photo samples
  // on a triangular lattice, sharing vertex seeds across triangle boundaries.
  vec2 strip = vec2(vWPos.x, vWPos.y - vWPos.z);
  vec2 lattice = mat2(1., 0., -.57735, 1.1547) * strip * 2.35;
  vec2 base = floor(lattice), f = fract(lattice);
  float upperTri = step(1., f.x + f.y);
  vec2 b = mix(f, 1. - f, upperTri);
  vec3 w = vec3(1. - b.x - b.y, b.x, b.y);
  w = w*w*(3. - 2.*w);
  w /= dot(w, vec3(1.));
  vec2 a0 = base + upperTri;
  vec2 a1 = base + vec2(1. - upperTri, upperTri);
  vec2 a2 = base + vec2(upperTri, 1. - upperTri);
  vec2 off0 = vec2(wh(a0), wh(a0 + 23.));
  vec2 off1 = vec2(wh(a1), wh(a1 + 23.));
  vec2 off2 = vec2(wh(a2), wh(a2 + 23.));
  vec2 uvStone = strip * .5;
  vec2 dxStone = dFdx(uvStone), dyStone = dFdy(uvStone);
  // Derivatives exclude random offsets to avoid blurry lines along the lattice.
  #define STONE_SAMPLE(tex, uv, scale) (w.x * textureGrad(tex, uv + off0, dxStone * scale, dyStone * scale) + w.y * textureGrad(tex, uv + off1, dxStone * scale, dyStone * scale) + w.z * textureGrad(tex, uv + off2, dxStone * scale, dyStone * scale))
  float contrast = inversesqrt(dot(w,w));
  vec3 meanStone = vec3(.516,.437,.331);
  diffuseColor.rgb *= max(vec3(0.), meanStone + (STONE_SAMPLE(map, uvStone, 1.).rgb - meanStone) * contrast);
  ` : '#include <map_fragment>')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
{
  float pn = wn(vWPos.xz * 0.23) * 0.55 + wn(vWPos.xz * 0.71 + 5.0) * 0.3 + wn(vWPos.xz * 2.3) * 0.15;
  float damp = smoothstep(0.65 - uWet * 0.6, 0.78 - uWet * 0.5, pn) * smoothstep(0.0, 0.25, uWet);
  float pud = smoothstep(0.58, 0.7, pn) * smoothstep(0.35, 1.0, uWet);
  roughnessFactor = mix(roughnessFactor, 0.3, damp);
  roughnessFactor = mix(roughnessFactor, 0.035, pud);
  diffuseColor.rgb *= mix(1.0, 0.72, damp) * mix(1.0, 0.8, pud);
  ${surface === 'concrete' ? `
  // Skylight falls off under the canopy, strongest at the wall foot.
  diffuseColor.rgb *= mix(vec3(.43,.39,.36), vec3(1.), smoothstep(0., 2.14, vWPos.z));
  vec2 edge = abs(vWPos.xz - vec2(${TROUGH_CENTER.toFixed(4)}, .32)) - vec2(${(TROUGH_WIDTH/2).toFixed(4)}, .21);
  float contact = min(length(max(edge, vec2(0.))), length(vWPos.xz - vec2(${ENTRANCE_CACTUS.x}, ${ENTRANCE_CACTUS.z})) - .14);
  diffuseColor.rgb *= .21 + .79 * smoothstep(-.015, .16, contact);
  // Keep the curb face unchanged. Recover aggregate lost to grazing-angle mip filtering.
  float top = step(-.0001, vWPos.y);
  float grainScale = 4.17 * exp2(-1.15 * top);
  vec3 grain = STONE_SAMPLE(map, uvStone * 4.17 + .31, grainScale).rgb;
  diffuseColor.rgb *= clamp(1. + mix(1.2, 1.45, top) * (grain.g - .437) * contrast, .68, 1.32);
  // Use the same continuous world coordinates across the apron and curb cap.
  vec2 gritUV = mat2(.8, .6, -.6, .8) * strip * .88 + vec2(wn(strip), wn(strip + 11.)) * .24;
  float grit = texture2D(map, gritUV, -1.45).g - texture2D(map, gritUV, .6).g;
  diffuseColor.rgb *= mix(1., clamp(.98 + 1.3 * grit, .80, 1.18), top);
  // Occluded skylight at the wall seam and mat, with warm concrete bounce.
  vec2 matEdge = abs(vWPos.xz - vec2(-1.8,.38)) - vec2(.56,.28);
  float seam = min(vWPos.z, length(max(matEdge, vec2(0.))) * 3.);
  diffuseColor.rgb *= mix(vec3(.45,.39,.33), vec3(1.), smoothstep(.0,.19,seam));
  float jointDistance = abs(fract((vWPos.x + 0.35) / 2.4 + 0.5) - 0.5) * 2.4;
  float jointAA = max(fwidth(vWPos.x), 0.001);
  float joint = 1.0 - smoothstep(0.004, 0.004 + jointAA, jointDistance);
  diffuseColor.rgb *= mix(1.0, 0.58, joint);
  ` : ''}
}`);
    if (surface === 'concrete') {
      const normalMaps = THREE.ShaderChunk.normal_fragment_maps.replaceAll(
        'texture2D( normalMap, vNormalMapUv )', 'STONE_SAMPLE(normalMap, uvStone, 1.)');
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', normalMaps);
    }
    // Only the distant sun or moon passes through the tree crown. The shop's
    // downlights and the indirect sky contribution are below it.
    // Cool street bounce follows the sampled aggregate, including the folded curb.
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  reflectedLight.indirectDiffuse += diffuseColor.rgb * uStreetFill * (.82 + .18 * inverseTransformDirection(normal, viewMatrix).y);`)
      .replace('#include <common>', '#include <common>\nuniform vec3 uStreetFill;');
    sh.uniforms.uStreetFill = { value: m.userData.streetFill };
    const lighting = THREE.ShaderChunk.lights_fragment_begin.replace(
      'getDirectionalLightInfo( directionalLight, directLight );',
      'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= 1. - shade;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', `
#if NUM_DIR_LIGHTS > 0
  // Project street tree crowns across the sidewalk, curb and road. Leave indirect skylight intact.
  vec3 sun = inverseTransformDirection(directionalLights[0].direction, viewMatrix);
  vec2 crown = vWPos.xz + sun.xz * ((4.8 - vWPos.y) / max(sun.y, .24));
  // Separate branch motion and fine flutter. Higher crowns cast softer shadows.
  float t = uTime * 1.25;
  float phase = dot(crown, vec2(1.37, .91));
  float gust = (.035 + .09 * min(uWind, 1.)) * (.83 + .38 * sin(.84*t + phase));
  vec2 sway = gust * vec2(sin(t + phase) + .34*sin(2.4*t + crown.y),
                          .66*cos(1.37*t - phase));
  vec2 flutter = .022 * vec2(sin(3.2*t + crown.y*8.), cos(2.8*t + crown.x*7.));
  // Filter the canopy in metres instead of using the screen-space footprint
  // of each receiver, which changes abruptly at the two curb edges.
  float texelsPerMetre = float(textureSize(uLeaves, 0).x) / 12.;
  float penumbra = log2(texelsPerMetre * .056);
  float branch = textureLod(uLeaves, (crown + sway + flutter) / 12., penumbra).r;
  float upper = textureLod(uLeaves, (crown - .82*sway + flutter.yx) / 10. + vec2(.47,.24), penumbra + .9).r;
  float shade = 1. - (1. - .77*branch) * (1. - .54*upper);

  // Small gaps between leaves project soft solar discs. Each gap opens and
  // closes on its own cycle as the two layers pass across one another.
  vec2 field = (crown + sway*.6) * 3.1;
  vec2 cell = floor(field);
  float seed = wh(cell);
  float wave = t * (1.1 + 1.6*seed) + 6.283 * wh(cell + 7.);
  vec2 center = .5 + .21 * (vec2(seed, wh(cell + 19.)) - .5)
                + .045 * vec2(sin(wave), cos(wave*.81));
  float aperture = smoothstep(-.38,.85, sin(wave) + .35*cos(phase + t));
  float radius = .065 + .13 * aperture;
  // Stable per-gap orientation and stretch, with a gently flexing leaf edge.
  float angle = 6.283 * wh(cell + 31.) + .24 * sin(wave*.67);
  vec2 axis = vec2(cos(angle), sin(angle));
  vec2 delta = fract(field) - center;
  vec2 local = vec2(dot(delta, axis), dot(delta, vec2(-axis.y, axis.x)));
  // Most openings stay nearly round. Only scattered gaps have a clipped edge.
  float warp = mix(.045, .9, smoothstep(.78, .92, wh(cell + 83.)));
  float stretch = 1. + warp * (.08 + .34 * wh(cell + 53.));
  local *= vec2(1. / stretch, stretch);
  float edge = wn(local * 9. + cell * 3. + .32 * vec2(sin(wave), cos(wave*.7)));
  float warped = length(local) + radius * warp * .82 * (edge - .5);
  // A Gaussian penumbra rolls off from the center without a hard outer rim.
  // Average over the pixel footprint at grazing angles and fade the tail before
  // the neighboring cell takes over.
  float sigma = .048 + .45 * radius;
  vec2 footprint = min(fwidth(field), vec2(.32));
  float variance = sigma*sigma + dot(footprint, footprint) / 24.;
  float disc = exp(-.5 * warped * warped / variance) * (sigma*sigma / variance);
  vec2 boundary = abs(fract(field) - .5);
  disc *= 1. - smoothstep(.39, .5, max(boundary.x, boundary.y));
  // Small sunflecks lose contrast as their projected footprint shrinks.
  float fleckStrength = mix(.94, .24, smoothstep(10., 14.5, distance(cameraPosition, vWPos)));
  shade *= 1. - fleckStrength * aperture * disc;
  // Direct light already carries the exposure and incidence angle. Avoid
  // attenuating it twice at low elevations or filtering it by the red channel.
  shade *= smoothstep(.5, 1.6, vWPos.z);
#endif
${lighting}`);
  };
  m.customProgramCacheKey = () => 'wettable-canopy-' + surface;
  return m;
}

/** Foliage that sways in the wind, bending more toward the tips. Shares uTime / uWind with the environment. */
function makeSwaying(m: THREE.MeshStandardMaterial) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = envUniforms.uTime;
    sh.uniforms.uWind = envUniforms.uWind;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{
  float bend = max(position.y, 0.0); bend *= bend;
  #ifdef USE_INSTANCING
  float ph = instanceMatrix[3].x * 3.1 + instanceMatrix[3].z * 5.7;
  #else
  float ph = 0.0;
  #endif
  float amp = 0.035 + uWind * 0.17;
  transformed.x += sin(uTime * 1.7 + ph) * bend * amp;
  transformed.z += cos(uTime * 1.3 + ph * 1.3) * bend * amp * 0.6;
}`);
  };
  m.customProgramCacheKey = () => 'swaying';
  return m;
}

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;

export function createKit(opts: { mobile: boolean }) {
  const disposables: { dispose(): void }[] = [];
  const textDraws: { tex: THREE.CanvasTexture; c: HTMLCanvasElement; draw: Draw }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => { disposables.push(x); return x; };

  const tex = (c: HTMLCanvasElement, repeat?: [number, number], srgb = true) => {
    const t = keep(new THREE.CanvasTexture(c));
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = opts.mobile ? 8 : 16;
    return t;
  };
  /** Text textures are redrawn once web fonts finish loading. */
  const textTex = (w: number, h: number, draw: Draw) => {
    const [c, g] = canvas(w, h);
    draw(g, w, h);
    const t = tex(c);
    textDraws.push({ tex: t, c, draw });
    return t;
  };
  const S = opts.mobile ? 512 : 1024;

  // ---------- surface textures ----------
  // HRES01: square porcelain modules with printed lengthwise wood grain.
  // Each provisional 0.60-unit tile contains several different printed strips;
  // only the tile perimeter has physical grout relief.
  const floorMaps = (() => {
    const [c, g] = canvas(S, S);
    const [relief, h] = canvas(S, S);
    const random = rng(7);
    const tile = S / 4;
    h.fillStyle = '#999999'; h.fillRect(0, 0, S, S);
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const x = col * tile, y = row * tile;
        g.save(); g.beginPath(); g.rect(x, y, tile, tile); g.clip();
        for (let strip = 0; strip < 6; strip++) {
          const shade = 180 + Math.floor(random() * 14);
          g.fillStyle = `rgb(${shade},${shade - 9},${shade - 20})`;
          g.fillRect(x + strip * tile / 6, y, Math.ceil(tile / 6), tile);
        }
        for (let k = 0; k < 88; k++) {
          const baseX = x + random() * tile;
          const strength = 0.035 + random() * 0.10;
          g.strokeStyle = random() < 0.7 ? `rgba(97,76,55,${strength})` : `rgba(244,231,210,${strength})`;
          g.lineWidth = 0.55 + random() * 1.5;
          g.beginPath(); g.moveTo(baseX, y);
          const wave = (random() - 0.5) * tile * 0.035;
          g.bezierCurveTo(baseX + wave, y + tile * 0.28, baseX - wave * 0.7, y + tile * 0.73, baseX + wave * 0.25, y + tile);
          g.stroke();
        }
        g.restore();
        g.strokeStyle = 'rgba(92,82,67,0.52)'; g.lineWidth = Math.max(1, S / 650);
        g.strokeRect(x, y, tile, tile);
        h.strokeStyle = '#777777'; h.lineWidth = Math.max(1, S / 650);
        h.strokeRect(x, y, tile, tile);
      }
    }
    speckle(g, S, S, S * 5, 0.04, 3);
    const repeat: [number, number] = [6.8 / 2.4, 15 / 2.4];
    return { color: tex(c, repeat), height: tex(relief, repeat, false) };
  })();

  // CC0 photographed concrete, from Poly Haven Concrete Floor 02. The local
  // derivatives preserve the two-metre tile scale and use the same weather shader.
  // The initial neutral canvases allow the scene to render even if an image fails.
  const loadSurface = (url: string, size: number, fallback: string, srgb: boolean, repeat: [number, number]) => {
    const [c, g] = canvas(size, size);
    g.fillStyle = fallback;
    g.fillRect(0, 0, size, size);
    const texture = tex(c, repeat, srgb);
    const img = new Image();
    img.onload = () => {
      g.drawImage(img, 0, 0, size, size);
      texture.needsUpdate = true;
    };
    img.src = url;
    keep({ dispose: () => { img.onload = null; } });
    return texture;
  };
  // A repeatable 12 m canopy silhouette. Draw once, animate only the sampling.
  const leaves = (() => {
    const n = opts.mobile ? 1024 : 2048;
    const [c, g] = canvas(n, n);
    let rand = rng(817);
    g.fillStyle = 'black'; g.fillRect(0, 0, n, n);
    g.scale(n / 12, n / 12);
    g.fillStyle = g.strokeStyle = 'white';
    g.lineCap = 'round';
    function branch(x: number, y: number, a: number, length: number, depth: number) {
      const endX = x + length * Math.cos(a), endY = y + length * Math.sin(a);
      g.lineWidth = .007 + .0025 * depth * depth;
      g.beginPath(); g.moveTo(x, y); g.lineTo(endX, endY); g.stroke();
      if (depth) {
        for (const side of [-1, 1]) branch(endX, endY, a + side * (.24 + rand() * .66), length * (.6 + rand() * .24), depth - 1);
      } else {
        for (let j = 0; j < 8; j++) {
          const angle = a + (rand() - .5) * 4;
          const d = rand() * .39;
          g.beginPath();
          g.ellipse(endX + d * Math.cos(angle), endY + d * Math.sin(angle), .096 + rand() * .093, .035 + rand() * .034, angle, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
    for (let i = 0; i < 17; i++) {
      const x = rand()*12, y = rand()*12, angle = rand()*Math.PI*2;
      const seed = 1 + Math.floor(rand()*100000);
      for (const dx of [-12,0,12]) for (const dy of [-12,0,12]) {
        if (x+dx < -4 || x+dx > 16 || y+dy < -4 || y+dy > 16) continue;
        rand = rng(seed);
        branch(x+dx, y+dy, angle, .88, 5);
      }
    }
    return tex(c, [1,1], false);
  })();
  const pavementTex = loadSurface(sidewalkColorUrl, 512, '#beb09b', true, [24, 1.7]);
  const pavementNormal = loadSurface(sidewalkNormalUrl, 256, '#8080ff', false, [24, 1.7]);
  // Poly Haven Asphalt 03 covers 2.05 m square; the road is 60 x 23 m.
  const asphaltRepeat: [number, number] = [60 / 2.05, 23 / 2.05];
  const asphaltTex = loadSurface(asphaltColorUrl, 512, '#3a3a3a', true, asphaltRepeat);
  const asphaltNormal = loadSurface(asphaltNormalUrl, 256, '#8080ff', false, asphaltRepeat);

  // Separate sRGB painted-metal albedo and linear corrugation height. The rib relief
  // reacts to the actual sun and practical lighting rather than painted-in highlights.
  const ribMaps = (() => {
    const [color, g] = canvas(256, 128);
    const [height, h] = canvas(256, 128);
    g.fillStyle = '#b9ae99'; g.fillRect(0, 0, 256, 128);
    const random = rng(32);
    for (let i = 0; i < 8; i++) {
      const x = i * 32;
      const shade = 8 + Math.round(random() * 9);
      g.fillStyle = `rgba(80,69,48,${shade / 255})`;
      g.fillRect(x, 0, 32, 128);
      const profile = h.createLinearGradient(x, 0, x + 32, 0);
      profile.addColorStop(0, '#666666');
      profile.addColorStop(0.08, '#777777');
      profile.addColorStop(0.15, '#eeeeee');
      profile.addColorStop(0.26, '#eeeeee');
      profile.addColorStop(0.34, '#777777');
      profile.addColorStop(0.42, '#666666');
      profile.addColorStop(1, '#666666');
      h.fillStyle = profile; h.fillRect(x, 0, 32, 128);
    }
    speckle(g, 256, 128, 3900, 0.07, 22);
    return { color: tex(color, [1, 1]), height: tex(height, [1, 1], false) };
  })();

  // Barber stripes (pole + door panel)
  const stripes = (bg: string, fg: string, repeat: [number, number]) => {
    const [c, g] = canvas(256, 256);
    g.fillStyle = bg; g.fillRect(0, 0, 256, 256);
    g.fillStyle = fg;
    for (let i = -4; i < 8; i++) {
      g.beginPath();
      g.moveTo(i * 64, 0); g.lineTo(i * 64 + 32, 0); g.lineTo(i * 64 + 32 + 256, 256); g.lineTo(i * 64 + 256, 256);
      g.closePath(); g.fill();
    }
    return tex(c, repeat);
  };
  const poleTex = stripes('#f2f2f2', '#0c0c0c', [1, 2.5]);
  const doorPanelTex = stripes('#f0f0f0', '#101010', [-1.35, 1.9]);
  doorPanelTex.offset.x = 1;
  const capeTex = (() => {
    const [c, g] = canvas(128, 128);
    g.fillStyle = '#f0f0f0'; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#1a1a1a';
    for (let i = 0; i < 8; i++) g.fillRect(i * 16, 0, 6, 128);
    return tex(c, [2, 1]);
  })();

  // Soft contact-shadow blob (baked AO under furniture)
  const blobTex = (() => {
    const [c, g] = canvas(128, 128);
    const grd = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    grd.addColorStop(0, 'rgba(0,0,0,0.85)');
    grd.addColorStop(0.5, 'rgba(0,0,0,0.35)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    return tex(c);
  })();

  // ---------- text textures (signage, screens) ----------
  // Opaque charcoal stock above the clear glass strip. Fine paper tooth and
  // slight edge shading stay fixed to the sheet as the door swings.
  const hoursPaper = (() => {
    const [c, g] = canvas(512, 384);
    const tone = g.createRadialGradient(249, 210, 30, 249, 210, 330);
    tone.addColorStop(0, '#424449');
    tone.addColorStop(.72, '#3c3e42');
    tone.addColorStop(1, '#313337');
    g.fillStyle = tone;
    g.fillRect(0, 0, 512, 384);
    const pixels = g.getImageData(0, 0, 512, 384);
    const random = rng(379);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const fibre = (random() + random() - 1) * 8;
      for (let channel = 0; channel < 3; channel++) pixels.data[i + channel] += fibre;
    }
    g.putImageData(pixels, 0, 0);
    return tex(c);
  })();
  const hoursTex = textTex(512, 384, (g, w, h) => {
    g.drawImage(hoursPaper.image, 0, 0, w, h);
    // Preserve the lettering's original inset on the full opaque sheet.
    g.save();
    g.translate(9.48, 80.2);
    g.scale(1.04 / 1.08, .78 / .79);
    g.fillStyle = '#f2f2f2';
    g.font = `500 46px ${DISPLAY}`; g.letterSpacing = '0px';
    g.fillText('OPEN DAILY', 28, 166);
    g.font = `500 56px ${DISPLAY}`; g.letterSpacing = '0px';
    g.fillText(`${fmtTime(SHOP.openMin).replace(':', '.')}-${fmtTime(SHOP.closeMin).replace(':', '.')}`, 28, 226);
    g.restore();
  });
  // User's latest blade close-up: flat white artwork on the black projecting face.
  const bladeThaiLabel = '\u0e15\u0e31\u0e14 \u0e1c\u0e21\u0e0a\u0e32\u0e22';
  const bladeLogo = new Image();
  // Adapt the original cool additive sign halo to the exact SVG dimensions.
  // Remove the opaque core so the raised white letters and black returns stay visible.
  const signGlowTex = textTex(512, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    if (!bladeLogo.complete || !bladeLogo.naturalWidth) return;
    const width = 400;
    const height = width * bladeLogo.naturalHeight / bladeLogo.naturalWidth;
    const x = (w - width) / 2, y = (h - height) / 2;
    g.save();
    for (const blur of [20, 10, 4]) {
      g.shadowColor = '#9fd2ff';
      g.shadowBlur = blur;
      g.drawImage(bladeLogo, x, y, width, height);
    }
    g.shadowBlur = 0;
    g.globalCompositeOperation = 'destination-out';
    g.drawImage(bladeLogo, x, y, width, height);
    g.restore();
  });
  const bladeFaceTex = textTex(384, 416, (g, w, h) => {
    g.fillStyle = '#151515';
    g.fillRect(0, 0, w, h);
    if (bladeLogo.complete && bladeLogo.naturalWidth) {
      const logoWidth = w * 0.86;
      const logoHeight = logoWidth * bladeLogo.naturalHeight / bladeLogo.naturalWidth;
      g.save();
      g.filter = 'invert(1)';
      g.drawImage(bladeLogo, (w - logoWidth) / 2, h * 0.44 - logoHeight / 2, logoWidth, logoHeight);
      g.restore();
    }
    g.fillStyle = '#f2f2ee';
    g.font = '650 43px "Noto Sans Thai Variable", Tahoma, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(bladeThaiLabel, w / 2, h * 0.82, w * 0.84);
  });
  const numberTex = [1, 2, 3, 4].map((n) => textTex(128, 128, (g, w) => {
    g.clearRect(0, 0, w, 128);
    g.fillStyle = '#1a1a1a'; g.textAlign = 'center';
    g.font = `500 92px ${DISPLAY}`;
    g.fillText(String(n), w / 2, 100);
  }));

  const redrawText = () => {
    for (const d of textDraws) { const g = d.c.getContext("2d")!; d.draw(g, d.c.width, d.c.height); d.tex.needsUpdate = true; }
  };
  bladeLogo.onload = redrawText;
  bladeLogo.src = logoUrl;
  void document.fonts?.load('650 43px "Noto Sans Thai Variable"', bladeThaiLabel).then(redrawText, redrawText);
  if (document.fonts?.ready) {
    document.fonts.ready.then(() => {
      for (const d of textDraws) { const g = d.c.getContext("2d")!; d.draw(g, d.c.width, d.c.height); d.tex.needsUpdate = true; }
    });
  }

  // Fine leather grain, separate linear micro-relief (no baked highlights).
  const leatherHeight = (() => {
    const [c, g] = canvas(128, 128);
    g.fillStyle = '#808080'; g.fillRect(0, 0, 128, 128);
    speckle(g, 128, 128, 11000, 0.12, 581);
    return tex(c, [3, 3], false);
  })();

  // Unbranded neighboring glazing: diffuse view of a softly lit interior,
  // with darker lower glass and subtle vertical surface variation.
  const neighborGlassTex = (() => {
    const [c, g] = canvas(128, 192);
    const gradient = g.createLinearGradient(0, 0, 0, c.height);
    gradient.addColorStop(0, '#b1ada3');
    gradient.addColorStop(0.22, '#8e8c85');
    gradient.addColorStop(0.78, '#585e61');
    gradient.addColorStop(1, '#363e43');
    g.fillStyle = gradient;
    g.fillRect(0, 0, c.width, c.height);
    const random = rng(815);
    for (let i = 0; i < 24; i++) {
      g.fillStyle = `rgba(35,40,43,${random() * 0.075})`;
      g.fillRect(random() * c.width, 0, 1 + random() * 4, c.height);
    }
    speckle(g, c.width, c.height, 1500, 0.04, 891);
    return tex(c);
  })();

  // ---------- materials ----------
  const std = (p: THREE.MeshStandardMaterialParameters) => keep(new THREE.MeshStandardMaterial(p));
  const mats = {
    leather: keep(new THREE.MeshPhysicalMaterial({ color: '#151515', roughness: 0.44, metalness: 0, clearcoat: 0.18, clearcoatRoughness: 0.38, bumpMap: leatherHeight, bumpScale: 0.0008 })),
    chrome: std({ color: '#ffffff', metalness: 1, roughness: 0.17 }),
    brushed: std({ color: '#d4d4d4', metalness: 1, roughness: 0.34 }),
    blackMatte: std({ color: '#121212', roughness: 0.7 }),
    blackSatin: std({ color: '#171717', roughness: 0.43, metalness: 0.32 }),
    charcoal: std({ color: '#2c2c2c', roughness: 0.88 }),
    darkWall: std({ color: '#1e1e1e', roughness: 0.9 }),
    wall: std({ color: '#e9e6df', roughness: 0.93 }),
    ceiling: std({ color: '#e8e5df', roughness: 0.96 }),
    floor: std({ map: floorMaps.color, bumpMap: floorMaps.height, bumpScale: 0.0025, roughness: 0.55, metalness: 0 }),
    pavement: makeWettable(std({ map: pavementTex, normalMap: pavementNormal, color: '#cecbc8', normalScale: new THREE.Vector2(0.44, 0.44), roughness: 0.82 }), leaves, 'concrete'),
    asphalt: makeWettable(std({ map: asphaltTex, normalMap: asphaltNormal, normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.94 }), leaves, 'asphalt'),
    kerb: makeWettable(std({ map: pavementTex, normalMap: pavementNormal, color: '#bbb8b3', normalScale: new THREE.Vector2(0.4, 0.4), roughness: 0.86 }), leaves, 'concrete'),
    concrete: std({ color: '#9f9d99', roughness: 0.9 }),
    concreteDark: std({ color: '#6e6d6a', roughness: 0.92 }),
    ribEdge: std({ color: '#c4bba9', roughness: 0.62, metalness: 0.12 }),
    rib: std({ map: ribMaps.color, bumpMap: ribMaps.height, bumpScale: 0.023, roughness: 0.64, metalness: 0.12 }),
    upperGlass: std({ color: '#71818a', metalness: 0.20, roughness: 0.24, emissive: '#415466', emissiveIntensity: 0.04 }),
    neighborGlass: std({ map: neighborGlassTex, color: '#9babb0', metalness: 0.12, roughness: 0.31, emissive: '#d8c5a8', emissiveMap: neighborGlassTex, emissiveIntensity: 0.04 }),
    glass: std({ color: '#374140', roughness: 0.11, transparent: true, opacity: 0.33, depthWrite: false }),
    doorClearGlass: std({ color: '#253139', metalness: 0.22, roughness: 0.12, transparent: true, opacity: 0.55, depthWrite: false }),
    hoursPaper: std({ map: hoursPaper, metalness: 0, roughness: .98 }),
    mirror: std({ color: '#d9dadd', metalness: 1, roughness: 0.035 }),
    stone: std({ color: '#c3c0ba', roughness: 0.62 }),
    white: std({ color: '#f2f2f2', roughness: 0.45 }),
    plant: std({ color: '#44503f', roughness: 0.75 }),
    plantSway: makeSwaying(std({ color: '#44503f', roughness: 0.75 })),
    terracotta: std({ color: '#8d6f60', roughness: 0.92 }),
    soil: std({ color: '#2a2420', roughness: 1 }),
    bulb: std({ color: '#ffffff', emissive: new THREE.Color('#fff3df'), emissiveIntensity: 3, toneMapped: false }),
    bulbWarm: std({ color: '#ffd9a8', emissive: new THREE.Color('#ffcf8f'), emissiveIntensity: 2.2, toneMapped: false }),
    pole: std({ map: poleTex, roughness: 0.25, metalness: 0.05 }),
    doorPanel: std({ map: doorPanelTex, roughness: 0.5 }),
    cape: std({ map: capeTex, roughness: 0.8, side: THREE.DoubleSide }),
    bladeFace: std({ map: bladeFaceTex, roughness: 0.65, emissive: '#fff9e9', emissiveMap: bladeFaceTex, emissiveIntensity: 0.12 }),
    signGlow: keep(new THREE.MeshBasicMaterial({ map: signGlowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0 })),
    bladeHousing: std({ color: '#282c31', roughness: 0.68, metalness: 0.05 }),
    hours: std({ map: hoursTex, roughness: .98, emissive: '#ffffff', emissiveMap: hoursTex, emissiveIntensity: .24 }),
    numbers: numberTex.map((t) => std({ map: t, transparent: true, roughness: 0.8 })),
    shadow: keep(new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: 0.7, color: '#000000', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })),
  };

  // Soft bounce around the station sconces, occlusion at the mirror frames
  // and skirting. World space keeps the pattern continuous on batched walls.
  const sconceGlow = { value: 1 };
  mats.wall.onBeforeCompile = shader => {
    shader.uniforms.uSconceGlow = sconceGlow;
    shader.fragmentShader = 'uniform float uSconceGlow;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 room = cameraPosition - (vec4(vViewPosition, 0.) * viewMatrix).xyz;
      float edge = min(room.y, 3.4 - room.y);
      float occlusion = .72 + .28 * smoothstep(.0, .38, edge);
      if (room.x > 3.35 && room.z < -1.6 && room.z > -14.4) {
        float dz = abs(mod(room.z + 1.6, 3.2) - 1.6);
        vec2 lamp = vec2(dz - .84, (room.y - 1.78) * .76);
        float glow = exp(-11. * dot(lamp,lamp));
        vec2 frame = max(vec2(dz, abs(room.y - 1.62)) - vec2(.66, .77), 0.);
        occlusion *= .68 + .32 * smoothstep(0., .16, length(frame));
        outgoingLight += vec3(.54, .46, .36) * glow * uSconceGlow;
      }
      outgoingLight *= occlusion;
      #include <opaque_fragment>`);
  };

  // The high sign catches open sky. Use the same drifting cloud texture as
  // the dome, with an upward bias that keeps the power lines out of the sign.
  const signSky = { value: null as THREE.Texture | null };
  mats.upperGlass.onBeforeCompile = shader => {
    shader.uniforms.uSignSky = signSky;
    shader.uniforms.uDrift = { value: env.drift };
    shader.uniforms.uSkyLight = { value: env.state.skyHorizon };
    shader.uniforms.uZenith = { value: env.state.skyZenith };
    shader.uniforms.uCloud = { value: env.state.cloudLit };
    shader.fragmentShader = `
      uniform sampler2D uSignSky;
      uniform vec2 uDrift;
      uniform vec3 uSkyLight, uZenith, uCloud;
    ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 ray = transformDirectionByInverseViewMatrix(reflect(-normalize(vViewPosition), normal), viewMatrix);
      float altitude = clamp(ray.y + .09, .08, .98);
      vec2 skyUV = vec2(.127 + atan(ray.x, -ray.z) / (2. * PI) + .024 * uDrift.x, asin(altitude) / (.5 * PI));
      vec3 cloud = texture2D(uSignSky, skyUV, 1.).rgb;
      float veil = smoothstep(.28, .83, cloud.r / max(.001, cloud.b)) * smoothstep(.12, .38, cloud.b);
      vec3 sky = mix(uSkyLight, uZenith, smoothstep(.04, .58, altitude));
      outgoingLight = mix(sky * vec3(.19,.28,.39), uCloud * .46, veil) + outgoingLight * .06;
      #include <opaque_fragment>`);
  };

  // Full equirectangular image, including the ground visible in low panes.
  const street = keep(new THREE.TextureLoader().load(streetUrl));
  street.colorSpace = THREE.SRGBColorSpace;
  street.wrapS = THREE.RepeatWrapping;
  const streetReady = { value: 0 };
  const streetTint = { value: new THREE.Color() };
  for (const pane of [mats.neighborGlass, mats.glass, mats.doorClearGlass]) {

    pane.metalness = 0;
    pane.onBeforeRender = () => {
      // Keep the reflected street continuous across adjacent panes. Relight
      // the photograph instead of revealing mismatched backing materials.
      const day = THREE.MathUtils.smoothstep(env.sunDir.y, -.21, .19);
      const warmth = THREE.MathUtils.smoothstep(env.sunDir.y, -.1, .04)
        * (1 - THREE.MathUtils.smoothstep(env.sunDir.y, .08, .42));
      const storm = THREE.MathUtils.smoothstep(env.state.cloudDark, .45, .95);
      streetReady.value = street.image ? 1 : 0;
      streetTint.value.setRGB(.10 + .90*day + .15*warmth,
        .14 + .86*day, .22 + .78*day - .11*warmth).multiplyScalar(1 - .38*storm);
    };
    pane.onBeforeCompile = shader => {
      shader.uniforms.uWalk = { value: pavementTex };
      shader.uniforms.uRoad = { value: asphaltTex };
      shader.uniforms.uStreet = { value: street };
      shader.uniforms.uStreetTint = streetTint;
      shader.uniforms.uStreetReady = streetReady;
      shader.fragmentShader = `
        uniform sampler2D uStreet, uWalk, uRoad;
        uniform vec3 uStreetTint;
        uniform float uStreetReady;
      ` + shader.fragmentShader.replace(
        '#include <opaque_fragment>', `
        vec3 eye = normalize(vViewPosition);
        vec3 ray = transformDirectionByInverseViewMatrix(reflect(-eye, normal), viewMatrix);
        vec3 panePosition = cameraPosition - (vec4(vViewPosition, 0.) * viewMatrix).xyz;

        // Fit the two 5.05 m shop bays at panorama columns 2788..3104 and
        // 3172..3391. Their equal widths give a facade normal at column 2896.
        // The opposite curb is about 45 px below the 4096-wide image horizon.
        const vec3 capture = vec3(-6.93, 2.80, 10.15);
        const float outward = 2896.0 / 4096.0 - 0.5;
        // Intersect the reflected sightline with pavement, road or far facade.
        // An open door may point away from the street, so allow distant rays.
        float distanceAlong = ray.z > 0.0001 ? (42.0 - panePosition.z) / ray.z : 10000.0;
        vec3 sampleRay = normalize(panePosition + distanceAlong * ray - capture);
        vec2 uvStreet = vec2(outward - atan(sampleRay.x, sampleRay.z) / (2.0 * PI),
                              0.5 + asin(clamp(sampleRay.y, -1., 1.)) / PI);
        // Use continuous derivatives across the panorama seam.
        vec2 dx = dFdx(uvStreet), dy = dFdy(uvStreet);
        dx.x -= round(dx.x);
        dy.x -= round(dy.x);
        float blur = 1. + roughnessFactor * 2.5;
        vec3 streetLight = textureGrad(uStreet, uvStreet, dx * blur, dy * blur).rgb;

        // The panorama contains upright objects in front of the road. Keep
        // them upright and sample the actual scene surfaces for near hits.
        float down = max(-ray.y, .0001);
        vec2 walkHit = panePosition.xz + ray.xz * (panePosition.y / down);
        vec2 roadHit = panePosition.xz + ray.xz * ((panePosition.y + .16) / down);
        vec3 walk = texture2D(uWalk, vec2(walkHit.x + 24., 3.4 - walkHit.y) / 2.).rgb;
        vec3 road = texture2D(uRoad, vec2(roadHit.x + 30., 26.5 - roadHit.y) / 2.05).rgb;
        // Only reproject the unobstructed parking apron in front of the
        // roadside lettering. Use the asphalt beyond it and under the curb.
        vec3 apron = normalize(vec3(roadHit.x, -.16, roadHit.y) - capture);
        vec2 apronUV = vec2(outward - atan(apron.x, apron.z) / (2. * PI),
                            .5 + asin(clamp(apron.y, -1., 1.)) / PI);
        vec2 ax = dFdx(apronUV), ay = dFdy(apronUV);
        ax.x -= round(ax.x);
        ay.x -= round(ay.x);
        vec3 parking = textureGrad(uStreet, apronUV, ax, ay).rgb;
        float visible = 1. - smoothstep(12., 17., roadHit.y);
        road = mix(road * 2. + vec3(.025, .03, .035), parking, .65 * visible);
        float onWalk = 1. - smoothstep(3.36, 3.44, walkHit.y);
        float nearHit = 1. - smoothstep(26.5, 39., roadHit.y);
        if (ray.y < 0. && ray.z > 0.) {
          vec3 ground = mix(road, walk * vec3(.62, .56, .49), onWalk);
          streetLight = mix(streetLight, ground, nearHit);
        }
        streetLight *= uStreetTint;

        // Unpolarized Fresnel for air / float glass and both pane surfaces.
        float cosine = clamp(dot(eye, normal), 0., 1.);
        const float ior = 1.52;
        float transmitted = sqrt(1. - (1. - cosine*cosine) / (ior*ior));
        float rs = (cosine - ior*transmitted) / (cosine + ior*transmitted);
        float rp = (ior*cosine - transmitted) / (ior*cosine + transmitted);
        float surface = 0.5 * (rs*rs + rp*rp);
        float fresnel = 2. * surface / (1. + surface);
        // Exposure maps the LDR photograph into the scene's linear light.
        vec3 reflected = streetLight * vec3(2.58, 2.81, 2.94);
        vec3 backing = vec3(.009, .014, .017) * uStreetTint;
        outgoingLight = mix(outgoingLight, mix(backing, reflected, fresnel), uStreetReady);
        // Let the reflected street show through the tube gaps. Fade back to
        // clear glass above the information boards, without a backing plane.
        float displayBay = 1. - step(${WINDOW_BAYS[0].openWidth/2 + .01}, abs(panePosition.x - (${WINDOW_BAYS[0].center})));
        float film = displayBay * smoothstep(1.80, 1.96, panePosition.y);
        diffuseColor.a = mix(mix(diffuseColor.a, .87, film), 1., fresnel);
        #include <opaque_fragment>`);
    };
  }

  // The curb uses the same two-metre texture scale as the apron. Adjust
  // each face's UVs for its physical dimensions without duplicating maps.
  const kerb = keep(new THREE.BoxGeometry(48, 0.16, 0.185));
  const kerbUv = kerb.attributes.uv;
  const kerbNormal = kerb.attributes.normal;
  for (let i = 0; i < kerbUv.count; i++) {
    const endFace = Math.abs(kerbNormal.getX(i)) > 0.5;
    const horizontalFace = Math.abs(kerbNormal.getY(i)) > 0.5;
    kerbUv.setXY(i, kerbUv.getX(i) * (endFace ? 0.185 / 48 : 1),
      kerbUv.getY(i) * (horizontalFace ? 0.185 / 3.4 : 0.16 / 3.4));
  }
  const geo = {
    kerb,
    box: keep(new THREE.BoxGeometry(1, 1, 1)),
    plane: keep(new THREE.PlaneGeometry(1, 1)),
    cyl: keep(new THREE.CylinderGeometry(1, 1, 1, 32)),
    cylLow: keep(new THREE.CylinderGeometry(1, 1, 1, 12)),
    sphere: keep(new THREE.SphereGeometry(1, 24, 16)),
    chair: {
      seat: keep(cushion(0.58, 0.13, 0.56, 0.04, 0.08)),
      back: keep(cushion(0.56, 0.66, 0.13, 0.04, 0.12)),
      head: keep(cushion(0.3, 0.15, 0.1, 0.035, 0.06)),
      arm: keep(cushion(0.09, 0.06, 0.48, 0.022, 0.02)),
      leg: keep(cushion(0.5, 0.34, 0.08, 0.03, 0.05)),
    },
  };

  return {
    mats, geo, keep, poleTex, signSky, sconceGlow,
    dispose() { for (const d of disposables) d.dispose(); },
  };
}

export type Kit = ReturnType<typeof createKit>;
export const KitContext = createContext<Kit | null>(null);
export function useKit() {
  const k = useContext(KitContext);
  if (!k) throw new Error('useKit outside <KitContext>');
  return k;
}

// ---------- geometry helpers ----------
export function roundedRectShape(w: number, h: number, r: number) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** Soft, upholstered box: rounded corners plus bevelled edges. Depth runs along z, centred. */
export function cushion(w: number, h: number, d: number, r = 0.035, corner = 0.06) {
  const shape = roundedRectShape(w - 2 * r, h - 2 * r, Math.min(corner, (Math.min(w, h) - 2 * r) / 2 - 0.001));
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.001, d - 2 * r), bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 4, curveSegments: 8 });
  g.translate(0, 0, -(d - 2 * r) / 2);
  g.computeVertexNormals();
  // Average neighboring bevel normals while retaining abrupt construction edges.
  return toCreasedNormals(g, Math.PI / 3);
}
