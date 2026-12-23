import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { env } from '../environment/envStore';
import { ContactBlob } from './parts';

// Local metres, with the centre of the enamel panel as the origin.
const outline = new THREE.Shape();
outline.moveTo(-.89, 0);
outline.lineTo(-.62, .282);
outline.lineTo(-.30, .282);
outline.quadraticCurveTo(-.26, .33, -.22, .293);
outline.bezierCurveTo(-.09, .28, -.065, .32, 0, .417);
outline.bezierCurveTo(.065, .32, .09, .28, .22, .293);
outline.quadraticCurveTo(.26, .33, .30, .282);
outline.lineTo(.62, .282);
outline.lineTo(.89, 0);
outline.lineTo(.62, -.282);
outline.lineTo(.415, -.282);
outline.lineTo(.36, -.455);
outline.lineTo(.16, -.455);
outline.quadraticCurveTo(0, -.58, -.16, -.455);
outline.lineTo(-.36, -.455);
outline.lineTo(-.415, -.282);
outline.lineTo(-.62, -.282);
outline.closePath();

// All dimensions in metres. Keep the collar seated against the casting when
// changing the post height, without shrinking the footing or finial.
const SIGN_HEIGHT = 2.14;
const SIGN_SCALE = .68;
const socket = SIGN_HEIGHT - SIGN_SCALE * .49;
const profile = [[.13,0],[.13,.035],[.105,.053],[.094,.20],[.075,.235],
  [.064,.25],[.048,1.88],[.065,1.895],[.065,1.92],[.048,1.94],
  [.085,1.965],[.085,1.99],[.069,2.015],[.09,2.05]].map(([r,y]) => new THREE.Vector2(r, y > 1 ? y + socket - 2.05 : y));

// Work in the casting's local metres. Offset each sloped edge along its
// normal, so the rim keeps the same thickness at the tips and the shoulders.
const rim = .036;
const slope = .27 / .282;
const tip = .89 - rim * Math.hypot(1, slope);
const height = .282 - rim;
const shoulder = tip - height * slope;
const tab = (y: number) => .415 - (y - .282) * (.055 / .173) - rim * Math.hypot(1, .055 / .173);
const bottom = .455 - rim;
const blue = [[-tip,0],[-shoulder,-height],[shoulder,-height],[tip,0],[shoulder,height],[-shoulder,height]];
const green = [[-tab(.282),.282],[tab(.282),.282],[tab(bottom),bottom],[-tab(bottom),bottom]];
// The two recesses have a continuous opaque substrate behind their rim.
const backing = outline.clone();
// Recess the enamel inside the casting. Canvas y runs opposite to world y.
for (const panel of [blue, green]) {
  outline.holes.push(new THREE.Path(panel.map(([x,y]) => new THREE.Vector2(x, -y))));
}

function paintSign(canvas: HTMLCanvasElement) {
  const c = canvas.getContext('2d')!;
  const px = 800;
  c.setTransform(px, 0, 0, px, canvas.width / 2, canvas.height / 2 - .05 * px);
  c.fillStyle = '#111821';
  c.fillRect(-1, -.5, 2, 1.1);
  function enamel(points: number[][], top: number, base: number, light: string, dark: string) {
    const fill = c.createLinearGradient(0, top, 0, base);
    fill.addColorStop(0, dark);
    fill.addColorStop(.09, light);
    fill.addColorStop(1, dark);
    c.beginPath();
    for (const [x,y] of points) c.lineTo(x, y);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    // Bleed under the metal lip to avoid transparent seams at a grazing angle.
    c.lineJoin = 'round';
    c.strokeStyle = fill;
    c.lineWidth = .034;
    c.stroke();
    c.save();
    c.clip();
    // Contact shadow around the opening, deeper under the upper and left lip.
    c.shadowColor = '#000919';
    c.shadowOffsetX = 5;
    c.shadowOffsetY = 9;
    c.shadowBlur = 16;
    c.lineWidth = .028;
    c.strokeStyle = '#001124ae';
    c.stroke();
    c.restore();
  }
  enamel(blue, -height, height, '#0d7ad1', '#004ba6');
  enamel(green, .282, bottom, '#039680', '#006655');

  c.setTransform(1,0,0,1,canvas.width / 2,canvas.height / 2 - .05 * px);
  c.fillStyle = '#fffefa';
  c.textAlign = 'center';
  const label = (name: string, size: number, y: number, width: number) => {
    c.font = '600 '+size+'px "Noto Sans Thai Variable", Tahoma, sans-serif';
    const bounds = c.measureText(name);
    const baseline = y * px + (bounds.actualBoundingBoxAscent - bounds.actualBoundingBoxDescent) / 2;
    c.fillText(name, 0, baseline, width * px);
  };
  label('ถนนบางบอน 3', 158, -.076, 1.13);
  label('Bang Bon 3 Rd.', 94, .113, 1.06);
  label('เขตบางแค', 76, (.282 + bottom) / 2, .54);
  for (const side of [-1,1]) {
    c.fillStyle = '#cad9df';
    c.beginPath(); c.arc(side * (tip - .105) * px, 0, 10, 0, Math.PI * 2); c.fill();
  }
}

export function StreetSign() {
  const aspect = useThree(s => s.size.width / s.size.height);
  // The oblique face follows the approach to the shop. Its nearest point
  // stays inside the kerb at 3.40 m. Allow a little more clearance for the
  // frame edge on narrow landscape screens. No pointer-driven rotation.
  const narrow = 1 - THREE.MathUtils.smoothstep(aspect, .9, 1.09);
  const wide = THREE.MathUtils.smoothstep(aspect, 1.35, 1.78);
  // A portrait tablet still has a full bay for the sign. On a narrow phone
  // keep it outside the opening crop instead of leaving a blue tip at the edge.
  const portrait = aspect < .9;
  const postX = portrait ? (aspect < .74 ? 6.4 : 2.85) : 2.95 + .46 * wide - .65 * narrow;
  const postZ = portrait ? 2.72 : 2.72 - .23 * narrow;
  const face = useRef<THREE.MeshStandardMaterial>(null);
  const enamel = useMemo(() => {
    const plate = new THREE.ShapeGeometry(backing);
    const { position, uv } = plate.attributes;
    for (let i = 0; i < position.count; i++) {
      uv.setXY(i, .5 + position.getX(i) / 1.84, .5 + (position.getY(i) + .05) / 1.04);
    }
    return plate;
  }, []);
  useEffect(() => () => enamel.dispose(), [enamel]);
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1472; canvas.height = 832;
    paintSign(canvas);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    return map;
  }, []);
  useEffect(() => {
    let active = true;
    document.fonts.load('600 158px "Noto Sans Thai Variable"', 'ถนนบางบอน Bang Bon 3').then(() => {
      if (active) { paintSign(texture.image); texture.needsUpdate = true; }
    });
    return () => { active = false; texture.dispose(); };
  }, [texture]);
  useFrame(() => {
    if (face.current) face.current.emissiveIntensity = .08 + .20 * env.state.signGlow;
  });
  return (
    <group name="Bang Bon 3 Road" position={[postX, 0, postZ]} rotation={[0, -1.21, 0]}>
      <ContactBlob position={[0,0,0]} size={[.72,.65]} />
      <mesh position={[0,.009,0]} receiveShadow castShadow>
        <cylinderGeometry args={[.117,.122,.018,32]} />
        <meshStandardMaterial color="#33383c" metalness={.48} roughness={.59} />
      </mesh>
      <mesh scale={[.78,1,.78]} castShadow receiveShadow>
        <latheGeometry args={[profile, 24]} />
        <meshStandardMaterial color="#50575c" metalness={.38} roughness={.53} />
      </mesh>
      <group position={[0,SIGN_HEIGHT,0]} scale={SIGN_SCALE}>
        <mesh position={[0,0,-.038]} castShadow receiveShadow>
          <extrudeGeometry args={[outline, {depth:.076, bevelSize:.009, bevelThickness:.014, bevelSegments:3}]} />
          <meshStandardMaterial attach="material-0" color="#363c44" metalness={.4} roughness={.44} />
          <meshStandardMaterial attach="material-1" color="#292e34" metalness={.36} roughness={.48} />
        </mesh>
        <mesh geometry={enamel} position={[0,0,.028]} castShadow>
          <meshStandardMaterial ref={face} map={texture} emissiveMap={texture} emissive="white" side={THREE.DoubleSide} roughness={.54} />
        </mesh>
        {[-1,1].map(side => (
          <mesh key={side} position={[side*.095,.309,.053]} rotation={[0,0,side*.15]}>
            <torusGeometry args={[.036,.009,6,18,Math.PI*1.75]} />
            <meshStandardMaterial color="#626970" metalness={.4} roughness={.5} />
          </mesh>
        ))}
        <mesh position={[0,.332,.054]} scale={[.048,.065,.022]}>
          <octahedronGeometry />
          <meshStandardMaterial color="#697178" metalness={.45} roughness={.4} />
        </mesh>
      </group>
    </group>
  );
}
