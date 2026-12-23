import { setAppReady } from '@/features/brandIntro';
import { Services } from '@/features/website/Services';
import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useLang } from '@/shared/i18n/LangContext';
import { isPortrait, isSmallDevice } from './capability';
import { MENU_VIEW, SHOP_ENTRY, TRACK_VH, clamp01, menuTourProgress, seatLanding } from './config/sceneTimeline';
import { ServiceBand, ShopFront } from './ExperienceOverlay';
import { progress, resetProgress, setJumpHandler, setProgress } from './progress';

const loadWorld = () => import('./world/World');
const ExperienceCanvas = lazy(loadWorld);
/** Dev-only inspector; the import is dropped from production builds. */
const DevPanel = import.meta.env.DEV ? lazy(() => import('./DevPanel')) : null;
const EnvironmentPanel = import.meta.env.DEV && new URLSearchParams(location.search).has('env') ? lazy(() => import('./environment/EnvironmentPanel')) : null;

class GLBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}


/** Only the camera travel adds scroll length. A tall catalogue keeps its natural
 * document height so the last row and booking link can scroll past the navbar. */
export function BarberExperience({ onFail }: { onFail: () => void }) {
  const { t } = useLang();
  const track = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const play = useRef<() => void>(() => {});
  const enter = useCallback(() => play.current(), []);
  const [active, setActive] = useState(true);
  const [sceneReady, setSceneReady] = useState(false);
  useEffect(() => { if (sceneReady) setAppReady(true); }, [sceneReady]);
  const [mobile] = useState(() => isSmallDevice() || isPortrait());

  useEffect(() => {
    const el = track.current!;
    const screen = stage.current!;
    const services = document.getElementById('services')!;
    let touring: 'cue' | 'landing' | null = null;
    let forwardUntil = 0;
    let entering = false;
    let wheelTailUntil = 0;
    let tourFrame = 0;
    let distance = 1;
    let target = 0;
    let velocity = 0;
    let frame = 0;
    let last = 0;
    let rate = 22;
    let wheelUntil = 0;
    const settle = (now: number) => {
      frame = 0;
      if (touring) return;
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
      last = now;
      // Exact critically damped response. Retain velocity across successive ticks.
      const offset = progress.value - target;
      const decay = Math.exp(-rate * dt);
      const drift = (velocity + rate * offset) * dt;
      velocity = (velocity - rate * drift) * decay;
      const remaining = (offset + drift) * decay;
      const done = Math.abs(remaining) < 0.00005 && Math.abs(velocity) < 0.002;
      setProgress(done ? target : clamp01(target + remaining));
      if (entering && progress.value >= SHOP_ENTRY) {
        startTour('landing');
        return;
      }
      if (done) velocity = 0;
      else frame = requestAnimationFrame(settle);
    };
    const snap = (p: number) => {
      cancelAnimationFrame(frame);
      frame = velocity = 0;
      setProgress(target = p);
    };

    const update = () => {
      const rect = el.getBoundingClientRect();
      // Wake the renderer just before the chair re-enters the viewport. On
      // phones the catalogue continues well below the actual canvas.
      const visible = screen.getBoundingClientRect().top > -innerHeight - 160 && rect.top < innerHeight;
      if (visible !== progress.inView) progress.inView = visible;
      setActive(visible && !document.hidden);
      if (touring) return;
      // Browsers round scrollTo to device pixels, including on fractional DPR.
      const next = -rect.top >= distance - 1 ? MENU_VIEW : MENU_VIEW * clamp01(-rect.top / distance);
      // Arm only on a forward gesture. Scroll restoration, links, layout
      // changes and returning from the footer must never initiate a tour.
      if (next < target) entering = false;
      if (next > target && next >= SHOP_ENTRY && performance.now() < forwardUntil) entering = true;
      if (entering && -rect.top > distance + 1) {
        window.scrollTo({ top: scrollY + rect.top + distance, behavior: 'instant' });
      }
      if (next === target) return;
      if ((next - target) * velocity < 0) velocity = 0;
      const delta = Math.abs(next - progress.value) * distance / MENU_VIEW;
      rate = performance.now() < wheelUntil ? 8 + 14 * clamp01((delta - 120) / 360) : 22;
      target = next;
      if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(settle);
      }
    };
    const measure = () => {
      distance = Math.max(1, el.offsetHeight - screen.offsetHeight);
      update();
    };
    const cancel = () => {
      entering = false;
      forwardUntil = wheelTailUntil = 0;
      if (!touring) return;
      cancelAnimationFrame(tourFrame);
      // A fast flick can put the scrollbar ahead of the camera. On reversal
      // return control at the frame the visitor actually sees.
      if (touring === 'landing') {
        window.scrollTo({ top: scrollY + el.getBoundingClientRect().top + distance * progress.value / MENU_VIEW, behavior: 'instant' });
      }
      touring = null;
      snap(progress.value);
      update();
    };
    const go = (p: number, instant = false) => {
      cancel();
      const top = window.scrollY + el.getBoundingClientRect().top + clamp01(p / MENU_VIEW) * distance;
      window.scrollTo({ top, behavior: instant ? 'instant' : 'smooth' });
      if (instant) snap(Math.min(MENU_VIEW, clamp01(p)));
    };
    const prices = (event: Event) => {
      event.preventDefault();
      go(MENU_VIEW, true);
      document.getElementById('services-title')?.focus({ preventScroll: true });
    };
    // A scroll hands off at the doorway with its current velocity. The
    // explicit "Scroll to enter" button still plays the complete path.
    const startTour = (mode: 'cue' | 'landing') => {
      entering = false;
      touring = mode;
      const from = progress.value;
      const speed = Math.max(0, velocity);
      const initialScroll = clamp01(-el.getBoundingClientRect().top / distance);
      const start = performance.now();
      const tick = (now: number) => {
        const elapsed = Math.max(0, now - start);
        const p = mode === 'landing' ? seatLanding(elapsed, from, speed) : menuTourProgress(elapsed, from);
        // Keep the native scrollbar moving forward even when a large wheel
        // delta has already reached the end of the sticky section.
        const fraction = mode === 'landing' && from < MENU_VIEW
          ? initialScroll + (1 - initialScroll) * (p - from) / (MENU_VIEW - from)
          : p / MENU_VIEW;
        const top = scrollY + el.getBoundingClientRect().top + distance * fraction;
        window.scrollTo({ top, behavior: 'instant' });
        snap(p);
        if (p < MENU_VIEW) tourFrame = requestAnimationFrame(tick);
        else {
          touring = null;
          wheelTailUntil = wheelUntil;
          if (mode === 'cue') document.getElementById('services-title')?.focus({ preventScroll: true });
        }
      };
      tourFrame = requestAnimationFrame(tick);
    };
    play.current = () => {
      if (touring) return;
      if (!screen.querySelector('canvas') || screen.classList.contains('xp-stage--pending')) go(MENU_VIEW, true);
      else startTour('cue');
    };

    // Absorb only the tail of the incoming gesture. Backwards input releases
    // immediately, and the next gesture can scroll straight past the menu.
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey || !event.deltaY) return;
      const now = performance.now();
      // The road strip is a shortcut both on click and on a downward wheel.
      // Once the visitor reaches prices, the next gesture continues to Location.
      if (event.deltaY > 0 && event.cancelable && target < MENU_VIEW &&
          event.target instanceof Element && event.target.closest('.xp-road')) {
        event.preventDefault();
        go(MENU_VIEW, true);
        wheelTailUntil = now + 140;
        return;
      }
      if (event.deltaY > 0 && (touring === 'landing' || now < wheelTailUntil)) {
        if (event.cancelable) event.preventDefault();
      } else {
        if (event.deltaY < 0 || touring === 'cue') cancel();
        if (event.deltaY > 0) {
          forwardUntil = now + 200;
          // A single large wheel delta can paint the white contact section
          // before the scroll listener has a chance to land at the chair.
          const remaining = distance + el.getBoundingClientRect().top;
          const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
          if (event.cancelable && remaining > 1 && event.deltaY * units > remaining) {
            event.preventDefault();
            window.scrollBy({ top: remaining, behavior: 'instant' });
          }
        }
      }
      wheelUntil = now + 140;
    };
    let touchY = 0;
    const touch = (event: TouchEvent) => {
      wheelUntil = 0;
      touchY = event.touches[0].clientY;
    };
    const swipe = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      const y = event.touches[0].clientY;
      if (y < touchY) forwardUntil = performance.now() + 1200;
      else if (y > touchY) cancel();
      touchY = y;
    };
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === ' ' && event.target instanceof HTMLElement && event.target.closest('button, input, textarea, select')) return;
      const down = event.key === 'ArrowDown' || event.key === 'PageDown' || (event.key === ' ' && !event.shiftKey);
      if (down && touring === 'landing') {
        event.preventDefault();
        return;
      }
      cancel();
      if (down) forwardUntil = performance.now() + 600;
    };
    resetProgress();
    measure();
    snap(target);
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(screen);
    setJumpHandler(go);
    services.addEventListener('hook:show-prices', prices);
    const inputs = ['pointerdown', 'hashchange'] as const;
    inputs.forEach(type => window.addEventListener(type, cancel, { passive: true }));
    window.addEventListener('wheel', wheel, { passive: false, capture: true });
    window.addEventListener('keydown', key);
    window.addEventListener('touchmove', swipe, { passive: true });
    window.addEventListener('touchstart', touch, { passive: true });
    window.addEventListener('scroll', update, { passive: true });
    document.addEventListener('visibilitychange', update);
    return () => {
      observer.disconnect();
      setJumpHandler(null);
      services.removeEventListener('hook:show-prices', prices);
      inputs.forEach(type => window.removeEventListener(type, cancel));
      cancelAnimationFrame(tourFrame);
      cancelAnimationFrame(frame);
      window.removeEventListener('wheel', wheel, true);
      window.removeEventListener('keydown', key);
      window.removeEventListener('touchmove', swipe);
      window.removeEventListener('touchstart', touch);
      window.removeEventListener('scroll', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  const travel = MENU_VIEW * ((mobile ? TRACK_VH.mobile : TRACK_VH.desktop) - 100);
  return (
    <section ref={track} className="xp" aria-label={t('expWorldLabel')}>
      <div ref={stage} className={sceneReady ? 'xp-stage' : 'xp-stage xp-stage--pending'}>
        <div className="xp-canvas">
          <GLBoundary onError={onFail}>
            <Suspense fallback={null}>
              <ExperienceCanvas active={active} mobile={mobile} onReady={() => setSceneReady(true)} />
            </Suspense>
          </GLBoundary>
        </div>
        <ShopFront enter={enter} />
        <Services animated />
        <ServiceBand />
        {DevPanel && <Suspense fallback={null}><DevPanel /></Suspense>}
        {EnvironmentPanel && <Suspense fallback={null}><EnvironmentPanel /></Suspense>}
      </div>
      <div aria-hidden="true" style={{ height: travel + 'svh' }} />
    </section>
  );
}
