import { createContext, useContext } from 'react';
import * as THREE from 'three';
import { SHOP } from '@/shared/config/shop';
import { fmtTime } from '@/shared/lib/time';
import { envUniforms } from '../environment/envStore';
import logoUrl from '../../../../HOOK-MENCLUB.svg';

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
function makeWettable(m: THREE.MeshStandardMaterial) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWet = envUniforms.uWet;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vWPos; uniform float uWet;
float wh(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float wn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
{
  float pn = wn(vWPos.xz * 0.23) * 0.55 + wn(vWPos.xz * 0.71 + 5.0) * 0.3 + wn(vWPos.xz * 2.3) * 0.15;
  float damp = smoothstep(0.65 - uWet * 0.6, 0.78 - uWet * 0.5, pn) * smoothstep(0.0, 0.25, uWet);
  float pud = smoothstep(0.58, 0.7, pn) * smoothstep(0.35, 1.0, uWet);
  roughnessFactor = mix(roughnessFactor, 0.3, damp);
  roughnessFactor = mix(roughnessFactor, 0.035, pud);
  diffuseColor.rgb *= mix(1.0, 0.72, damp) * mix(1.0, 0.8, pud);
}`);
  };
  m.customProgramCacheKey = () => 'wettable';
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
    t.anisotropy = opts.mobile ? 2 : 8;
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
  // Supplied brand logo (black SVG): tinted and drawn onto the signage textures once it has loaded.
  const logo = new Image();
  logo.src = logoUrl;
  const LOGO_RATIO = 1829 / 668;
  const drawLogo = (g: CanvasRenderingContext2D, cx: number, cy: number, w: number, color: string) => {
    if (!logo.complete || !logo.naturalWidth) return;
    const h = w / LOGO_RATIO;
    const [c, t] = canvas(Math.ceil(w), Math.ceil(h));
    t.drawImage(logo, 0, 0, c.width, c.height);
    t.globalCompositeOperation = 'source-in';
    t.fillStyle = color; t.fillRect(0, 0, c.width, c.height);
    g.drawImage(c, cx - w / 2, cy - h / 2);
  };
  const S = opts.mobile ? 512 : 1024;

  // ---------- surface textures ----------
  // Floor: large light-grey porcelain planks (1.2 x 0.6 m), 2.4 m per tile of texture
  const floorTex = (() => {
    const [c, g] = canvas(S, S);
    const r = rng(7);
    const pw = S / 2, ph = S / 4;
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 3; col++) {
        const x = col * pw - (row % 2 ? pw / 2 : 0);
        const l = 168 + Math.floor(r() * 16);
        g.fillStyle = `rgb(${l},${l - 2},${l - 6})`;
        g.fillRect(x, row * ph, pw, ph);
        // faint wood-like streaks
        for (let k = 0; k < 14; k++) {
          g.fillStyle = `rgba(120,115,108,${0.03 + r() * 0.05})`;
          g.fillRect(x, row * ph + r() * ph, pw, 1 + r() * 2);
        }
      }
    }
    speckle(g, S, S, S * 6, 0.06, 3);
    g.strokeStyle = 'rgba(90,88,84,0.55)';
    g.lineWidth = Math.max(1, S / 512);
    for (let row = 0; row <= 4; row++) { g.beginPath(); g.moveTo(0, row * ph); g.lineTo(S, row * ph); g.stroke(); }
    for (let row = 0; row < 4; row++) for (let col = 0; col <= 3; col++) {
      const x = col * pw - (row % 2 ? pw / 2 : 0);
      g.beginPath(); g.moveTo(x, row * ph); g.lineTo(x, (row + 1) * ph); g.stroke();
    }
    return tex(c, [10 / 2.4, 15 / 2.4]);
  })();

  // Pavement: 0.5 m concrete slabs
  const pavementTex = (() => {
    const [c, g] = canvas(S, S);
    const r = rng(11);
    const n = 4, s = S / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const l = 168 + Math.floor(r() * 18);
      g.fillStyle = `rgb(${l},${l},${l - 3})`;
      g.fillRect(i * s, j * s, s, s);
    }
    speckle(g, S, S, S * 10, 0.12, 5);
    g.strokeStyle = 'rgba(70,70,70,0.6)'; g.lineWidth = 2;
    for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, S); g.stroke(); g.beginPath(); g.moveTo(0, i * s); g.lineTo(S, i * s); g.stroke(); }
    return tex(c, [30 / 2, 9 / 2]);
  })();

  const asphaltTex = (() => {
    const [c, g] = canvas(S / 2, S / 2);
    g.fillStyle = '#3a3a3a'; g.fillRect(0, 0, S / 2, S / 2);
    speckle(g, S / 2, S / 2, S * 8, 0.25, 9);
    return tex(c, [12, 6]);
  })();

  // Ribbed metal cladding used on the facade (vertical ribs every 15 cm)
  const ribTex = (() => {
    const [c, g] = canvas(256, 64);
    g.fillStyle = '#cdc9c2'; g.fillRect(0, 0, 256, 64);
    for (let i = 0; i < 8; i++) {
      const x = i * 32;
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x, 0, 6, 64);
      g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x + 6, 0, 3, 64);
      g.fillStyle = 'rgba(0,0,0,0.06)'; g.fillRect(x + 22, 0, 10, 64);
    }
    return tex(c, [1, 1]);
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
  const doorPanelTex = stripes('#f0f0f0', '#101010', [1.2, 1]);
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
  const signTex = textTex(2048, 120, (g, w, h) => {
    g.fillStyle = '#0b0b0b'; g.fillRect(0, 0, w, h);
    drawLogo(g, w / 2, h / 2, 300, '#ffffff');
  });
  const lightboxTex = textTex(256, 256, (g, w, h) => {
    g.fillStyle = '#0b0b0b'; g.fillRect(0, 0, w, h);
    drawLogo(g, w / 2, h / 2, 210, '#ffffff');
  });
  const hoursTex = textTex(512, 384, (g, w, h) => {
    g.fillStyle = '#141414'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f2f2f2';
    g.font = `700 52px ${DISPLAY}`; g.letterSpacing = '2px';
    g.fillText('OPEN DAILY', 40, 150);
    g.font = `500 64px ${DISPLAY}`; g.letterSpacing = '0px';
    g.fillText(`${fmtTime(SHOP.openMin)}–${fmtTime(SHOP.closeMin)}`, 40, 240);
  });
  const tvTex = textTex(512, 288, (g, w, h) => {
    g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, w, h);
    drawLogo(g, w / 2, h / 2, 360, '#0b0b0b');
  });
  const tabletTex = textTex(384, 256, (g, w, h) => {
    g.fillStyle = '#0d0d0d'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff';
    g.font = `900 34px ${DISPLAY}`; g.letterSpacing = '-1px';
    g.fillText('HOOK', 24, 50);
    g.font = `600 14px ${DISPLAY}`; g.letterSpacing = '3px'; g.fillStyle = '#bbb';
    g.fillText('BOOK YOUR CHAIR', 24, 78);
    for (let i = 0; i < 12; i++) {
      const x = 24 + (i % 4) * 86, y = 104 + Math.floor(i / 4) * 44;
      g.fillStyle = i === 5 ? '#ffffff' : 'rgba(255,255,255,0.14)';
      g.fillRect(x, y, 76, 34);
    }
  });
  // ---------- neon ----------
  // White tube core with a cool halo, drawn on transparent canvases and added on top of the wall.
  const NEON_GLOW = '#9fd2ff';
  const NEON_TUBE = '#dbe9f5';
  const neonPass = (g: CanvasRenderingContext2D, drawCore: (color: string) => void) => {
    g.save();
    for (const blur of [40, 20, 9]) { g.shadowColor = NEON_GLOW; g.shadowBlur = blur; drawCore(NEON_GLOW); }
    g.restore();
    g.save(); g.shadowColor = '#ffffff'; g.shadowBlur = 3; drawCore(NEON_TUBE); g.restore();
  };
  /** Neon HOOK logo for the fascia: same pixel scale as the sign strip, on a taller canvas so the halo can spill. */
  const neonSignTex = textTex(2048, 360, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    neonPass(g, (color) => drawLogo(g, w / 2, h / 2, 300, color));
  });
  /** Neon wordmark on the back wall behind reception. */
  const wallMarkTex = textTex(1024, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.textAlign = 'center';
    neonPass(g, (color) => {
      g.fillStyle = color;
      g.font = `900 140px ${DISPLAY}`; g.letterSpacing = '-6px';
      g.fillText('HOOK', w / 2, 140);
      g.font = `600 30px ${DISPLAY}`; g.letterSpacing = '22px';
      g.fillText('MENCLUB', w / 2 + 11, 196);
    });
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
  logo.onload = redrawText;
  if (document.fonts?.ready) {
    document.fonts.ready.then(() => {
      for (const d of textDraws) { const g = d.c.getContext("2d")!; d.draw(g, d.c.width, d.c.height); d.tex.needsUpdate = true; }
    });
  }

  // ---------- materials ----------
  const std = (p: THREE.MeshStandardMaterialParameters) => keep(new THREE.MeshStandardMaterial(p));
  const mats = {
    leather: keep(new THREE.MeshPhysicalMaterial({ color: '#151515', roughness: 0.42, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.45 })),
    chrome: std({ color: '#ffffff', metalness: 1, roughness: 0.12 }),
    brushed: std({ color: '#d4d4d4', metalness: 1, roughness: 0.34 }),
    blackMatte: std({ color: '#121212', roughness: 0.7 }),
    blackSatin: std({ color: '#171717', roughness: 0.38, metalness: 0.25 }),
    charcoal: std({ color: '#2c2c2c', roughness: 0.88 }),
    darkWall: std({ color: '#1e1e1e', roughness: 0.9 }),
    wall: std({ color: '#d4d1cc', roughness: 0.93 }),
    ceiling: std({ color: '#a6a5a2', roughness: 0.96 }),
    floor: std({ map: floorTex, roughness: 0.42, metalness: 0.02 }),
    pavement: makeWettable(std({ map: pavementTex, roughness: 0.92 })),
    asphalt: makeWettable(std({ map: asphaltTex, roughness: 0.97 })),
    kerb: std({ color: '#b8b6b1', roughness: 0.85 }),
    concrete: std({ color: '#9f9d99', roughness: 0.9 }),
    concreteDark: std({ color: '#6e6d6a', roughness: 0.92 }),
    rib: std({ map: ribTex, roughness: 0.55, metalness: 0.35 }),
    glass: std({ color: '#a8b0b4', metalness: 0.85, roughness: 0.04, transparent: true, opacity: 0.16, depthWrite: false }),
    mirror: std({ color: '#3a3e42', metalness: 1, roughness: 0.04 }),
    featureMirror: std({ color: '#3a3e42', metalness: 1, roughness: 0.04, emissive: new THREE.Color('#000000') }),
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
    sign: std({ map: signTex, roughness: 0.6, emissive: new THREE.Color('#ffffff'), emissiveMap: signTex, emissiveIntensity: 0.55 }),
    lightbox: std({ map: lightboxTex, emissive: new THREE.Color('#ffffff'), emissiveMap: lightboxTex, emissiveIntensity: 0.6 }),
    hours: std({ map: hoursTex, roughness: 0.2, metalness: 0.3 }),
    tv: std({ map: tvTex, emissive: new THREE.Color('#ffffff'), emissiveMap: tvTex, emissiveIntensity: 0.75 }),
    tablet: std({ map: tabletTex, emissive: new THREE.Color('#ffffff'), emissiveMap: tabletTex, emissiveIntensity: 0.9 }),
    wallMark: keep(new THREE.MeshBasicMaterial({ map: wallMarkTex, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })),
    neonSign: keep(new THREE.MeshBasicMaterial({ map: neonSignTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0.45 })),
    numbers: numberTex.map((t) => std({ map: t, transparent: true, roughness: 0.8 })),
    shadow: keep(new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: 0.7, color: '#000000', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })),
  };

  // ---------- shared geometry ----------
  const geo = {
    box: keep(new THREE.BoxGeometry(1, 1, 1)),
    plane: keep(new THREE.PlaneGeometry(1, 1)),
    cyl: keep(new THREE.CylinderGeometry(1, 1, 1, 32)),
    cylLow: keep(new THREE.CylinderGeometry(1, 1, 1, 12)),
    sphere: keep(new THREE.SphereGeometry(1, 24, 16)),
  };

  return {
    mats, geo, keep, poleTex,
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
  return g;
}
