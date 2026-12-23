import { useCallback, useLayoutEffect, useRef } from 'react';
import { useLang } from '@/shared/i18n/LangContext';
import { getLenis } from '@/shared/lib/motion';
import { LOGO_IN_STAGE, LoadingScissors, ScissorsLogo } from './ScissorsLogo';
import type { ScissorsLogoHandle } from './ScissorsLogo';
import { T, TOTAL, easeInOut, scene } from './introTimeline';
import './brandIntro.css';

/** Handle on the clock (exposed as window.__intro in development only, for frame-accurate QA). */
export interface IntroController {
  getT(): number;
  setT(t: number): void;
  isPaused(): boolean;
  setPaused(p: boolean): void;
  getSpeed(): number;
  setSpeed(s: number): void;
  replay(): void;
  /** Dev: stop waiting for the app and run the handover. */
  forceReveal(): void;
}

const MAX_WAIT_MS = 9000;     // upper bound for the loading snips
const HARD_LIMIT_MS = 20000;  // absolute ceiling: the visitor is never stuck on black

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));

/**
 * Full-screen brand intro: barber scissors become the HOOK MENCLUB logo, then the logo flies onto the real
 * header logo (FLIP) while the black lifts off the page.
 *
 * During loading, the two halves cut on compositor layers. The next open pose
 * hands off to the original timeline after the first usable frame.
 */
export function BrandIntro({ appReady, onDone }: { appReady: boolean; onDone: () => void }) {
  const { t: tr } = useLang();
  const rootEl = useRef<HTMLDivElement>(null);
  const bgEl = useRef<HTMLDivElement>(null);
  const stageEl = useRef<HTMLDivElement>(null);
  const logo = useRef<ScissorsLogoHandle>(null);

  // everything the loop reads lives in refs so the effect below runs exactly once per mount
  const ready = useRef(appReady);
  ready.current = appReady;
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const clock = useRef({ t: 0, paused: false, speed: 1, forced: false, done: false, leaving: false, flip: null as null | FlipPlan });
  const control = useRef<IntroController | null>(null);

  const finish = useCallback((fade: boolean) => {
    const c = clock.current;
    if (c.done) return;
    c.done = true;
    if (fade && rootEl.current) {
      rootEl.current.classList.add('is-leaving');
      document.documentElement.dataset.intro = 'reveal';
      window.setTimeout(() => onDoneRef.current(), 420);
    } else onDoneRef.current();
  }, []);

  // Layout effect on purpose: its cleanup runs in the SAME commit that removes the overlay, i.e. before paint, so the
  // animated logo disappears and the real header logo appears in one rendering update (no one-frame gap).
  useLayoutEffect(() => {
    const html = document.documentElement;
    html.dataset.intro = 'playing';
    html.removeAttribute('data-intro-pre');
    const lenis = getLenis();
    lenis?.stop();

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const c = clock.current;
    const started = performance.now();
    let last = started;
    let raf = 0;
    let staticSince = 0;

    c.done = false;
    c.leaving = false;
    c.flip = null;

    const stage = stageEl.current!;
    let released = false;
    const releaseScene = () => {
      if (released) return;
      released = true;
      window.dispatchEvent(new Event('hook:logo-settled'));
    };
    const apply = () => {
      const t = c.t;
      const frame = scene(t);
      logo.current?.render(frame);

      if (t > T.reveal[0]) {
        c.flip = planFlip(stage, rootEl.current ?? document.documentElement); // re-measured every frame: header position/size can change while it plays
        if (html.dataset.intro !== 'reveal') html.dataset.intro = 'reveal';
        const k = easeInOut(seg(t, T.reveal[0] + 0.04, TOTAL));
        if (c.flip) {
          const f = c.flip;
          stage.style.transformOrigin = `${f.ox}px ${f.oy}px`;
          stage.style.transform = `translate(${f.tx * k}px, ${f.ty * k}px) scale(${1 + (f.scale - 1) * k})`;
          stage.style.opacity = '';
        } else stage.style.opacity = String(1 - k); // no header logo found: just dissolve
        if (bgEl.current) bgEl.current.style.opacity = String(1 - easeInOut(seg(t, T.reveal[0] + 0.1, TOTAL - 0.05)));
      } else {
        c.flip = null;
        stage.style.transform = '';
        stage.style.opacity = '';
        if (bgEl.current) bgEl.current.style.opacity = '';
        if (html.dataset.intro !== 'playing') html.dataset.intro = 'playing';
      }
    };

    if (import.meta.env.DEV) {
      // dev only: ?introT=2.1 freezes the timeline at that second (reproducible QA frames)
      const q = new URLSearchParams(window.location.search).get('introT');
      if (q !== null && !Number.isNaN(Number(q))) { c.t = Number(q); c.paused = true; }
    }

    if (reduced) {
      // calm alternative: the finished logo fades in, then the page is revealed
      c.t = T.settled + 0.2;
      rootEl.current?.classList.add('is-static');
      apply();
      staticSince = started;
    }

    const cutting = !reduced && !c.paused;
    stage.classList.toggle('is-cutting', cutting);
    const halves = cutting ? Array.from(stage.querySelectorAll('.bi__half'), (half, index) =>
      half.animate([
        { transform: 'rotate(0deg)', easing: 'ease-in-out' },
        { transform: 'rotate(' + (index ? -14 : 14) + 'deg)', offset: .42, easing: 'ease-in-out' },
        { transform: 'rotate(0deg)' },
      ], { duration: 420, iterations: Infinity })) : [];
    let loading = cutting;
    let finishingCut = false;
    const endCuts = () => {
      loading = false;
      stage.classList.remove('is-cutting');
      halves.forEach(a => a.cancel());
    };

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (c.done) return;
      const dt = Math.min(0.05, (now - last) / 1000); // a throttled/background tab can never fast-forward the animation
      last = now;
      const waited = now - started;

      const appOk = ready.current || c.forced || waited > MAX_WAIT_MS;
      if (waited > HARD_LIMIT_MS) { finish(true); return; }

      if (reduced) {
        if (appOk && now - staticSince > 700) finish(true);
        return;
      }

      if (loading) {
        if (!c.paused && !c.forced) {
          if (!appOk) return;
          // Finish the current cut before the blades turn into the K.
          if (!finishingCut) {
            const cycle = halves[0].effect?.getComputedTiming().currentIteration ?? 0;
            halves.forEach(a => a.effect?.updateTiming({ iterations: cycle + 1 }));
            finishingCut = true;
          }
          if (halves[0].playState !== 'finished') return;
          c.t = T.snip[0];
        }
        endCuts();
      } else if (!c.paused) c.t += dt * c.speed;
      if (c.t >= T.settled) releaseScene();
      apply();
      if (c.t >= TOTAL && !c.paused) finish(false);
    };
    apply();
    raf = requestAnimationFrame((n) => { last = n; tick(n); });

    const onResize = () => { if (c.t > T.reveal[0]) { c.flip = null; apply(); } };
    window.addEventListener('resize', onResize);
    // Safety net that does not depend on animation frames (a stalled/throttled frame loop can never trap the visitor)
    const hardStop = window.setTimeout(() => finish(true), HARD_LIMIT_MS);

    control.current = {
      getT: () => c.t,
      setT: (t) => { c.t = Math.max(0, Math.min(TOTAL, t)); c.done = false; apply(); },
      isPaused: () => c.paused,
      setPaused: (p) => { c.paused = p; },
      getSpeed: () => c.speed,
      setSpeed: (s) => { c.speed = s; },
      replay: () => { c.t = 0; c.paused = false; c.forced = false; c.done = false; c.flip = null; rootEl.current?.classList.remove('is-leaving'); apply(); },
      forceReveal: () => { c.forced = true; if (c.t < T.holdEnd) c.t = T.holdEnd; },
    };

    if (import.meta.env.DEV) (window as unknown as { __intro?: IntroController }).__intro = control.current!;

    return () => {
      endCuts();
      cancelAnimationFrame(raf);
      window.clearTimeout(hardStop);
      window.removeEventListener('resize', onResize);
      lenis?.start();
      html.removeAttribute('data-intro');
      queueMicrotask(() => { if (!html.dataset.intro) releaseScene(); });
      stage.style.transform = '';
    };
  }, [finish]);

  return (
    <div ref={rootEl} className="bi" role="dialog" aria-modal="true" aria-label="HOOK MENCLUB">
      <div ref={bgEl} className="bi__bg" />
      <div ref={stageEl} className="bi__stage">
        <ScissorsLogo ref={logo} />
        <LoadingScissors />
      </div>
      <button type="button" className="bi__skip" aria-label={tr('introSkip')} onClick={() => finish(true)} />
    </div>
  );
}

// ---------------------------------------------------------------- FLIP handover
interface FlipPlan { tx: number; ty: number; scale: number; ox: number; oy: number }

/**
 * Where the finished logo must travel: measured from the real header logo (never hard-coded), so it lands
 * exactly on it at any viewport size. The stage is centred in the viewport, so its untransformed box is
 * known from layout sizes alone.
 */
function planFlip(stage: HTMLElement, root: HTMLElement): FlipPlan | null {
  const target = document.querySelector<HTMLElement>('.site-header__brand .wordmark');
  const dest = target?.getBoundingClientRect();
  // (the <img> is height:auto, so before it decodes only its width and centre line are reliable)
  if (!dest || dest.width < 8) return null;
  const sw = stage.offsetWidth, sh = stage.offsetHeight;
  // The stage is centred in the overlay, so measure the OVERLAY (a fixed inset:0 box = the exact layout viewport).
  // documentElement.clientWidth / innerHeight are not the same thing: with scroll locked and the scrollbar gutter
  // reserved they include the gutter, which used to put the landing spot half a gutter (7.5px) off the real logo.
  const sx = (root.clientWidth - sw) / 2, sy = (root.clientHeight - sh) / 2;
  const lw = LOGO_IN_STAGE.w * sw, lh = LOGO_IN_STAGE.h * sh;
  const lx = sx + LOGO_IN_STAGE.x * sw, ly = sy + LOGO_IN_STAGE.y * sh;
  const lcx = lx + lw / 2, lcy = ly + lh / 2;
  return {
    ox: lcx - sx, oy: lcy - sy,
    tx: dest.left + dest.width / 2 - lcx, ty: dest.top + dest.height / 2 - lcy,
    scale: dest.width / lw,
  };
}
