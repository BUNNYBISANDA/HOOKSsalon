import { useCallback, useLayoutEffect, useRef } from 'react';
import { useLang } from '@/shared/i18n/LangContext';
import { getLenis } from '@/shared/lib/motion';
import { LOGO_IN_STAGE, ScissorsLogo } from './ScissorsLogo';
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

const MAX_WAIT_MS = 9000;     // after the logo is complete, never wait longer than this for the app
const HARD_LIMIT_MS = 20000;  // absolute ceiling: the visitor is never stuck on black

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));

/**
 * Full-screen brand intro: barber scissors become the HOOK MENCLUB logo, then the logo flies onto the real
 * header logo (FLIP) while the black lifts off the page.
 *
 * Two independent conditions gate the handover — the animation reaching its hold (T.reveal[0]) and
 * `appReady` (first usable homepage / 3D frame). The page behind the overlay loads in parallel from the
 * moment this mounts. If the app is slow the finished logo just breathes; if it never reports, a timeout
 * reveals the page anyway.
 */
export function BrandIntro({ appReady, onDone }: { appReady: boolean; onDone: () => void }) {
  const { t: tr } = useLang();
  const rootEl = useRef<HTMLDivElement>(null);
  const bgEl = useRef<HTMLDivElement>(null);
  const stageEl = useRef<HTMLDivElement>(null);
  const logo = useRef<ScissorsLogoHandle>(null);
  const actionsEl = useRef<HTMLDivElement>(null);

  // everything the loop reads lives in refs so the effect below runs exactly once per mount
  const ready = useRef(appReady);
  ready.current = appReady;
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const clock = useRef({ t: 0, paused: false, speed: 1, hold: 0, forced: false, done: false, leaving: false, flip: null as null | FlipPlan });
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
    const apply = () => {
      const t = c.t;
      const frame = scene(t);
      logo.current?.render(frame);
      if (actionsEl.current) actionsEl.current.style.opacity = String(1 - seg(t, T.reveal[0], T.reveal[0] + 0.15));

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

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (c.done) return;
      const dt = Math.min(0.05, (now - last) / 1000); // a throttled/background tab can never fast-forward the animation
      last = now;
      const waited = now - started;

      const appOk = ready.current || c.forced || (waited > MAX_WAIT_MS + T.holdEnd * 1000);
      if (waited > HARD_LIMIT_MS) { finish(true); return; }

      if (reduced) {
        if (appOk && now - staticSince > 700) finish(true);
        return;
      }

      if (!c.paused) c.t += dt * c.speed;
      // complete logo, app not ready yet → hold, with an almost imperceptible breath
      const holding = !appOk && !c.paused && c.t >= T.holdEnd;
      if (holding) { c.t = T.holdEnd; c.hold += dt; }
      apply();
      if (holding) stage.style.transform = `scale(${1 + Math.sin(c.hold * 2.2) * 0.006})`;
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
      replay: () => { c.t = 0; c.hold = 0; c.paused = false; c.forced = false; c.done = false; c.flip = null; rootEl.current?.classList.remove('is-leaving'); apply(); },
      forceReveal: () => { c.forced = true; if (c.t < T.holdEnd) c.t = T.holdEnd; },
    };

    if (import.meta.env.DEV) (window as unknown as { __intro?: IntroController }).__intro = control.current!;

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(hardStop);
      window.removeEventListener('resize', onResize);
      lenis?.start();
      html.removeAttribute('data-intro');
      stage.style.transform = '';
    };
  }, [finish]);

  return (
    <div ref={rootEl} className="bi" role="dialog" aria-modal="true" aria-label="HOOK MENCLUB">
      <div ref={bgEl} className="bi__bg" />
      <div ref={stageEl} className="bi__stage">
        <ScissorsLogo ref={logo} />
      </div>
      <div ref={actionsEl} className="bi__actions">
        <button type="button" className="bi__btn" onClick={() => finish(true)}>{tr('introSkip')}</button>
        <a className="bi__btn" href="#/book" onClick={() => finish(false)}>{tr('ctaBookNow')}</a>
      </div>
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
