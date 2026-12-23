import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { mergeGeometries, mergeGroups } from 'three/addons/utils/BufferGeometryUtils.js';
import logoSvg from '../../../../HOOK-MENCLUB.svg?raw';
import { env } from '../environment/envStore';
import type { V3 } from '../config/cameraPath';
import { Box, ContactBlob, Cyl, Instances } from './parts';
import { useKit } from './kit';
import { DoorFrame } from './EntranceDoor';
import { StorefrontGlazing } from './StorefrontGlazing';
import { ExteriorVegetation } from './ExteriorVegetation';
import { DOOR_HINGE_Z, DOWNLIGHTS, CANOPY_RISE, STOREFRONT, TROUGH_CENTER, TROUGH_WIDTH, BLADE_SIGN, ENTRANCE_CACTUS } from './storefrontLayout';

// Neutral single-storey commercial context extends past the exterior camera.
const BUILDING_HALF_WIDTH = 24;
const BUILDING_WIDTH = BUILDING_HALF_WIDTH * 2;
const FACADE_HEIGHT = 4.5;
// Keep the rear edge fixed and extend the front past the rib crowns (z = .048).
const CAP_BACK = -.357;
const CAP_FRONT = .128;

// Center over the complete storefront opening; retain the fitted sign dimensions.
const FASCIA_FRONT = 2.29 + .09 / 2;
const SIGN_SCALE = 2.34;
const SIGN_DEPTH = 120;
const SIGN_CAP = 55;
// The SVG extrusion runs backward after the X rotation. Seat its rear cap
// against the fascia and the lower mounting rail without burying the returns.
const MAIN_SIGN = { x: (STOREFRONT.left + STOREFRONT.right) / 2, y: 3.71, z: FASCIA_FRONT + (SIGN_DEPTH - SIGN_CAP) * SIGN_SCALE / 1829, scale: SIGN_SCALE } as const;
const BAY_WIDTH = STOREFRONT.right - STOREFRONT.left;
const DOOR_WIDTH = STOREFRONT.doorWindowJoin - STOREFRONT.left;
const RIGHT_SHOP = 5.93;
const NEIGHBORS = [-17.5, -5.78, RIGHT_SHOP, 17.5].map(center => ({
  left: center - BAY_WIDTH / 2, right: center + BAY_WIDTH / 2,
  doorOnRight: center === RIGHT_SHOP,
}));
const OPENINGS = [...NEIGHBORS, STOREFRONT].sort((a,b) => a.left - b.left);
const EDGES = OPENINGS.flatMap(({left,right}) => [left,right]);
const boundaries = [-BUILDING_HALF_WIDTH, ...EDGES, BUILDING_HALF_WIDTH];
const FACADE = boundaries.slice(1).map((right,i) => ({
  x: [boundaries[i], right], y: [i % 2 ? STOREFRONT.top : 0, FACADE_HEIGHT],
}));

// Folded cladding. The high seam has a narrow crown and sloped returns;
// two shallow stiffening ribs break up the wider painted pan between seams.
function FoldedCladding({ lower }: { lower?: THREE.MeshStandardMaterial }) {
  const kit = useKit();
  const geometry = useMemo(() => {
    const profile = [
      [0,.026], [.007,.026], [.015,.004], [.019,0],
      [.049,0], [.052,.0016], [.056,.0016], [.059,0],
      [.091,0], [.094,.0016], [.098,.0016], [.101,0],
      [.131,0], [.135,.004], [.143,.026], [.15,.026],
    ];
    const positions: number[] = [], colors: number[] = [];
    const split = 3.38 + CANOPY_RISE + .0425;
    const y1 = lower ? split : FACADE_HEIGHT;
    for (let i = 0; i < Math.round(BUILDING_WIDTH / .15); i++) {
      const x = -BUILDING_HALF_WIDTH + i * .15;
      const tint = .975 + .025 * Math.sin(i * 43.73);
      for (let j = 1; j < profile.length; j++) {
        const [a, za] = profile[j-1], [b, zb] = profile[j];
        // Split folds precisely at both jambs. The shallow lower profile
        // clears the existing glazing, wall fittings and contact shadows.
        const cuts = [a, ...EDGES.map(edge => edge - x).filter(u => u > a && u < b), b];
        for (let k = 1; k < cuts.length; k++) {
          const l = cuts[k-1], r = cuts[k];
          const mid = x + (l + r) / 2;
          const y0 = lower ? (OPENINGS.some(o => mid > o.left && mid < o.right) ? STOREFRONT.top : 0) : split;
          for (const [u, y] of [[l,y0],[r,y0],[r,y1],[l,y0],[r,y1],[l,y1]]) {
            const z = za + (zb - za) * (u - a) / (b - a);
            positions.push(x + u, y, lower ? .001 + .68*z : .022 + z);
            const value = tint * ((u === .019 || u === .131) ? .83 : 1);
            colors.push(value, value, value);
          }
        }
      }
    }
    const sheet = kit.keep(new THREE.BufferGeometry());
    sheet.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    sheet.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    sheet.computeVertexNormals();
    return sheet;
  }, [kit, lower]);
  if (lower) return <mesh geometry={geometry} material={lower} receiveShadow />;
  return <mesh geometry={geometry} receiveShadow>
    <meshStandardMaterial color="#c7b49e" vertexColors roughness={.64} metalness={.09} />
  </mesh>;
}

const SLATS: [V3, V3, number?][] = Array.from({ length: Math.floor(BUILDING_WIDTH / 0.15) }, (_, i) => [[-BUILDING_HALF_WIDTH + 0.075 + i * 0.15, 3.305 + CANOPY_RISE, 1.12], [0.045, 0.06, 2.25]]);

// Recess each adjacent unit into the same cladding cutout as HOOK.
const NEIGHBOR_FRAMES: [V3,V3][] = [];
const NEIGHBOR_PANES: [V3,V3][] = [];
const trim: [V3,V3][] = [];
const { top, frameZ, frameWidth } = STOREFRONT;
for (const {left,right} of OPENINGS) {
  trim.push([[(left+right)/2, top+.038, .046], [BAY_WIDTH+.205,.077,.105]]);
  for (const x of [left-.064,right+.064]) trim.push([[x,top/2,.046],[.077,top,.105]]);
}
for (const {left, doorOnRight} of NEIGHBORS) {
  const widths = [...STOREFRONT.bayWidths] as number[];
  if (doorOnRight) widths.push(DOOR_WIDTH);
  else widths.unshift(DOOR_WIDTH);
  const edges = [left];
  for (const width of widths) edges.push(edges[edges.length - 1] + width);
  for (const x of edges) NEIGHBOR_FRAMES.push([[x,top/2,frameZ],[frameWidth,top,.13]]);
  edges.slice(1).forEach((end,i) => {
    const width = end - edges[i], mid = end - width/2;
    NEIGHBOR_PANES.push([[mid,top/2,frameZ-.015],[width,top-frameWidth,1]]);
    const isDoor = i === (doorOnRight ? widths.length - 1 : 0);
    for (const y of isDoor ? [top-frameWidth/2] : [frameWidth/2,top-frameWidth/2]) {
      NEIGHBOR_FRAMES.push([[mid,y,frameZ],[width-frameWidth,frameWidth,.13]]);
    }
  });
}

/** Extrude the original SVG contours, retaining the exact logo and individual dark returns. */
function useRaisedLogo() {
  const kit = useKit();
  const { geometry, face, returns } = useMemo(() => {
    const shapes = new SVGLoader().parse(logoSvg).paths.flatMap(path => SVGLoader.createShapes(path));
    const pieces: THREE.BufferGeometry[] = shapes.map(shape => {
      // ExtrudeGeometry expects counterclockwise holes even when the SVG
      // already has a clockwise outer path. Face the walls into each opening.
      shape.holes = shape.holes.map(hole => {
        const points = hole.getPoints(16);
        return THREE.ShapeUtils.isClockWise(points) ? new THREE.Path(points.reverse()) : hole;
      });
      const g = new THREE.ExtrudeGeometry(shape, { depth: SIGN_DEPTH, bevelEnabled: false, curveSegments: 16 });
      // Rotate about X to convert SVG's downward Y axis to world up, with front facing +Z.
      g.translate(-1019.5, -1011, -SIGN_CAP);
      g.rotateX(Math.PI);
      g.scale(1 / 1829, 1 / 1829, 1 / 1829);
      // Three.js assigns both end caps to the same material. Keep only
      // the outward-facing white cap; the rear cap and every side, including both O interiors, share satin paint.
      const normals = g.attributes.normal;
      g.clearGroups();
      let start = 0;
      let material = normals.getZ(0) > 0.99 ? 0 : 1;
      for (let i = 3; i < normals.count; i += 3) {
        const next = normals.getZ(i) > 0.99 ? 0 : 1;
        if (next !== material) {
          g.addGroup(start, i - start, material);
          start = i;
          material = next;
        }
      }
      g.addGroup(start, normals.count - start, material);
      return g;
    });
    // Trace only the upper word, including the two counters. Keep the rim
    // slightly proud of the acrylic to avoid depth flicker at street distance.
    const rimStyle = SVGLoader.getStrokeStyle(8.5, '#171717', 'miter', 'butt', 3);
    for (const shape of shapes) {
      if (shape.getPoint(0).y > 1200) continue;
      for (const contour of [shape, ...shape.holes]) {
        const points = contour.getPoints(16).map(p => new THREE.Vector2(p.x - 1019.5, 1011 - p.y));
        if (!points[0].equals(points[points.length - 1])) points.push(points[0].clone());
        const rim = SVGLoader.pointsToStroke(points, rimStyle);
        if (!rim) continue;
        rim.translate(0, 0, SIGN_CAP + 1.5);
        rim.scale(1 / 1829, 1 / 1829, 1 / 1829);
        rim.addGroup(0, rim.attributes.position.count, 1);
        pieces.push(rim);
      }
    }
    const geometry = kit.keep(mergeGeometries(pieces, true));
    // The merged geometry groups are per contour; preserve each cap/side material index.
    geometry.clearGroups();
    let offset = 0;
    for (const piece of pieces) {
      for (const group of piece.groups) geometry.addGroup(offset + group.start, group.count, group.materialIndex);
      offset += piece.attributes.position.count;
      piece.dispose();
    }
    mergeGroups(geometry);
    const face = kit.keep(new THREE.MeshStandardMaterial({ color: '#faf9f4', roughness: 0.45, emissive: '#fff2df', emissiveIntensity: 0.08 }));
    // Keep the white SVG cap clean. Darken the roots of the metal returns
    // and let their front edges catch daylight, including the H crossbar.
    const returns = kit.keep(new THREE.MeshStandardMaterial({
      color: '#45464a', metalness: .38, roughness: .36, vertexColors: true,
    }));
    const positions = geometry.getAttribute('position');
    const colors = new Float32Array(positions.count * 3);
    for (let i = 0; i < positions.count; i++) {
      const depth = (positions.getZ(i) * 1829 + SIGN_DEPTH - SIGN_CAP) / SIGN_DEPTH;
      const intensity = .115 + .885 * THREE.MathUtils.smoothstep(depth, 0, 1);
      colors.fill(intensity, i * 3, i * 3 + 3);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return { geometry, face, returns };
  }, [kit]);
  useFrame(() => { face.emissiveIntensity = 0.10 + 0.92 * env.state.signGlow; });
  return { geometry, material: [face, returns] };
}

// Neutral ambient occlusion at the soffit, wall foot and pavement seam.
function JunctionShade() {
  const kit = useKit();
  const shade = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 2;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    const fade = ctx.createLinearGradient(0, 0, 0, 128);
    fade.addColorStop(0, 'rgba(24,16,12,.66)');
    fade.addColorStop(.22, 'rgba(24,16,12,.49)');
    fade.addColorStop(1, 'rgba(24,16,12,0)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 2, 128);
    const map = kit.keep(new THREE.CanvasTexture(canvas));
    return kit.keep(new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
  }, [kit]);
  return <>
    <mesh geometry={kit.geo.plane} material={shade} position={[0, 2.85, .021]} scale={[BUILDING_WIDTH, 1.26, 1]} />
    <mesh geometry={kit.geo.plane} material={shade} rotation={[-Math.PI / 2, 0, 0]} position={[0, .003, .31]} scale={[BUILDING_WIDTH, .62, 1]} />
    <mesh geometry={kit.geo.plane} material={shade} rotation={[0, 0, Math.PI]} position={[0, .095, .021]} scale={[BUILDING_WIDTH, .19, 1]} />
  </>;
}

function BarberPole() {
  const { mats } = useKit();
  // Local stand-off from the fixed mounting plate to the cylinder axis.
  const standOff = 0.265;
  const armLength = standOff - 0.01;
  useFrame((_, dt) => { mats.pole.map!.offset.y -= dt * 0.22; });
  return (
    <group position={[STOREFRONT.right + 0.42, 2.22, 0.0212 + standOff * 0.92]} scale={0.92}>
      {/* Chrome wall spine and the two returns supporting the striped cylinder. */}
      <Box size={[.062, .94, .026]} mat={mats.brushed} position={[0, 0, -standOff]} />
      <Cyl r={.017} h={.92} mat={mats.chrome} position={[0, 0, .027 - standOff]} />
      {[-1, 1].map(side => <group key={side} position={[0, side * .446, 0]}>
        <Cyl r={.021} h={armLength} mat={mats.chrome} position={[0, 0, -armLength / 2]} rotation={[Math.PI / 2, 0, 0]} />
        <Cyl r={.127} h={.025} mat={mats.brushed} />
        <Cyl r={.098} h={.05} mat={mats.chrome} position={[0, side * .03, 0]} />
      </group>)}
      <Cyl r={.083} h={.04} mat={mats.chrome} position={[0, -.52, 0]} />
      <Cyl r={0.095} h={0.8} mat={mats.pole} />
      <mesh><cylinderGeometry args={[0.105, 0.105, 0.81, 32, 1, true]} /><meshPhysicalMaterial color="#e4f0f5" transparent opacity={0.16} roughness={0.12} metalness={0.35} depthWrite={false} /></mesh>
      <Cyl r={0.115} h={0.07} mat={mats.chrome} position={[0, 0.43, 0]} />
      <Cyl r={0.115} h={0.07} mat={mats.chrome} position={[0, -0.43, 0]} />
      <mesh position={[0, 0.5, 0]} scale={0.09} material={mats.chrome}><sphereGeometry args={[1, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
    </group>
  );
}

export function Exterior() {
  const kit = useKit();
  const { mats, geo } = kit;
  const logo = useRaisedLogo();
  const wallDaylight = useMemo(() => ({ value: 0 }), []);
  mats.bladeFace.map!.anisotropy = 8;
  useFrame(() => {
    wallDaylight.value = THREE.MathUtils.smoothstep(env.sunDir.y, 0, .25);
    mats.neighborGlass.emissiveIntensity = 0.025 + 0.22 * env.state.signGlow;
    mats.signGlow.opacity = 0.53 * env.state.signGlow;
  });
  const ribMats = useMemo(
    () => FACADE.map(({ x, y }) => {
      const m = kit.keep(mats.rib.clone());
      const t = kit.keep(mats.rib.map!.clone());
      t.repeat.set((x[1] - x[0]) / 1.2, (y[1] - y[0]) / 1.2);
      t.offset.set(x[0] / 1.2, y[0] / 1.2);
      t.needsUpdate = true;
      m.map = t;
      const relief = kit.keep(mats.rib.bumpMap!.clone());
      relief.repeat.copy(t.repeat);
      relief.offset.copy(t.offset);
      relief.needsUpdate = true;
      m.bumpMap = relief;
      // Reuse the linear rib profile for a slightly smoother folded edge.
      m.roughnessMap = relief;
      m.roughness = .68;
      // Approximate blocked skylight at fixed facade contacts, retaining direct sun.
      m.onBeforeCompile = shader => {
        shader.vertexShader = 'varying vec3 vFacade;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>', '#include <begin_vertex>\nvFacade = (modelMatrix * vec4(transformed, 1.)).xyz;');
        shader.uniforms.uWallDaylight = wallDaylight;
        shader.fragmentShader = 'uniform float uWallDaylight; varying vec3 vFacade;\n' + shader.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor = .72 - .16 * roughnessFactor;'
        ).replace(
          '#include <aomap_fragment>', `
          #include <aomap_fragment>
          vec2 wall = vFacade.xy;
          vec2 jamb = abs(wall - vec2(${MAIN_SIGN.x}, 0.)) - vec2(${(STOREFRONT.right-STOREFRONT.left)/2+.10}, ${STOREFRONT.top+.077});
          vec2 blade = abs(wall - vec2(${BLADE_SIGN.x}, ${BLADE_SIGN.y})) - vec2(.12,.32);
          vec2 pole = abs(wall - vec2(${STOREFRONT.right+.42},2.22)) - vec2(.03,.44);
          float visibility = .48 + .52 * smoothstep(0.,.36,wall.y);
          visibility *= .54 + .46 * smoothstep(0.,.65,abs(wall.y - ${3.38+CANOPY_RISE}));
          visibility *= .62 + .38 * smoothstep(0.,.14,length(max(jamb,0.)));
          visibility *= .47 + .53 * smoothstep(0.,.28,length(max(blade,0.)));
          visibility *= .51 + .49 * smoothstep(0.,.12,length(max(pole,0.)));
          // Warm diffuse bounce confined to the cladding under the canopy.
          // Preserve contact shadows and the material's own colour variation.
          float below = ${3.285 + CANOPY_RISE} - wall.y;
          float wash = smoothstep(0., .24, below) * (1. - smoothstep(.32, 1.1, below));
          float spill = 0.;
          ${DOWNLIGHTS.map(({ x }) => `spill += exp(-1.35 * pow(abs(wall.x - (${x})), 2.));`).join('\n')}
          reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.48, .30, .115)
            * uWallDaylight * wash * (.72 + .28 * spill);
          reflectedLight.indirectDiffuse *= visibility;
          reflectedLight.indirectSpecular *= visibility;
          `);
      };
      return m;
    }),
    [kit, mats, wallDaylight],
  );


  const lowerMetal = useMemo(() => {
    const m = kit.keep(new THREE.MeshStandardMaterial({
      color: '#c7b49e', vertexColors: true, roughness: .64, metalness: .09,
    }));
    m.onBeforeCompile = ribMats[0].onBeforeCompile;
    return m;
  }, [kit, ribMats]);

  return (
    <group>
      {/* Facade */}
      {FACADE.map(({ x, y }, i) => (
        <Box key={i} size={[x[1] - x[0], y[1] - y[0], 0.3]} mat={ribMats[i]} position={[(x[0] + x[1]) / 2, (y[0] + y[1]) / 2, -0.15]} />
      ))}
      <FoldedCladding lower={lowerMetal} />
      <FoldedCladding />
      {/* Roof-edge cap over the single-storey facade. */}
      <Box size={[BUILDING_WIDTH, 0.13, CAP_FRONT - CAP_BACK]} mat={mats.charcoal} position={[0, FACADE_HEIGHT + 0.065, (CAP_FRONT + CAP_BACK) / 2]} />

      {/* Door frame (the leaf is <EntranceDoor/>) */}
      <Box size={[STOREFRONT.frameWidth, STOREFRONT.top, 0.13]} mat={mats.blackSatin} position={[STOREFRONT.left, STOREFRONT.top / 2, STOREFRONT.frameZ]} />
      {/* Shared door/window jamb is supplied by StorefrontGlazing. */}
      <Box size={[STOREFRONT.doorWindowJoin - STOREFRONT.left, STOREFRONT.frameWidth, 0.13]} mat={mats.blackSatin} position={[(STOREFRONT.left + STOREFRONT.doorWindowJoin) / 2, STOREFRONT.top - STOREFRONT.frameWidth / 2, STOREFRONT.frameZ]} />
      <Box size={[1.2, 0.015, 0.3]} mat={mats.brushed} position={[-1.8, 0.008, -0.15]} />

      <Instances geometry={geo.box} material={mats.ribEdge} items={trim} />
      <StorefrontGlazing />

      {/* Projecting blade sign at the entrance. */}
      <Box size={[BLADE_SIGN.width, BLADE_SIGN.height, BLADE_SIGN.depth]} mat={mats.bladeHousing} position={[BLADE_SIGN.x, BLADE_SIGN.y, BLADE_SIGN.z]} />
      <mesh geometry={geo.plane} material={mats.bladeFace} position={[BLADE_SIGN.x - BLADE_SIGN.width / 2 - 0.001, BLADE_SIGN.y, BLADE_SIGN.z]} rotation={[0, -Math.PI / 2, 0]} scale={[BLADE_SIGN.depth, BLADE_SIGN.height, 1]} receiveShadow />
      {/* Mounting plates and standoffs bridge the gap between the cladding and blade box. */}
      {[-0.21, 0.21].map(offset => <group key={offset} position={[BLADE_SIGN.x, BLADE_SIGN.y + offset, 0]}>
        <Box size={[0.12, 0.08, 0.035]} mat={mats.bladeHousing} position={[0, 0, 0.025]} />
        <Box size={[0.075, 0.045, BLADE_SIGN.z - BLADE_SIGN.depth / 2 + 0.02]} mat={mats.bladeHousing} position={[0, 0, (BLADE_SIGN.z - BLADE_SIGN.depth / 2) / 2]} />
      </group>)}

      {/* Thin shared canopy with close-spaced longitudinal ribs and inset practicals. */}
      <Box size={[BUILDING_WIDTH, 0.085, 2.35]} mat={mats.charcoal} position={[0, 3.38 + CANOPY_RISE, 1.12]} />
      <Instances geometry={geo.box} material={mats.blackSatin} items={SLATS} />
      <Box size={[BUILDING_WIDTH, 0.23, 0.09]} mat={mats.blackMatte} position={[0, 3.325 + CANOPY_RISE, 2.29]} />
      {/* Continuous wall-side flashing closes the exposed rib ends. */}
      <Box size={[BUILDING_WIDTH, 0.095, 0.09]} mat={mats.blackMatte} position={[0, 3.285 + CANOPY_RISE, 0.035]} />
      {DOWNLIGHTS.map(({x, y, z}) => <group key={x} position={[x, y, z]}>
        <Cyl r={0.075} h={0.035} mat={mats.blackSatin} />
        <Cyl r={0.052} h={0.008} mat={mats.bulbWarm} position={[0,-0.02,0]} cast={false} />
      </group>)}
      {/* APR2026 shows dark framing and reflective panels directly behind the letters.
          The extent outside the main opening is unknown. */}
      <group name="StorefrontSign" position={[MAIN_SIGN.x, 0, 0]}>
        <Box size={[5.12, .69, .10]} mat={mats.blackSatin} position={[0, 3.99, 2.16]} />
        <Instances geometry={geo.plane} material={mats.upperGlass} cast={false}
          items={[-1.89, -.63, .63, 1.89].map(dx => [[dx, 3.99, 2.212], [1.21, .59, 1]])} />
        {/* Narrow rail behind the lower lettering, supported from the fascia. */}
        <Box size={[2.39, 0.13, 0.07]} mat={mats.blackSatin} position={[0, 3.275, FASCIA_FRONT - .035]} />
        <Instances geometry={geo.box} material={mats.blackSatin} items={[-1.09, 0, 1.09].map(offset => [[offset, 3.39, 2.305], [0.045, 0.15, 0.055]])} />
        <mesh geometry={logo.geometry} material={logo.material} position={[0, MAIN_SIGN.y, MAIN_SIGN.z]} scale={MAIN_SIGN.scale} castShadow receiveShadow />
        <mesh geometry={geo.plane} material={mats.signGlow} position={[0, MAIN_SIGN.y, MAIN_SIGN.z + SIGN_CAP / 1829 * MAIN_SIGN.scale + 0.004]} scale={[MAIN_SIGN.scale * 512 / 400, MAIN_SIGN.scale * 256 / 400, 1]} renderOrder={2} />
      </group>

      <BarberPole />

      <ContactBlob position={[TROUGH_CENTER, 0, 0.32]} size={[TROUGH_WIDTH + 1.35, 1.53]} />
      <ContactBlob position={[ENTRANCE_CACTUS.x, 0, ENTRANCE_CACTUS.z]} size={[.94, .94]} />
      <ExteriorVegetation />
      <JunctionShade />

      {/* Narrow raised concrete pedestrian apron, with uninterrupted threshold. */}
      <mesh geometry={geo.plane} material={mats.pavement} position={[0, 0, 1.7]} rotation={[-Math.PI / 2, 0, 0]} scale={[BUILDING_WIDTH, 3.4, 1]} receiveShadow />
      <mesh geometry={geo.kerb} material={mats.kerb} position={[0, -0.08, 3.4925]} castShadow receiveShadow />
      <mesh geometry={geo.plane} material={mats.asphalt} position={[0, -0.16, 15]} rotation={[-Math.PI / 2, 0, 0]} scale={[60, 23, 1]} receiveShadow />
      <Box size={[1.12, 0.014, 0.56]} mat={mats.blackMatte} position={[-1.8, 0.008, 0.38]} />

      {/* Unbranded neighboring units with neutral glazing. */}
      <Instances geometry={geo.box} material={mats.blackSatin} items={NEIGHBOR_FRAMES} />
      <Instances geometry={geo.plane} material={mats.neighborGlass} items={NEIGHBOR_PANES} cast={false} />
      {NEIGHBORS.map(({left, right, doorOnRight}) => (
        <group key={left} position={[doorOnRight ? right - DOOR_WIDTH : left, STOREFRONT.bottom, DOOR_HINGE_Z]}>
          <DoorFrame width={DOOR_WIDTH} />
          <Box size={[DOOR_WIDTH, .015, .3]} mat={mats.brushed} position={[DOOR_WIDTH / 2, .008, -.15 - DOOR_HINGE_Z]} />
        </group>
      ))}
    </group>
  );
}
