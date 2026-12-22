import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { SHOP } from '@/shared/config/shop';
import { useLang } from '@/shared/i18n/LangContext';
import { useNow } from '@/shared/lib/useNow';
import { fmtTime } from '@/shared/lib/time';
import { IconStar } from '@/shared/components/Icons';
import { OVERLAYS, SCENES, fade } from './config/sceneTimeline';
import type { Fade } from './config/sceneTimeline';
import { jumpTo, onProgress } from './progress';
import { ServiceCatalogue } from './ServiceCatalogue';
import { IconArrow } from '@/shared/components/Icons';

/** Fades an overlay block in and out with scroll progress (no React re-renders). */
function Scene({ range, className, children, onFrame, label }: { range: Fade; className: string; children: ReactNode; onFrame?: (el: HTMLElement, f: number) => void; label?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let last = -1;
    return onProgress((p) => {
      const el = ref.current;
      if (!el) return;
      const f = Math.round(fade(p, range) * 1000) / 1000;
      if (f === last) return; // nothing to write
      last = f;
      el.style.opacity = String(f);
      el.style.visibility = f < 0.01 ? 'hidden' : 'visible';
      // only interactive once clearly readable; hidden copies never catch clicks or focus
      el.style.pointerEvents = f > 0.6 ? 'auto' : 'none';
      el.inert = f < 0.6;
      onFrame?.(el, f);
    });
  }, [range, onFrame]);
  return <div ref={ref} className={`xp-scene ${className}`} aria-label={label} role={label ? 'group' : undefined}>{children}</div>;
}


/** The catalogue is presented like a printed menu: it rises, settles and straightens as it fades in. */
const menu = (el: HTMLElement, f: number) => {
  const k = 1 - f;
  el.style.setProperty('--menu-y', `${(k * 32).toFixed(1)}px`);
  el.style.setProperty('--menu-s', (1 - k * 0.03).toFixed(4));
  el.style.setProperty('--menu-r', `${(k * 5).toFixed(2)}deg`);
};

/** Final shot: lines reveal one after another once the camera has arrived; the stage hides its own Book now button meanwhile. */
const greeting = (el: HTMLElement, f: number) => {
  const on = f > 0.5;
  el.classList.toggle('is-in', on);
  const stage = el.closest<HTMLElement>('.xp-stage');
  if (stage) stage.dataset.greet = f > 0.15 ? 'on' : 'off';
};

function Greeting() {
  const { t } = useLang();
  return (
    <div className="greet">
      <p className="greet__eyebrow g1">{t('greetEyebrow')}</p>
      <h2 className="greet__title">
        <span className="greet__line g2">{t('greetL1')}</span>
        <span className="greet__line g3">{t('greetL2')}</span>
      </h2>
      <p className="greet__sub g4">{t('greetSub')}</p>
      {/* the draft chosen in the catalogue is kept in storage; #/book picks it up (and routes via login when needed) */}
      <a href="#/book" className="greet__cta g4">{t('greetCta')} <IconArrow className="btn__icon greet__arrow" /></a>
    </div>
  );
}

const intro = (el: HTMLElement, f: number) => {
  // the headline drifts forward and dissolves into the street as the camera moves in
  el.style.transform = `translate3d(0, ${(-(1 - f) * 40).toFixed(1)}px, 0) scale(${(1 + (1 - f) * 0.18).toFixed(3)})`;
  el.style.filter = f < 0.999 ? `blur(${((1 - f) * 8).toFixed(1)}px)` : '';
};

/** Thin progress rail with scene markers; markers fly the camera to their scene. */
function Rail() {
  const { t } = useLang();
  const fill = useRef<HTMLSpanElement>(null);
  const [active, setActive] = useState(0);
  useEffect(() => onProgress((p) => {
    if (fill.current) fill.current.style.transform = `scaleY(${p.toFixed(4)})`;
    let a = 0;
    SCENES.forEach((s, i) => { if (p >= s.at - 0.04) a = i; });
    setActive((c) => (c === a ? c : a));
  }), []);
  return (
    <nav className="xp-rail" aria-label={t('expProgress')}>
      <span className="xp-rail__track"><span ref={fill} className="xp-rail__fill" /></span>
      <ol>
        {SCENES.map((s, i) => (
          <li key={s.key} style={{ top: `${s.at * 100}%` }}>
            <button type="button" className={i === active ? 'is-on' : ''} onClick={() => jumpTo(s.at)} aria-current={i === active ? 'step' : undefined}>
              <span className="xp-rail__label">{t(s.key)}</span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}


export function ExperienceOverlay() {
  const { t } = useLang();
  const now = useNow();
  const open = now.minutes >= SHOP.openMin && now.minutes < SHOP.closeMin;
  const status = open
    ? t('openNow', { time: fmtTime(SHOP.closeMin) })
    : now.minutes < SHOP.openMin ? t('closedToday', { time: fmtTime(SHOP.openMin) }) : t('closedTomorrow', { time: fmtTime(SHOP.openMin) });


  return (
    <div className="xp-overlay">
      {/* 01 — outside */}
      <Scene range={OVERLAYS.intro} className="xp-intro" onFrame={intro}>
        <div className="xp-intro__inner">
          <h1 className="xp-intro__title">HOOK MENCLUB</h1>
          <p className="xp-intro__tag">{t('tagline')}</p>
          <ul className="xp-facts">
            <li><span className={`status-dot ${open ? 'is-open' : ''}`} aria-hidden="true" />{status}</li>
            <li><IconStar className="hero__star" />{t('rating', { rating: SHOP.rating.toFixed(1), n: SHOP.reviewCount })}</li>
          </ul>
        </div>
      </Scene>
      <Scene range={OVERLAYS.hint} className="xp-hint">
        <span>{t('expScroll')}</span>
        <span className="xp-hint__line" aria-hidden="true" />
      </Scene>

      {/* 02 — inside: what would you like? */}
      <Scene range={OVERLAYS.catalogue} className="xp-menu" onFrame={menu} label={t('servicesTitle')}>
        <ServiceCatalogue />
      </Scene>

      {/* 03 — the chair: welcome */}
      <Scene range={OVERLAYS.greeting} className="xp-greet" onFrame={greeting} label={t('greetEyebrow')}>
        <Greeting />
      </Scene>

      <Rail />
    </div>
  );
}
