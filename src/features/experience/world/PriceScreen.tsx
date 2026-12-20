import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useConfig } from '@/services/data/hooks';
import { useLang } from '@/shared/i18n/LangContext';
import { fmtPrice } from '@/shared/lib/format';
import type { Service } from '@/shared/types';
import { TABLET_POS } from '../config/sceneTimeline';
import { Box, ContactBlob } from './parts';
import { useKit } from './kit';

const FONT = '"Inter Variable", "Noto Sans Thai Variable", Arial, sans-serif';
const W = 720;
const H = 1280;
/** Physical screen size in metres (portrait, 9:16). */
const SCREEN: [number, number] = [0.68, 1.2];

interface Row { name: string; note?: string; price: string }

function draw(g: CanvasRenderingContext2D, title: string, sub: string, main: { title: string; rows: Row[] }, perm: { title: string; rows: Row[] }) {
  g.fillStyle = '#0b0b0b'; g.fillRect(0, 0, W, H);
  // header
  g.fillStyle = '#fff'; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  g.font = `900 84px ${FONT}`; g.letterSpacing = '-3px';
  g.fillText('HOOK', 48, 112);
  g.font = `600 24px ${FONT}`; g.letterSpacing = '9px'; g.fillStyle = '#9a9a9a';
  g.fillText('MENCLUB', 52, 150);
  g.textAlign = 'right'; g.letterSpacing = '1px'; g.font = `600 24px ${FONT}`;
  g.fillText(sub, W - 48, 112);
  g.textAlign = 'left';
  g.fillStyle = '#fff'; g.font = `800 46px ${FONT}`; g.letterSpacing = '0px';
  g.fillText(title, 48, 240);
  g.fillStyle = '#2a2a2a'; g.fillRect(48, 262, W - 96, 2);

  let y = 330;
  const group = (t: string) => {
    g.fillStyle = '#8c8c8c'; g.font = `700 22px ${FONT}`; g.letterSpacing = '6px';
    g.fillText(t.toUpperCase(), 48, y);
    y += 14;
  };
  const row = (r: Row, gap: number) => {
    y += gap;
    g.fillStyle = '#fff'; g.font = `600 32px ${FONT}`; g.letterSpacing = '0px'; g.textAlign = 'left';
    g.fillText(r.name, 48, y);
    const nameEnd = 48 + g.measureText(r.name).width;
    g.textAlign = 'right'; g.font = `800 34px ${FONT}`;
    const pw = g.measureText(r.price).width;
    g.fillText(r.price, W - 48, y);
    g.fillStyle = '#4a4a4a';
    for (let x = nameEnd + 16; x < W - 48 - pw - 16; x += 10) g.fillRect(x, y - 5, 3, 3);
    g.textAlign = 'left';
    if (r.note) { g.fillStyle = '#8c8c8c'; g.font = `500 21px ${FONT}`; g.fillText(r.note, 48, y + 26); y += 26; }
  };
  group(main.title);
  main.rows.forEach((r) => row(r, 62));
  y += 56;
  group(perm.title);
  perm.rows.forEach((r) => row(r, 62));
  // footer bar
  g.fillStyle = '#fff'; g.fillRect(0, H - 16, W, 16);
}

/** Tablet standing on the display plinth, showing the shop's live price list (same data as the Services section). */
export function PriceScreen() {
  const { mats } = useKit();
  const cfg = useConfig();
  const { t, serviceName, serviceNote, lang } = useLang();

  const { tex, mat } = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const mat = new THREE.MeshStandardMaterial({ map: tex, emissive: new THREE.Color('#ffffff'), emissiveMap: tex, emissiveIntensity: 0.85, roughness: 0.25, toneMapped: false });
    return { tex, mat };
  }, []);

  useEffect(() => () => { tex.dispose(); mat.dispose(); }, [tex, mat]);

  useEffect(() => {
    const g = (tex.image as HTMLCanvasElement).getContext('2d')!;
    const toRows = (list: Service[]): Row[] => list.map((s) => ({ name: serviceName(s), note: serviceNote(s), price: fmtPrice(s.price, s.plus) }));
    const paint = () => {
      draw(
        g,
        t('servicesTitle'),
        t('priceNote'),
        { title: t('menuMain'), rows: toRows(cfg?.services.filter((s) => s.group === 'main') ?? []) },
        { title: t('permTitle'), rows: toRows(cfg?.services.filter((s) => s.group === 'perm') ?? []) },
      );
      tex.needsUpdate = true;
    };
    paint();
    document.fonts?.ready.then(paint);
  }, [cfg, lang, t, serviceName, serviceNote, tex]);

  const [x, z] = TABLET_POS;
  return (
    <group position={[x, 0, z]} rotation={[0, -Math.PI / 2, 0]}>
      <ContactBlob position={[0, 0, 0]} size={[0.9, 0.9]} />
      {/* weighted base plate, rear housing, slim body */}
      <Box size={[0.64, 0.03, 0.5]} mat={mats.blackSatin} position={[0, 0.015, -0.06]} />
      <Box size={[0.5, 0.42, 0.1]} mat={mats.blackMatte} position={[0, 0.24, -0.06]} />
      <Box size={[0.74, 1.74, 0.05]} mat={mats.blackSatin} position={[0, 0.93, 0]} />
      <mesh material={mat} position={[0, 1.11, 0.0255]} scale={[SCREEN[0], SCREEN[1], 1]}>
        <planeGeometry args={[1, 1]} />
      </mesh>
    </group>
  );
}
