import { useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useKit } from '../world/kit';
import { createSkyMaterial, syncSky } from './DynamicSky';
import { DynamicSky } from './DynamicSky';
import { ExteriorLights } from './ExteriorLights';
import { chase, createState, lightVector, solveEnvironment, sunVector } from './environmentModel';
import { env, envUniforms, overrides, resetOverrides, setOverrides, type Quality } from './envStore';
import { getWeather, WEATHER_REFRESH_MS } from './weatherService';
import { WeatherEffects } from './WeatherEffects';

/**
 * The single owner of the environment. Every second it works out the target look from Bangkok time, solar
 * position, live weather and any dev overrides; every frame it eases the shared `env` state toward that
 * target with a clamped delta time (so nothing jumps after a hidden tab or a slow frame). Lighting, sky,
 * rain, materials and signage all read `env`; nothing here causes a React re-render except a quality change.
 */
export function EnvironmentController({ mobile }: { mobile: boolean }) {
  const [quality, setQuality] = useState<Quality>(mobile ? 'medium' : 'high');
  const target = useRef(createState());
  const acc = useRef(99);
  const first = useRef(true);
  const perf = useRef({ t: 0, n: 0, bad: 0, tier: 0 });

  useEffect(() => {
    env.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__env = { env, overrides, setOverrides, resetOverrides, snap: () => { env.snap = true; } };
    let stop = false;
    const ctl = new AbortController();
    const pull = async () => {
      const w = await getWeather(ctl.signal);
      if (stop) return;
      if (w && !env.weather && w.rain > 0.05 && env.wetness < 0.5) env.wetness = 0.85; // already raining when the page opens
      env.weather = w;
      acc.current = 99; // re-solve now
    };
    void pull();
    const id = window.setInterval(pull, WEATHER_REFRESH_MS);
    return () => { stop = true; ctl.abort(); window.clearInterval(id); delete document.documentElement.dataset.xpTone; };
  }, []);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    env.time += dt;

    // Quality: manual override, else device class, stepping down if frames are consistently slow.
    const p = perf.current;
    p.t += dt; p.n++;
    if (p.t > 2) {
      const fps = p.n / p.t;
      p.bad = fps < 38 ? p.bad + 1 : 0;
      if (p.bad >= 2 && p.tier < 2) { p.tier++; p.bad = 0; }
      p.t = 0; p.n = 0;
    }
    const base: Quality = mobile ? 'medium' : 'high';
    const order: Quality[] = ['high', 'medium', 'low'];
    const auto = order[Math.min(2, order.indexOf(base) + p.tier)];
    const q = overrides.quality === 'auto' ? auto : overrides.quality;
    if (q !== env.quality) { env.quality = q; setQuality(q); }

    if (env.snap) acc.current = 99;
    acc.current += dt;
    if (acc.current >= 1) {
      acc.current = 0;
      const r = solveEnvironment(target.current, new Date(), env.weather, overrides);
      env.sunElevation = r.elevation;
      env.label = r.label;
      sunVector(env.sunDir, r.elevation, r.phi);
      lightVector(env.lightDir, r.elevation, r.phi);
    }
    chase(env.state, target.current, dt, first.current || env.snap ? 1000 : 0.9);
    first.current = false;
    if (env.snap) { env.snap = false; env.wetness = overrides.wet ?? (env.state.rain > 0.04 ? 1 : env.wetness); }

    // Clouds drift with the wind, independent of scroll; frozen for reduced motion.
    if (!env.reducedMotion) {
      const v = (0.012 + 0.03 * env.state.wind) * overrides.cloudSpeed;
      env.drift.x += v * dt; env.drift.y += v * 0.3 * dt;
    }

    // Ground wetness builds quickly under rain and fades over minutes.
    if (overrides.wet !== null) env.wetness = overrides.wet;
    else {
      const wetTarget = env.state.rain > 0.04 ? 1 : 0;
      env.wetness += (wetTarget - env.wetness) * (1 - Math.exp(-dt / (wetTarget > env.wetness ? 30 : 240)));
    }
    // Hero copy ink follows how bright the street is (with hysteresis so it never flickers).
    const bright = env.state.hemiIntensity * 0.6 + env.state.sunIntensity * 0.12 - env.state.signGlow * 0.15;
    const root = document.documentElement;
    const dark = root.dataset.xpTone === 'dark';
    if (!dark && bright < 0.38) root.dataset.xpTone = 'dark';
    else if (dark && bright > 0.4) delete root.dataset.xpTone;
    envUniforms.uTime.value = env.time;
    envUniforms.uWind.value = env.state.wind;
    envUniforms.uWet.value = env.wetness;
  });

  return (
    <>
      <DynamicSky quality={quality} />
      <WeatherEffects quality={quality} />
      <ExteriorLights mobile={mobile} />
      <SkyReflections mobile={mobile} />
    </>
  );
}

const UPPER_GLASS_DAY = new THREE.Color('#71818a');
const UPPER_GLASS_NIGHT = new THREE.Color('#29323b');
const NEIGHBOR_GLASS_DAY = new THREE.Color('#9babb0');
const NEIGHBOR_GLASS_NIGHT = new THREE.Color('#626769');

/**
 * Sky-coloured reflections for the shop glass and wet paving. A tiny cloudless sky dome is rendered to a
 * PMREM cube only when the look has actually changed (and at most every few seconds), never per frame.
 */
function SkyReflections({ mobile }: { mobile: boolean }) {
  const gl = useThree((s) => s.gl);
  const { mats } = useKit();
  const last = useRef({ sig: '', at: -99, preset: overrides.preset });
  const rig = useRef<{ pmrem: THREE.PMREMGenerator; scene: THREE.Scene; mat: THREE.ShaderMaterial; rt: THREE.WebGLRenderTarget | null } | null>(null);

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const mat = createSkyMaterial(false);
    const scene = new THREE.Scene();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 14), mat);
    dome.scale.setScalar(50); dome.frustumCulled = false;
    scene.add(dome);
    rig.current = { pmrem, scene, mat, rt: null };
    last.current = { sig: '', at: -99, preset: overrides.preset };
    return () => {
      const r = rig.current;
      if (!r) return;
      for (const m of [mats.glass, mats.upperGlass, mats.neighborGlass, mats.pavement, mats.asphalt, mats.kerb]) { m.envMap = null; m.needsUpdate = true; }
      r.rt?.dispose(); r.pmrem.dispose(); dome.geometry.dispose(); mat.dispose();
      rig.current = null;
    };
  }, [gl, mats]);

  useFrame(() => {
    const r = rig.current;
    if (!r) return;
    const s = env.state;
    const colorKey = (color: THREE.Color) => [color.r, color.g, color.b].map(v => Math.round(v * 32)).join(',');
    const sig = `${colorKey(s.skyZenith)}|${colorKey(s.skyHorizon)}|${colorKey(s.skyGround)}|${Math.round(env.sunElevation / 5)}|${Math.round(s.cloudCover * 4)}`;
    const L = last.current;
    if (sig !== L.sig && (env.time - L.at > 15 || !r.rt || L.preset !== overrides.preset)) {
      L.sig = sig; L.at = env.time; L.preset = overrides.preset;
      syncSky(r.mat);
      r.mat.uniforms.uSunDisk.value = 0;
      const rt = r.pmrem.fromScene(r.scene, 0, 0.1, 100, { size: mobile ? 64 : 128 });
      r.rt?.dispose();
      r.rt = rt;
      for (const m of [mats.glass, mats.upperGlass, mats.neighborGlass, mats.pavement, mats.asphalt, mats.kerb]) { if (m.envMap !== rt.texture) { m.envMap = rt.texture; m.needsUpdate = true; } }
    }
    // Reflection strength follows the look: stronger when the ground is wet.
    const wet = env.wetness;
    const night = env.state.signGlow;
    mats.upperGlass.color.lerpColors(UPPER_GLASS_DAY, UPPER_GLASS_NIGHT, night);
    mats.neighborGlass.color.lerpColors(NEIGHBOR_GLASS_DAY, NEIGHBOR_GLASS_NIGHT, night);
    mats.glass.envMapIntensity = 0.55 + env.state.envIntensity * 1.2;
    mats.upperGlass.envMapIntensity = 0.35 + env.state.envIntensity * 0.75 - night * 0.12;
    mats.neighborGlass.envMapIntensity = mats.upperGlass.envMapIntensity;

    const street = 1 - THREE.MathUtils.smoothstep(env.sunDir.y, -.25, -.07);
    mats.asphalt.userData.streetFill.setRGB(.38, .49, .69).multiplyScalar(street);
    mats.pavement.userData.streetFill.setRGB(.075, .105, .17).multiplyScalar(street);
    mats.kerb.userData.streetFill.setRGB(.055, .077, .12).multiplyScalar(street);
    mats.pavement.envMapIntensity = 0.05 + wet * 0.95;
    mats.asphalt.envMapIntensity = 0.05 + wet * 0.95;
    mats.kerb.envMapIntensity = 0.05 + wet * 0.5;
  });
  return null;
}
