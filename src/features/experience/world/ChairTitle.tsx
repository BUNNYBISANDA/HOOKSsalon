import { catalogueLayout } from '../config/catalogueLayout';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useLang } from '@/shared/i18n/LangContext';
import { chairFocus, ramp } from '../config/sceneTimeline';
import { progress } from '../progress';
import { PENDANTS, STATIONS } from './Interior';

// Shape the whole line after typesetting so Thai vowels and tone marks stay attached.
function curvedLine() {
  const geometry = new THREE.PlaneGeometry(2.08, .52, 48, 1);
  const points = geometry.getAttribute('position');
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i);
    points.setY(i, points.getY(i) - .23 * x * x);
    points.setZ(i, .24 * x * x);
  }
  return geometry;
}

export function ChairTitle() {
  const { t, lang } = useLang();
  const group = useRef<THREE.Group>(null);
  const type = useRef<THREE.MeshBasicMaterial>(null);
  const haze = useRef<THREE.ShaderMaterial>(null);
  const { width, height } = useThree(s => s.size);
  const curve = useMemo(curvedLine, []);
  const map = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1536;
    canvas.height = 384;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }, []);
  useEffect(() => {
    const label = t('takeSeat');
    const font = lang === 'th' ? '800 235px "Noto Sans Thai Variable"' : '700 235px Poppins';
    let active = true;
    const draw = () => {
      if (!active) return;
      const ctx = map.image.getContext('2d')!;
      ctx.clearRect(0, 0, 1536, 384);
      ctx.font = font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff9eb';
      ctx.shadowColor = 'rgba(255,225,174,.36)';
      ctx.shadowBlur = 20;
      ctx.fillText(label, 768, 202, 1472);
      map.needsUpdate = true;
    };
    draw();
    document.fonts.load(font, label).then(draw);
    return () => { active = false; };
  }, [lang, t, map]);
  useEffect(() => () => { curve.dispose(); map.dispose(); }, [curve, map]);

  useFrame(() => {
    const p = progress.value;
    const focus = chairFocus(p);
    group.current!.visible = focus > 0;
    haze.current!.uniforms.strength.value = focus;
    type.current!.opacity = ramp(p, .55, .665);
  });
  const { stacked, space } = catalogueLayout(width);
  const scale = Math.min(1.04, space / height * (stacked ? 2.24 : 1.48));
  return (
    <group ref={group} visible={false}>
      <mesh geometry={curve} position={[2.16, 1.72, STATIONS[1] - .46]} rotation={[0,-.85,0]} scale={scale} renderOrder={3}>
        <meshBasicMaterial ref={type} map={map} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      {/* A soft shaft follows the pendant's aim. Depth testing keeps the chair in front. */}
      <mesh position={[(PENDANTS[1].x + 1.76) / 2, 1.18, STATIONS[1]]} rotation={[0,0,.213]} renderOrder={2}>
        <cylinderGeometry args={[.19, 1.12, 2.41, 48, 1, true]} />
        <shaderMaterial ref={haze} transparent depthWrite={false} blending={THREE.AdditiveBlending}
          uniforms={{ strength: { value: 0 } }}
          vertexShader={'varying float h; varying float edge; void main(){' +
            'vec4 eye = modelViewMatrix * vec4(position, 1.); h = uv.y;' +
            'edge = dot(normalize(normalMatrix * normal), normalize(-eye.xyz)); gl_Position = projectionMatrix * eye; }'}
          fragmentShader={'varying float h; varying float edge; uniform float strength; void main(){' +
            'float weight = pow(max(0.,edge), 2.) * smoothstep(0.,.25,h) * (.045 + .26*h*h);' +
            'gl_FragColor = vec4(1.,.91,.74,weight*strength); }'} />
      </mesh>
    </group>
  );
}
