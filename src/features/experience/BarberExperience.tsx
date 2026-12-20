import { Component, lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useLang } from '@/shared/i18n/LangContext';
import { getLenis } from '@/shared/lib/motion';
import { IconArrow } from '@/shared/components/Icons';
import { Wordmark } from '@/shared/components/Wordmark';
import { isPortrait, isSmallDevice } from './capability';
import { SECTION_PROGRESS, TRACK_VH, clamp01 } from './config/sceneTimeline';
import { ExperienceOverlay } from './ExperienceOverlay';
import { jumpTo, progress, resetProgress, setJumpHandler, setProgress } from './progress';

const SAVE_KEY = 'hook.xp.progress';
let restoredThisLoad = false;
const ExperienceCanvas = lazy(() => import('./world/World'));
/** Dev-only inspector; the import is dropped from production builds. */
const DevPanel = import.meta.env.DEV ? lazy(() => import('./DevPanel')) : null;
const EnvironmentPanel = import.meta.env.DEV ? lazy(() => import('./environment/EnvironmentPanel')) : null;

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
export function BarberExperience({ section, onFail, onInView }: { section: string | null; onFail: () => void; onInView?: (inView: boolean) => void }) {
  const { t } = useLang();
  const track = useRef<HTMLElement>(null);
  const [active, setActive] = useState(true);
  const [ready, setReady] = useState(false);
  const [mobile] = useState(() => isSmallDevice() || isPortrait());

  // Track length follows the viewport shape (portrait phones get a little more scroll per scene).
  const [portraitTrack, setPortraitTrack] = useState(() => isPortrait());
  useEffect(() => {
    const on = () => setPortraitTrack(isPortrait());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  // the track height changed: recompute progress against the new length
  useEffect(() => { window.dispatchEvent(new Event('scroll')); }, [portraitTrack]);

  const onInViewRef = useRef(onInView);
  onInViewRef.current = onInView;

  // ScrollController: scroll position → progress. Lenis writes native scroll on its own frame
  // loop, so listening to `scroll` keeps one authoritative value with no extra smoothing or loop.
  useEffect(() => {
    let wasActive = true;
    const update = () => {
      const el = track.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const max = r.height - window.innerHeight;
      setProgress(clamp01(max > 0 ? -r.top / max : 0));
      const inView = r.bottom > 0 && r.top < window.innerHeight;
      progress.inView = inView;
      if (inView !== wasActive) { wasActive = inView; setActive(inView); onInViewRef.current?.(inView); }
    };
    resetProgress();
    update();
    // Refreshing midway: React commits after the browser's own scroll restoration, so restore
    // the walkthrough position ourselves (only on an actual reload of this page).
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    const saved = Number(sessionStorage.getItem(SAVE_KEY));
    if (!restoredThisLoad && nav?.type === 'reload' && saved > 0.001) requestAnimationFrame(() => jumpTo(saved, true));
    restoredThisLoad = true; // the navigation type stays 'reload' for the whole document; restore once
    let saveTimer = 0;
    const save = () => {
      if (saveTimer) return;
      saveTimer = window.setTimeout(() => { saveTimer = 0; try { sessionStorage.setItem(SAVE_KEY, String(progress.value)); } catch { /* ignore */ } }, 400);
    };
    window.addEventListener('scroll', save, { passive: true });
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    setJumpHandler((p, instant) => {
      const el = track.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const y = window.scrollY + r.top + clamp01(p) * (r.height - window.innerHeight);
      const lenis = getLenis();
      const dist = Math.abs(y - window.scrollY);
      if (instant) { lenis ? lenis.scrollTo(y, { immediate: true }) : window.scrollTo(0, y); update(); return; }
      if (lenis) lenis.scrollTo(y, { duration: Math.min(3.2, 1.0 + dist / 3500) });
      else window.scrollTo({ top: y, behavior: 'smooth' });
    });
    return () => {
      window.removeEventListener('scroll', save);
      clearTimeout(saveTimer);
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      setJumpHandler(null);
    };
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
      style={{ height: `${portraitTrack ? TRACK_VH.mobile : TRACK_VH.desktop}vh` }}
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
        {DevPanel && <Suspense fallback={null}><DevPanel /></Suspense>}
        {EnvironmentPanel && <Suspense fallback={null}><EnvironmentPanel /></Suspense>}
      </div>
    </section>
  );
}
