import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useConfig } from '@/services/data/hooks';
import { SHOP } from '@/shared/config/shop';
import { useLang } from '@/shared/i18n/LangContext';
import { fmtPrice } from '@/shared/lib/format';
import { fmtTime } from '@/shared/lib/time';
import type { V3 } from '../config/cameraPath';
import { useKit } from './kit';
import { isSmallDevice } from '../capability';
import { env } from '../environment/envStore';
import { Box, Instances } from './parts';
import { STOREFRONT, WINDOW_BAYS } from './storefrontLayout';
import logoUrl from '../../../../HOOK-MENCLUB.svg';
import interiorUrl from '@/assets/images/interior.webp';

// Existing scene coordinates, adjusted to the approved opening proportions.
// APR2026 establishes three framed bays, a red/cyan sign in the first bay,
// clear lower glass, and warm display lamps above the remaining two.
const LEFT = STOREFRONT.doorWindowJoin;
const RIGHT = STOREFRONT.right;
const BOTTOM = STOREFRONT.bottom;
const TOP = STOREFRONT.top;
const GLASS_Z = -0.12;
const FRAME_WIDTH = STOREFRONT.frameWidth;
const OPEN_HEIGHT = TOP - BOTTOM - FRAME_WIDTH;
const CENTER_Y = (BOTTOM + TOP) / 2;
const BOARD_WIDTH = WINDOW_BAYS[0].openWidth * 0.30;
const BOARD_HEIGHT = 0.60;
const BOARD_CENTER_Y = 1.58;
const BOARD_Z = GLASS_Z - 0.048;
/** Private local review only. These photographic references are excluded from the hosted build. */
function usePrivateArtwork(file: string) {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    let active = true;
    const loader = new THREE.TextureLoader();
    const tex = loader.load(`/docs/production/brain/v2/HOOK_MENCLUB_BRAIN/derived-private/${file}`, loaded => {
      if (!active) { loaded.dispose(); return; }
      loaded.colorSpace = THREE.SRGBColorSpace;
      loaded.anisotropy = 2;
      setTexture(loaded);
    }, undefined, () => { /* The private source may be absent in another checkout. */ });
    return () => { active = false; tex.dispose(); };
  }, [file]);
  return texture;
}

function WindowPhotoPanel({ x, openWidth, index }: { x: number; openWidth: number; index: number }) {
  const { geo } = useKit();
  const original = usePrivateArtwork(`window-${index + 2}-collage.webp`);
  const [print, setPrint] = useState<THREE.Texture | null>(null);
  useEffect(() => {
    if (original) return;
    const texture = new THREE.TextureLoader().load(interiorUrl);
    texture.colorSpace = THREE.SRGBColorSpace;
    const height = 340 * 0.82 / ((openWidth - 0.065) * 452);
    texture.repeat.set(0.5, height);
    texture.offset.set(index * 0.5, (1 - height) * 0.37);
    setPrint(texture);
    return () => texture.dispose();
  }, [index, openWidth, original]);
  const map = original ?? print;
  return (
    <mesh geometry={geo.plane} position={[x, 2.13, GLASS_Z - 0.08]} scale={[openWidth - 0.065, 0.82, 1]} receiveShadow>
      <meshStandardMaterial map={map} color="#ede8df" emissive="#ffe9cc" emissiveIntensity={0.4} emissiveMap={map} roughness={0.76} />
    </mesh>
  );
}

function SmallPhotoBoard() {
  const { geo } = useKit();
  const map = usePrivateArtwork('window-1-haircut-board.webp');
  if (!map) return null;
  return <mesh geometry={geo.plane} position={[WINDOW_BAYS[0].center + WINDOW_BAYS[0].openWidth * 0.315, BOARD_CENTER_Y, BOARD_Z + 0.013]} scale={[BOARD_WIDTH, BOARD_HEIGHT, 1]}>
    <meshStandardMaterial map={map} roughness={0.8} />
  </mesh>;
}

/** Printed approximation using the same shop information as the booking website. */
function WindowInformationBoards() {
  const { geo } = useKit();
  const cfg = useConfig();
  const { t, serviceName } = useLang();
  const [textures, setTextures] = useState<THREE.CanvasTexture[]>([]);

  useEffect(() => {
    const boards = Array.from({ length: 2 }, () => {
      const canvas = document.createElement('canvas');
      canvas.width = 384;
      canvas.height = Math.round(384 * BOARD_HEIGHT / BOARD_WIDTH);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      return texture;
    });
    setTextures(boards);
    return () => boards.forEach(texture => texture.dispose());
  }, []);

  useEffect(() => {
    if (!textures.length) return;
    let active = true;
    const logo = new Image();
    const paint = () => {
      if (!active) return;
      textures.forEach((texture, index) => {
        const canvas = texture.image as HTMLCanvasElement;
        const g = canvas.getContext('2d')!;
        const { width, height } = canvas;
        const font = '"Inter Variable", "Noto Sans Thai Variable", Arial, sans-serif';
        g.fillStyle = '#111111';
        g.fillRect(0, 0, width, height);
        g.fillStyle = '#f5f4ef';
        if (index === 0) {
          g.textAlign = 'center';
          if (logo.complete && logo.naturalWidth) {
            const logoWidth = width * 0.45;
            g.save();
            g.filter = 'invert(1)';
            g.drawImage(logo, (width - logoWidth) / 2, 28, logoWidth, logoWidth * logo.naturalHeight / logo.naturalWidth);
            g.restore();
          }
          g.font = `600 23px ${font}`;
          g.fillText(t('vPhone'), width / 2, 132, width - 40);
          g.font = `700 28px ${font}`;
          g.fillText(SHOP.phoneDisplay, width / 2, 165, width - 40);
          g.font = `600 25px ${font}`;
          g.fillText('OPEN DAILY', width / 2, height - 79);
          g.font = `700 37px ${font}`;
          g.fillText(`${fmtTime(SHOP.openMin).replace(':', '.')} – ${fmtTime(SHOP.closeMin).replace(':', '.')}`, width / 2, height - 31, width - 38);
        } else {
          g.textAlign = 'center';
          g.font = `700 41px ${font}`;
          g.fillText('PRICE LIST', width / 2, 58, width - 40);
          const services = cfg?.services ?? [];
          const rowHeight = Math.min(40, (height - 155) / Math.max(1, services.length));
          g.font = `500 ${Math.min(22, rowHeight * 0.54)}px ${font}`;
          services.forEach((service, i) => {
            const y = 105 + i * rowHeight;
            const price = fmtPrice(service.price, service.plus);
            g.textAlign = 'right';
            g.fillText(price, width - 20, y);
            g.textAlign = 'left';
            g.fillText(serviceName(service), 20, y, width - 54 - g.measureText(price).width);
          });
          g.textAlign = 'center';
          g.font = `600 20px ${font}`;
          g.fillText(t('priceNote'), width / 2, height - 25, width - 40);
        }
        texture.needsUpdate = true;
      });
    };
    logo.onload = paint;
    logo.src = logoUrl;
    paint();
    void document.fonts.ready.then(paint);
    return () => { active = false; };
  }, [cfg, t, serviceName, textures]);

  return <>{textures.map((texture, i) => (
    <mesh key={i} geometry={geo.plane} position={[WINDOW_BAYS[0].center + (i - 1) * WINDOW_BAYS[0].openWidth * 0.315, BOARD_CENTER_Y, BOARD_Z + 0.013]} scale={[BOARD_WIDTH, BOARD_HEIGHT, 1]}>
      <meshStandardMaterial map={texture} roughness={0.8} />
    </mesh>
  ))}</>;
}

const BULBS: [V3, V3][] = WINDOW_BAYS.slice(1).flatMap(({ center, openWidth }) =>
  Array.from({ length: 5 }, (_, i) => [
    [center + (i - 2) * openWidth * 0.112, TOP - 0.132, GLASS_Z - 0.051],
    [0.042, 0.042, 0.042],
  ]),
);

function drawNeon(canvas: HTMLCanvasElement, halo = false) {
  const g = canvas.getContext('2d');
  if (!g) return;

  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.setTransform(canvas.width / 512, 0, 0, canvas.height / 352, 0, 0);
  g.lineJoin = 'round';
  g.textAlign = 'center';
  g.textBaseline = 'middle';

  // Each Latin stem is one bent tube, as in the photographed sign.
  const latin: Record<string, string> = {
    M: 'M2 48V2L17 26 32 2V48',
    E: 'M30 2H2V48H30 M2 25H26',
    N: 'M2 48V2L32 48V2',
    S: 'M31 8Q25 1 16 2Q2 2 2 13Q2 22 17 25Q32 28 32 38Q32 49 16 48Q6 48 1 41',
    H: 'M2 2V48 M32 2V48 M2 25H32',
    A: 'M1 48L17 2 33 48 M7 33H27',
    I: 'M3 2V48',
    R: 'M2 48V2H18Q32 2 32 14Q32 26 18 26H2 M17 26L33 48',
    C: 'M32 9Q25 2 17 2Q2 2 2 25Q2 48 17 48Q26 48 32 41',
    U: 'M2 2V32Q2 48 17 48Q32 48 32 32V2',
    T: 'M1 2H33 M17 2V48',
    X: 'M2 2L32 48 M32 2L2 48',
    "'": 'M5 2L2 12',
    '&': 'M32 48L7 20Q1 12 8 5Q15 -1 22 5Q30 14 18 21L8 28Q-1 36 5 43Q13 53 24 43L34 28',
  };
  function latinLine(text: string, y: number) {
    let x = 12;
    for (const char of text) {
      const path = latin[char];
      if (path) {
        g!.save();
        g!.translate(x, y);
        g!.scale(.96, 1.08);
        g!.lineCap = 'round';
        g!.strokeStyle = '#ff2635';
        g!.shadowColor = '#ff2635';
        g!.shadowBlur = (halo ? 16 : 4) * canvas.width / 512;
        g!.lineWidth = halo ? 6 : 6.2;
        const tube = new Path2D(path);
        g!.stroke(tube);
        if (halo) {
          g!.shadowBlur = 12 * canvas.width / 512;
          g!.stroke(tube);
        }
        g!.shadowBlur = 0;
        g!.strokeStyle = '#ffc0b0';
        g!.lineWidth = 1.6;
        g!.stroke(tube);
        g!.restore();
      }
      x += char === ' ' ? 17 : char === "'" ? 11 : char === 'I' ? 12 : 38;
    }
  }
  function thaiLine(text: string, y: number) {
    g!.font = '500 99px "Noto Sans Thai Variable", Tahoma, sans-serif';
    g!.strokeStyle = '#19cfff';
    g!.shadowColor = '#19cfff';
    g!.shadowBlur = (halo ? 16 : 4) * canvas.width / 512;
    g!.lineWidth = halo ? 4 : 3.4;
    g!.strokeText(text, 368, y, 208);
    if (halo) {
      g!.shadowBlur = 12 * canvas.width / 512;
      g!.strokeText(text, 368, y, 208);
    }
    g!.shadowBlur = 0;
    g!.lineWidth = 1.4;
    g!.strokeStyle = '#b8f9ff';
    g!.strokeText(text, 368, y, 208);
  }

  // Exact wording visible in the APR2026 exterior photo (HRES01 confirms the
  // interior sees the same sign in reverse). Draw with real Thai glyphs.
  ["MEN'S", 'HAIR', 'CUT &', 'UNISEX'].forEach((line, i) => latinLine(line, 17 + i * 78));
  ['ตัด', 'ผม', 'ชาย'].forEach((line, i) => thaiLine(line, 64 + i * 101));
}

/** Generated glyph texture only. No private reference photograph or likeness is shipped. */
function WindowNeon() {
  const { geo } = useKit();
  const [textures, setTextures] = useState<{ core: THREE.CanvasTexture; halo: THREE.CanvasTexture } | null>(null);
  const glowMaterial = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(() => {
    if (!glowMaterial.current) return;
    const glow = .68 + .32 * env.state.signGlow;
    glowMaterial.current.opacity = .79 * glow;

  });

  useEffect(() => {
    const canvas = document.createElement('canvas');
    const pixelScale = isSmallDevice() ? 1 : 2;
    canvas.width = 512 * pixelScale;
    canvas.height = 352 * pixelScale;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const haloCanvas = document.createElement('canvas');
    haloCanvas.width = 608;
    haloCanvas.height = 448;
    const haloTex = new THREE.CanvasTexture(haloCanvas);
    haloTex.colorSpace = THREE.SRGBColorSpace;
    let mounted = true;
    const paint = () => {
      if (!mounted) return;
      drawNeon(canvas);
      // Bake a tight tube fringe and broad spill once, with room for the falloff.
      const tubes = document.createElement('canvas');
      tubes.width = 512; tubes.height = 352;
      drawNeon(tubes, true);
      const g = haloCanvas.getContext('2d')!;
      g.clearRect(0, 0, 608, 448);
      g.globalCompositeOperation = 'lighter';
      for (const [blur, strength] of [[23, .60], [8, .38], [0, .21]]) {
        g.filter = blur ? `blur(${blur}px)` : 'none';
        g.globalAlpha = strength;
        g.drawImage(tubes, 48, 48);
      }
      tex.needsUpdate = true;
      haloTex.needsUpdate = true;
    };
    paint();
    setTextures({ core: tex, halo: haloTex });
    // Repaint once the project font has loaded, including the Thai character set.
    void document.fonts?.load('400 85px "Noto Sans Thai Variable"', '\u0e15\u0e31\u0e14\u0e1c\u0e21\u0e0a\u0e32\u0e22').then(paint, paint);
    return () => {
      mounted = false;
      tex.dispose();
      haloTex.dispose();
    };
  }, []);

  if (!textures) return null;
  return (
    <group
      position={[WINDOW_BAYS[0].center, 2.23, GLASS_Z - 0.016]}
      scale={[WINDOW_BAYS[0].openWidth - 0.13, (WINDOW_BAYS[0].openWidth - 0.13) * 352 / 512, 1]}
    >
      <mesh geometry={geo.plane} renderOrder={3.5}>
        <meshBasicMaterial map={textures.core} transparent depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={geo.plane} renderOrder={4} scale={[608 / 512, 448 / 352, 1]} position={[0, 0, 0.001]}>
        <meshBasicMaterial ref={glowMaterial} map={textures.halo} transparent blending={THREE.AdditiveBlending} opacity={0} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

const HALOS: [V3, V3][] = BULBS.map(([[x, y]]) => [[x, y, GLASS_Z - .004], [.27, .27, 1]]);

function PhotoLights() {
  const kit = useKit();
  const glow = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const g = canvas.getContext('2d')!;
    const falloff = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    falloff.addColorStop(0, '#fff9ee');
    falloff.addColorStop(.25, '#fff1d8');
    falloff.addColorStop(.32, 'rgba(255,192,108,.64)');
    falloff.addColorStop(.5, 'rgba(255,169,76,.21)');
    falloff.addColorStop(1, 'rgba(255,160,64,0)');
    g.fillStyle = falloff;
    g.fillRect(0, 0, 128, 128);
    const map = kit.keep(new THREE.CanvasTexture(canvas));
    map.colorSpace = THREE.SRGBColorSpace;
    return kit.keep(new THREE.MeshBasicMaterial({
      map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
  }, [kit]);
  useFrame(() => { glow.opacity = .78 + .32 * env.state.signGlow; });
  return <Instances geometry={kit.geo.plane} material={glow} items={HALOS} cast={false} receive={false} renderOrder={4} />;
}

/** Three current storefront bays. Exact dimensions remain unmeasured on site. */
export function StorefrontGlazing() {
  const { geo, mats } = useKit();
  const edges = STOREFRONT.bayEdges;
  return (
    <group>
      {edges.map((x) => (
        <Box key={x} size={[FRAME_WIDTH, TOP - BOTTOM, 0.13]} mat={mats.blackSatin} position={[x, CENTER_Y, GLASS_Z + 0.015]} />
      ))}
      {[BOTTOM + FRAME_WIDTH / 2, TOP - FRAME_WIDTH / 2].map((y) => (
        <Box key={y} size={[RIGHT - LEFT, FRAME_WIDTH, 0.13]} mat={mats.blackSatin} position={[(LEFT + RIGHT) / 2, y, GLASS_Z + 0.015]} />
      ))}

      {WINDOW_BAYS.map(({ center: x, openWidth }) => (
        <mesh key={x} geometry={geo.plane} material={mats.glass} position={[x, CENTER_Y, GLASS_Z]} scale={[openWidth, OPEN_HEIGHT, 1]} renderOrder={3} />
      ))}

      {/* Dark replaceable info-board surfaces, without stale prices or fabricated QR codes. */}
      {[0, 1, 2].map((i) => (
        <Box key={i} size={[BOARD_WIDTH, BOARD_HEIGHT, 0.025]} mat={mats.blackMatte} position={[WINDOW_BAYS[0].center + (i - 1) * WINDOW_BAYS[0].openWidth * 0.315, BOARD_CENTER_Y, BOARD_Z]} cast={false} />
      ))}
      <WindowInformationBoards />
      {import.meta.env.DEV && <SmallPhotoBoard />}
      <WindowNeon />

      {/* The hosted diptych uses the site's interior photograph until the
          actual display collages are licensed for publication. */}
      {WINDOW_BAYS.slice(1).map(({ center: x, openWidth }, index) => (
        <group key={x}>
          <WindowPhotoPanel x={x} openWidth={openWidth} index={index} />
          <Box size={[openWidth * 0.62, 0.132, 0.046]} mat={mats.charcoal} position={[x, TOP - 0.132, GLASS_Z - 0.111]} cast={false} />
        </group>
      ))}
      <Instances geometry={geo.sphere} material={mats.bulbWarm} items={BULBS} cast={false} receive={false} />
      <PhotoLights />
    </group>
  );
}
