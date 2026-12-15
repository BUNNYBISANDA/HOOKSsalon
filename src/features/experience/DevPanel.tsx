import { useEffect, useRef, useState } from 'react';
import { useLang } from '@/shared/i18n/LangContext';
import { CAMERA_KEYS } from './config/cameraPath';
import { SCENES } from './config/sceneTimeline';
import { cameraState, debugFlags, rendererState } from './debug';
import { jumpTo, progress } from './progress';

/**
 * Development-only walkthrough inspector. Toggle with the ` (backquote) key.
 * Loaded through a DEV-guarded lazy import, so it is not part of production builds.
 * Console helpers: __xp.go(0.42), __xp.go(0.42, true) for an instant jump, __xp.play(i).
 */
export default function DevPanel() {
  const { lang, setLang } = useLang();
  const [open, setOpen] = useState(false);
  const [, tick] = useState(0);
  const [parallax, setParallax] = useState(debugFlags.parallax);
  const [pct, setPct] = useState('');
  const fps = useRef({ frames: 0, last: performance.now(), value: 0 });

  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__xp = {
      ...(w.__xp as object),
      go: (p: number, instant = false) => jumpTo(p, instant),
      play: (i: number) => { const a = CAMERA_KEYS[i], b = CAMERA_KEYS[i + 1]; if (!a || !b) return; jumpTo(a.at + (a.hold ?? 0), true); setTimeout(() => jumpTo(b.at), 120); },
      keys: CAMERA_KEYS.map((k, i) => ({ i, at: k.at, hold: k.hold ?? 0 })),
      flags: debugFlags,
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === '`') setOpen((o) => !o); };
    window.addEventListener('keydown', onKey);
    let raf = 0;
    const loop = (now: number) => {
      const f = fps.current;
      f.frames++;
      if (now - f.last > 500) { f.value = (f.frames * 1000) / (now - f.last); f.frames = 0; f.last = now; tick((n) => n + 1); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { window.removeEventListener('keydown', onKey); cancelAnimationFrame(raf); };
  }, []);

  if (!open) return null;
  const p = progress.value;
  let scene: string = SCENES[0].key;
  SCENES.forEach((s) => { if (p >= s.at - 0.04) scene = s.key; });
  let key = 0;
  CAMERA_KEYS.forEach((k, i) => { if (p >= k.at) key = i; });
  const info = rendererState.info;
  const v = (a: number[]) => a.map((x) => x.toFixed(2)).join(', ');
  return (
    <div className="xp-dev" role="region" aria-label="Walkthrough debug">
      <strong>walkthrough debug</strong> <span className="xp-dev__dim">(` to close)</span>
      <dl>
        <dt>progress</dt><dd>{(p * 100).toFixed(2)}% · key {key} · {scene}</dd>
        <dt>camera</dt><dd>{v(cameraState.pos)} · fov {cameraState.fov.toFixed(1)}</dd>
        <dt>target</dt><dd>{v(cameraState.target)}</dd>
        <dt>render</dt><dd>{info ? `${info.render.calls} calls · ${(info.render.triangles / 1000).toFixed(1)}k tris · ${info.memory.geometries} geo · ${info.memory.textures} tex · ${info.programs?.length ?? 0} programs` : '—'}</dd>
        <dt>fps</dt><dd>{fps.current.value.toFixed(0)} <span className="xp-dev__dim">(unreliable in background/automated tabs)</span></dd>
      </dl>
      <form onSubmit={(e) => { e.preventDefault(); const n = parseFloat(pct); if (!Number.isNaN(n)) jumpTo(n / 100, true); }}>
        <input value={pct} onChange={(e) => setPct(e.target.value)} placeholder="% (0–100)" aria-label="Jump to percent" />
        <button type="submit">go</button>
        <button type="button" onClick={() => jumpTo(CAMERA_KEYS[Math.max(0, key - 1)].at, true)}>◀ key</button>
        <button type="button" onClick={() => jumpTo(CAMERA_KEYS[Math.min(CAMERA_KEYS.length - 1, key + 1)].at, true)}>key ▶</button>
        <button type="button" onClick={() => { const a = CAMERA_KEYS[key]; const b = CAMERA_KEYS[key + 1]; if (b) { jumpTo(a.at + (a.hold ?? 0), true); setTimeout(() => jumpTo(b.at), 120); } }}>replay →</button>
      </form>
      <label><input type="checkbox" checked={parallax} onChange={(e) => { debugFlags.parallax = e.target.checked; setParallax(e.target.checked); }} /> mouse parallax</label>
      <button type="button" onClick={() => setLang(lang === 'th' ? 'en' : 'th')}>lang: {lang}</button>
    </div>
  );
}
