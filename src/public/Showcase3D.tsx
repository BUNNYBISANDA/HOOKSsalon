import { Component, lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useLang } from '../i18n/LangContext';
import { Reveal } from './Reveal';

const Scene3D = lazy(() => import('./Scene3D'));

class Boundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

/** Interactive 3D stage: spinning pole, snipping scissors, comb. Drag to rotate; scrolls with the page. */
export function Showcase3D() {
  const { t } = useLang();
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false); // mount the heavy chunk only when approaching
  const [visible, setVisible] = useState(false); // run the render loop only while on screen
  const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setNear(true); setVisible(true); return; }
    const io = new IntersectionObserver(
      (entries) => { const e = entries[0]; if (e.isIntersecting) setNear(true); setVisible(e.isIntersecting); },
      { rootMargin: '300px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <section className="showcase on-dark" aria-labelledby="showcase-title">
      <div className="container showcase__head">
        <Reveal>
          <p className="eyebrow">{t('showEyebrow')}</p>
          <h2 id="showcase-title" className="showcase__title">{t('showTitle')}</h2>
          <p className="showcase__lead">{t('showLead')}</p>
        </Reveal>
      </div>
      <div ref={ref} className="showcase__stage">
        {near && (
          <Boundary fallback={<p className="showcase__fallback muted">{t('showFallback')}</p>}>
            <Suspense fallback={<p className="showcase__fallback">…</p>}>
              <Scene3D active={visible} reduced={reduced} />
            </Suspense>
          </Boundary>
        )}
        <p className="showcase__hint" aria-hidden="true">{t('showHint')}</p>
      </div>
    </section>
  );
}
