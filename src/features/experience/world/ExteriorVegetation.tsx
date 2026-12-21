import { useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { V3 } from '../config/cameraPath';
import { useKit } from './kit';
import { Instances } from './parts';
import { TROUGH_WIDTH, TROUGH_CENTER, STOREFRONT, ENTRANCE_CACTUS } from './storefrontLayout';

type Placement = [V3, V3, number?];

const TROUGH_DEPTH = 0.42;
const TROUGH_Z = 0.32;
const TROUGH_HEIGHT = 0.42;
const SOIL_Y = 0.385;
const SEGMENTS = 4;
const segmentWidth = TROUGH_WIDTH / SEGMENTS - 0.009;

function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/** APR2026, EX17: rooted, gently curved sword leaf with a rounded cross section. */
function leafGeometry(bend: number) {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const rows = 7;
  const sides = 6;
  for (let row = 0; row <= rows; row++) {
    // Drop a redundant ring near the rooted, nearly straight base; retain all other silhouette samples.
    const t = row === 0 ? 0 : (row + 1) / 8;
    const taper = Math.pow(Math.max(0, 1 - Math.pow(t, 3.6)), 0.76);
    const width = Math.max(0.0009, (0.035 + 0.028 * Math.sin(t * Math.PI * 0.84)) * taper);
    const thickness = Math.max(0.0005, 0.0048 * Math.sqrt(taper));
    const centerZ = bend * Math.pow(t, 1.45);
    const twist = (0.32 + bend) * Math.sin(t * 2.6);
    for (let side = 0; side <= sides; side++) {
      const angle = side / sides * Math.PI * 2;
      const across = Math.cos(angle);
      const x = width * across;
      const z = thickness * Math.sin(angle) - 0.011 * across * across * taper;
      positions.push(x * Math.cos(twist) + z * Math.sin(twist), t, centerZ + z * Math.cos(twist) - x * Math.sin(twist));
      uvs.push((across + 1) / 2, t);
      if (row < rows && side < sides) {
        const a = row * (sides + 1) + side;
        const b = a + sides + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function colorTexture(width: number, height: number, paint: (u: number, v: number) => [number, number, number]) {
  const pixels = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = paint(x / (width - 1), y / (height - 1));
      const i = (y * width + x) * 4;
      pixels[i] = THREE.MathUtils.clamp(r, 0, 255);
      pixels[i + 1] = THREE.MathUtils.clamp(g, 0, 255);
      pixels[i + 2] = THREE.MathUtils.clamp(b, 0, 255);
      pixels[i + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(pixels, width, height);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Original procedural variegation: irregular, soft bands with olive-green, pale yellow and silver tones. */
function leafTexture() {
  const rng = random(193);
  return colorTexture(64, 128, (u, v) => {
    const edge = Math.abs(u - 0.5) * 2;
    const waviness = Math.sin(u * 10 + v * 9) * 0.8 + Math.sin(u * 28 - v * 18) * 0.24;
    const band = Math.sin(v * 68 + waviness) * 0.6 + Math.sin(v * 109 + u * 11) * 0.20;
    const grain = (rng() - 0.5) * 10;
    const margin = THREE.MathUtils.smoothstep(edge + Math.sin(v * 38) * 0.055, 0.72, 0.96);
    const base = 0.38 + 0.62 * THREE.MathUtils.smoothstep(v, 0, 0.65);
    const midrib = Math.exp(-(((u - 0.5) * 18) ** 2)) * 8;
    const muted = 9 * Math.sin(v * 19 + u * 12);
    return [
      ((84 + band * 16 + grain + muted + midrib) * (1 - margin) + 213 * margin) * base,
      ((105 + band * 16 + grain + muted + midrib) * (1 - margin) + 185 * margin) * base,
      ((69 + band * 12 + grain + muted) * (1 - margin) + 81 * margin) * base,
    ];
  });
}

function leafPlacements() {
  const rng = random(814);
  const upright: Placement[] = [];
  const curved: Placement[] = [];
  // Dense overlapping rosettes, staggered front-to-back. Keep every root inside its trough.
  for (let segment = 0; segment < SEGMENTS; segment++) {
    const start = TROUGH_CENTER - TROUGH_WIDTH / 2 + segment * TROUGH_WIDTH / SEGMENTS;
    for (let cluster = 0; cluster < 4; cluster++) {
      const centerX = start + (cluster + 0.5) * (TROUGH_WIDTH / SEGMENTS / 4) + (rng() - 0.5) * 0.035;
      const centerZ = TROUGH_Z + (cluster % 2 === 0 ? -0.048 : 0.055) + (rng() - 0.5) * 0.06;
      const phase = rng() * Math.PI * 2;
      const count = cluster % 2 === 0 ? 8 : 9;
      const heightBias = 0.71 + rng() * 0.39;
      for (let i = 0; i < count; i++) {
        const azimuth = phase + i * 2.4 + (rng() - 0.5) * 0.68;
        const entrySide = segment === 0 && cluster < 2;
        // Keep the outer tips of the entrance-side rosettes away from the animated leaf.
        const angle = entrySide && Math.sin(azimuth) < 0 ? -azimuth : azimuth;
        const inner = i < 3;
        const offset = 0.015 + rng() * (inner ? 0.035 : 0.085);
        const p: V3 = [
          THREE.MathUtils.clamp(centerX + Math.sin(angle) * offset, start + 0.055, start + TROUGH_WIDTH / SEGMENTS - 0.055),
          SOIL_Y - 0.012,
          THREE.MathUtils.clamp(centerZ + Math.cos(angle) * offset, TROUGH_Z - 0.145, TROUGH_Z + 0.145),
        ];
        const h = (inner ? 0.53 + rng() * 0.43 : 0.24 + rng() * 0.45) * heightBias;
        const scale: V3 = [0.83 + rng() * 0.54, h, inner ? 0.75 + rng() * 0.37 : 0.40 + rng() * 0.38];
        if (entrySide) {
          p[0] = Math.max(p[0], STOREFRONT.doorWindowJoin + 0.42);
          scale[0] = Math.min(scale[0], 0.7);
          scale[2] = Math.min(scale[2], 0.85);
        }
        (inner ? upright : curved).push([p, scale, angle]);
      }
    }
  }
  return { upright, curved };
}

const foliage = leafPlacements();

function SnakePlantTroughs() {
  const kit = useKit();
  const { mats, geo } = kit;
  const leaves = useMemo(() => {
    const material = kit.keep(mats.plantSway.clone());
    // Material.clone does not carry onBeforeCompile. Reuse the existing weather-driven sway.
    material.onBeforeCompile = mats.plantSway.onBeforeCompile;
    material.customProgramCacheKey = mats.plantSway.customProgramCacheKey;
    material.color.set('#ffffff');
    material.map = kit.keep(leafTexture());
    material.roughness = 0.56;
    return {
      material,
      upright: kit.keep(leafGeometry(0.19)),
      curved: kit.keep(leafGeometry(0.49)),
    };
  }, [kit, mats.plantSway]);

  const walls = useMemo(() => {
    const black: Placement[] = [];
    const soil: Placement[] = [];
    const thickness = 0.026;
    for (let i = 0; i < SEGMENTS; i++) {
      const x = TROUGH_CENTER - TROUGH_WIDTH / 2 + TROUGH_WIDTH / SEGMENTS * (i + 0.5);
      // Continuous, matte low troughs with real narrow seams rather than one solid box.
      black.push(
        [[x, TROUGH_HEIGHT / 2, TROUGH_Z - (TROUGH_DEPTH - thickness) / 2], [segmentWidth, TROUGH_HEIGHT, thickness]],
        [[x, TROUGH_HEIGHT / 2, TROUGH_Z + (TROUGH_DEPTH - thickness) / 2], [segmentWidth, TROUGH_HEIGHT, thickness]],
        [[x - (segmentWidth - thickness) / 2, TROUGH_HEIGHT / 2, TROUGH_Z], [thickness, TROUGH_HEIGHT, TROUGH_DEPTH - 2 * thickness]],
        [[x + (segmentWidth - thickness) / 2, TROUGH_HEIGHT / 2, TROUGH_Z], [thickness, TROUGH_HEIGHT, TROUGH_DEPTH - 2 * thickness]],
      );
      soil.push([[x, SOIL_Y, TROUGH_Z], [segmentWidth - 2 * thickness, 1, TROUGH_DEPTH - 2 * thickness]]);
    }
    // The trough wall fully encloses the soil sides; only its upper surface is visible.
    const soilGeometry = kit.keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
    const rng = random(401);
    const soilMap = kit.keep(colorTexture(64, 64, () => {
      const grain = rng() * 30;
      return [30 + grain, 24 + grain * 0.8, 17 + grain * 0.55];
    }));
    const soilMaterial = kit.keep(new THREE.MeshStandardMaterial({ map: soilMap, roughness: 1 }));
    return { black, soil, soilGeometry, soilMaterial };
  }, [kit]);

  return (
    <group>
      <Instances geometry={geo.box} material={mats.blackMatte} items={walls.black} />
      <Instances geometry={walls.soilGeometry} material={walls.soilMaterial} items={walls.soil} />
      <Instances geometry={leaves.upright} material={leaves.material} items={foliage.upright} />
      <Instances geometry={leaves.curved} material={leaves.material} items={foliage.curved} />
    </group>
  );
}

/** Continuous, curved cactus arm. Thick ribbed base stays embedded in its parent. */
function cactusBranch(points: V3[], radius: number, phase: number) {
  const path = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const rows = 12;
  const sides = 20;
  for (let row = 0; row <= rows; row++) {
    // More samples across the rounded tip, without increasing branch density.
    const t = row <= 8 ? 0.88 * row / 8 : 0.88 + 0.12 * (row - 8) / 4;
    const center = path.getPoint(t);
    const tangent = path.getTangent(t).normalize();
    const normal = tangent.clone().cross(new THREE.Vector3(0, 0, 1)).normalize();
    const binormal = normal.clone().cross(tangent).normalize();
    const envelope = t < 0.88 ? 0.84 + 0.16 * Math.sin(t * Math.PI) : Math.sqrt(Math.max(0.0001, 1 - ((t - 0.88) / 0.12) ** 2));
    for (let side = 0; side <= sides; side++) {
      const u = side / sides;
      const angle = u * Math.PI * 2;
      const rib = 0.82 + 0.18 * Math.cos(angle * 5 + phase);
      const r = envelope * radius * rib * (1 + 0.045 * Math.sin(angle * 3 + t * 13 + phase));
      const position = center.clone().addScaledVector(normal, Math.cos(angle) * r).addScaledVector(binormal, Math.sin(angle) * r);
      positions.push(position.x, position.y, position.z);
      uvs.push(u + phase / (Math.PI * 10), t);
      if (row < rows && side < sides) {
        const a = row * (sides + 1) + side;
        const b = a + sides + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function cactusTexture() {
  const rng = random(849);
  const texture = colorTexture(96, 128, (u, v) => {
    const rib = Math.cos(u * Math.PI * 10);
    const ridge = Math.max(0, rib);
    const grain = (rng() - 0.5) * 12 + 8 * Math.sin(u * 45 + v * 22);
    const areole = Math.pow(ridge, 16) * Math.pow(Math.max(0, Math.cos(v * Math.PI * 32 + u * 4)), 20);
    const base = 0.8 + 0.2 * THREE.MathUtils.smoothstep(v, 0, 0.3);
    return [
      (59 + 13 * ridge + grain + areole * 66) * base,
      (85 + 17 * ridge + grain + areole * 54) * base,
      (42 + 9 * ridge + grain + areole * 38) * base,
    ];
  });
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

/** Terracotta throwing lines, pale mineral patches and warm burnt-orange color, from the APR2026 pot. */
function terracottaTexture() {
  const rng = random(557);
  const texture = colorTexture(96, 128, (u, v) => {
    const mineral = Math.sin(u * 13 + Math.sin(v * 9) * 1.5) * 6 + Math.sin(u * 29 - v * 13) * 4;
    const lines = Math.sin(v * 155 + 0.25 * Math.sin(u * 22)) * 2.2 + Math.sin(v * 28) * 6;
    const grain = (rng() - 0.5) * 13;
    const dark = 18 * (1 - THREE.MathUtils.smoothstep(v, 0.025, 0.19));
    const variation = mineral + lines + grain - dark;
    return [170 + variation, 101 + variation, 59 + variation * 0.8];
  });
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

function EntranceCactus() {
  const kit = useKit();
  const { mats } = kit;
  const { pot, cactus, soil, material, potMaterial } = useMemo(() => {
    const branches = [
      cactusBranch([[0, 0.51, 0], [-0.008, 0.79, 0.006], [0.009, 1.04, -0.012], [0.001, 1.22, -0.007]], 0.073, 0.25),
      cactusBranch([[-0.013, 0.57, 0.015], [-0.10, 0.69, 0.026], [-0.165, 0.88, 0.031], [-0.183, 1.01, 0.027]], 0.044, 1.1),
      cactusBranch([[0.015, 0.62, -0.015], [0.076, 0.73, -0.032], [0.14, 0.91, -0.048], [0.18, 1.12, -0.042]], 0.042, 2.4),
      cactusBranch([[-0.006, 0.57, 0.013], [0.046, 0.68, 0.075], [0.072, 0.79, 0.128], [0.115, 0.9, 0.139]], 0.038, 3.6),
      cactusBranch([[-0.008, 0.83, -0.009], [-0.065, 0.87, -0.045], [-0.096, 1.02, -0.068], [-0.085, 1.19, -0.072]], 0.035, 4.2),
    ];
    // Same vertex attributes and triangles, submitted once for the visible cactus and its shadow.
    const cactus = kit.keep(mergeGeometries(branches));
    branches.forEach(branch => branch.dispose());
    return {
      cactus,
      pot: kit.keep(new THREE.LatheGeometry([
        new THREE.Vector2(0.13, 0),
        new THREE.Vector2(0.15, 0.014),
        new THREE.Vector2(0.158, 0.07),
        new THREE.Vector2(0.168, 0.49),
        new THREE.Vector2(0.18, 0.51),
        new THREE.Vector2(0.181, 0.55),
        new THREE.Vector2(0.177, 0.56),
        new THREE.Vector2(0.163, 0.56),
        new THREE.Vector2(0.157, 0.51),
        new THREE.Vector2(0.14, 0.06),
      ], 24)),
      soil: kit.keep(new THREE.CircleGeometry(0.164, 32).rotateX(-Math.PI / 2)),
      material: kit.keep(new THREE.MeshStandardMaterial({ map: kit.keep(cactusTexture()), roughness: 0.70 })),
      potMaterial: kit.keep(new THREE.MeshStandardMaterial({ map: kit.keep(terracottaTexture()), roughness: 0.88 })),
    };
  }, [kit]);

  return (
    <group position={[ENTRANCE_CACTUS.x, 0, ENTRANCE_CACTUS.z]}>
      <mesh geometry={pot} material={potMaterial} castShadow receiveShadow />
      <mesh geometry={soil} position={[0, 0.5225, 0]} material={mats.soil} castShadow />
      <mesh geometry={cactus} material={material} castShadow />
    </group>
  );
}

/** Evidence references APR2026, HRES01 and component requirements EX16?EX18. */
export function ExteriorVegetation() {
  return (
    <>
      <SnakePlantTroughs />
      <EntranceCactus />
    </>
  );
}
