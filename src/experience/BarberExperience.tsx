import { Component, lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useLang } from '../i18n/LangContext';
import { getLenis } from '../lib/motion';
import { IconArrow } from '../public/Icons';
import { Wordmark } from '../public/Wordmark';
import { isPortrait, isSmallDevice } from './capability';
import { SECTION_PROGRESS, TRACK_VH, clamp01 } from './config/sceneTimeline';
import { ExperienceOverlay } from './ExperienceOverlay';
import { jumpTo, progress, publish, setJumpHandler } from './progress';

const ExperienceCanvas = lazy(() => import('./world/World'));

class GLBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

function LoadingScreen({ done }: { done: boolean }) {
  const { t } = useLang();
  return (
    <div className={`xp-loading ${done ? 'is-done' : ''}`} aria-hidden={done}>
      <Wordmark size="md" />
      <span className="xp-loading__bar"><span /></span>
      <p className="xp-loading__text" role="status">{t('expLoading')}</p>
    </div>
  );
}

/**
 * The cinematic homepage: a tall scroll track with a sticky full-screen stage. Scroll position →
 * progress (0..1) → camera, scene animation and HTML overlays. Long pages of scroll never block
 * booking: Book now and Skip are always on screen.
 */
export function BarberExperience({ section, onFail }: { section: string | null; onFail: () => void }) {
  const { t } = useLang();
  const track = useRef<HTMLElement>(null);
  const [active, setActive] = useState(true);
  const [ready, setReady] = useState(false);
  const [mobile] = useState(() => isSmallDevice() || isPortrait());

  // ScrollController: one rAF loop maps scroll → progress, damped for a little inertia.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let first = true;
    let wasActive = true;
    const loop = (now: number) => {
      const gap = (now - last) / 1000;
      const dt = Math.min(0.1, gap);
      last = now;
      // after a hidden/throttled tab, snap instead of easing for seconds
      if (gap > 0.25) first = true;
      const el = track.current;
      if (el) {
        const r = el.getBoundingClientRect();
        const max = r.height - window.innerHeight;
        progress.raw = clamp01(max > 0 ? -r.top / max : 0);
        progress.value = first ? progress.raw : progress.value + (progress.raw - progress.value) * (1 - Math.exp(-dt * 9));
        if (Math.abs(progress.raw - progress.value) < 1e-5) progress.value = progress.raw;
        first = false;
        const inView = r.bottom > 0 && r.top < window.innerHeight;
        progress.inView = inView;
        if (inView !== wasActive) { wasActive = inView; setActive(inView); }
        publish();
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    setJumpHandler((p) => {
      const el = track.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const y = window.scrollY + r.top + clamp01(p) * (r.height - window.innerHeight);
      const lenis = getLenis();
      const dist = Math.abs(y - window.scrollY);
      if (lenis) lenis.scrollTo(y, { duration: Math.min(3.6, 1.2 + dist / 3000) });
      else window.scrollTo({ top: y, behavior: 'smooth' });
    });
    return () => { cancelAnimationFrame(raf); setJumpHandler(null); };
  }, []);

  // Nav links (#/services, #/visit) move the camera to their scene.
  useEffect(() => {
    if (!section || !(section in SECTION_PROGRESS)) return;
    const id = setTimeout(() => jumpTo(SECTION_PROGRESS[section]), 120);
    return () => clearTimeout(id);
  }, [section]);

  return (
    <section
      ref={track}
      className="xp"
      style={{ height: `${mobile ? TRACK_VH.mobile : TRACK_VH.desktop}vh` }}
      aria-label={t('expWorldLabel')}
    >
      <div className="xp-stage">
        <div className="xp-canvas">
          <GLBoundary onError={onFail}>
            <Suspense fallback={null}>
              <ExperienceCanvas active={active} mobile={mobile} onReady={() => setReady(true)} />
            </Suspense>
          </GLBoundary>
        </div>
        <ExperienceOverlay />
        <div className="xp-persist">
          <button type="button" className="xp-skip" onClick={() => jumpTo(1)}>{t('expSkip')}</button>
          <a className="btn btn--inverse xp-book" href="#/book">{t('ctaBookNow')} <IconArrow className="btn__icon" /></a>
        </div>
        <LoadingScreen done={ready} />
      </div>
    </section>
  );
}
