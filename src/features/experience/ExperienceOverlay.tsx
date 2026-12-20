import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AsciiReveal } from 'ascii-reveal';
import interiorImg from '@/assets/images/interior.webp';
import outsideImg from '@/assets/images/outsideshop.webp';
import { MAPS_DIRECTIONS_URL, SHOP } from '@/shared/config/shop';
import { useLang } from '@/shared/i18n/LangContext';
import { useNow } from '@/shared/lib/useNow';
import { fmtTime } from '@/shared/lib/time';
import { IconArrow, IconPin, IconStar } from '@/shared/components/Icons';
import { Wordmark } from '@/shared/components/Wordmark';
import { OVERLAYS, SCENES, fade } from './config/sceneTimeline';
import type { Fade } from './config/sceneTimeline';
import { jumpTo, onProgress } from './progress';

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


const intro = (el: HTMLElement, f: number) => {
  // the headline drifts forward and dissolves into the street as the camera moves in
  el.style.transform = `translate3d(0, ${(-(1 - f) * 40).toFixed(1)}px, 0) scale(${(1 + (1 - f) * 0.18).toFixed(3)})`;
  el.style.filter = f < 0.999 ? `blur(${((1 - f) * 8).toFixed(1)}px)` : '';
};
const mirrorIn = (el: HTMLElement, f: number) => { el.style.transform = `scale(${(0.96 + 0.04 * f).toFixed(3)})`; };
const lift = (el: HTMLElement, f: number) => { el.style.transform = `translate3d(0, ${((1 - f) * 22).toFixed(1)}px, 0)`; };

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
  const { t, lang } = useLang();
  const now = useNow();
  const open = now.minutes >= SHOP.openMin && now.minutes < SHOP.closeMin;
  const status = open
    ? t('openNow', { time: fmtTime(SHOP.closeMin) })
    : now.minutes < SHOP.openMin ? t('closedToday', { time: fmtTime(SHOP.openMin) }) : t('closedTomorrow', { time: fmtTime(SHOP.openMin) });


  return (
    <div className="xp-overlay">
      {/* 01 — outside */}
      <Scene range={OVERLAYS.intro} className="xp-intro" onFrame={intro}>
        <AsciiReveal as="div" className="xp-intro__inner" preset="decode" duration="cinematic">
          <h1 className="xp-intro__title"><Wordmark size="xl" /></h1>
          <p className="xp-intro__tag">{t('tagline')}</p>
          <ul className="xp-facts">
            <li><span className={`status-dot ${open ? 'is-open' : ''}`} aria-hidden="true" />{status}</li>
            <li><IconStar className="hero__star" />{t('rating', { rating: SHOP.rating.toFixed(1), n: SHOP.reviewCount })}</li>
          </ul>
        </AsciiReveal>
      </Scene>
      <Scene range={OVERLAYS.hint} className="xp-hint">
        <span>{t('expScroll')}</span>
        <span className="xp-hint__line" aria-hidden="true" />
      </Scene>

      {/* 03 — welcome inside */}
      <Scene range={OVERLAYS.takeSeat} className="xp-seat" onFrame={lift}>
        <h2 className="xp-display">{t('expTakeSeat')}</h2>
        <p className="xp-lead">{t('expNextLook')}</p>
      </Scene>

      {/* 04 services: the price list is on the tablet in the 3D scene */}

      {/* 05 — the About content sits inside the mirror glass */}
      <Scene range={OVERLAYS.mirror} className="xp-mirror" onFrame={mirrorIn}>
        <div className="xp-mirror__frame">
          <div className="xp-mirror__copy">
            <p className="xp-eyebrow">{t('aboutEyebrow')}</p>
            <h2 className="xp-mirror__title">{t('aboutTitle')}</h2>
            <p className="xp-mirror__lead">{t('aboutLead')}</p>
            <dl className="xp-mirror__stats">
              <div><dt>{t('statRating')}</dt><dd><IconStar className="xp-mirror__star" />{SHOP.rating.toFixed(1)}</dd></div>
              <div><dt>{t('statChairs')}</dt><dd>{SHOP.stationIds.length}</dd></div>
              <div><dt>{t('statDays')}</dt><dd>7</dd></div>
            </dl>
            <div className="xp-actions">
              <a className="btn btn--inverse btn--shine" href="#/book">{t('ctaBookNow')} <IconArrow className="btn__icon" /></a>
              <a className="xp-link" href="#/about">{t('navAbout')} <IconArrow className="btn__icon" /></a>
            </div>
          </div>
          <div className="xp-mirror__photos">
            <figure className="xp-mirror__photo xp-mirror__photo--a"><img src={outsideImg} alt={t('altOutside')} loading="lazy" /></figure>
            <figure className="xp-mirror__photo xp-mirror__photo--b"><img src={interiorImg} alt={t('altInside')} loading="lazy" /></figure>
          </div>
        </div>
      </Scene>

      {/* 06 — reception */}
      <Scene range={OVERLAYS.reception} className="xp-reception" onFrame={lift}>
        <h2 className="xp-display">{t('expChairWaiting')}</h2>
        <p className="xp-lead">{t('expChairLead')}</p>
        <div className="xp-actions">
          <a className="btn btn--inverse btn--shine" href="#/book">{t('ctaBookNow')} <IconArrow className="btn__icon" /></a>
          <a className="btn btn--outline-inverse" href={SHOP.lineUrl} target="_blank" rel="noopener noreferrer">{t('ctaLine')}</a>
        </div>
      </Scene>

      {/* 07 — final: visit */}
      <Scene range={OVERLAYS.final} className="xp-final" onFrame={lift}>
        <p className="xp-eyebrow">{t('visitEyebrow')}</p>
        <h2 className="xp-final__title">{t('visitTitle')}</h2>
        <dl className="xp-final__grid">
          <div><dt>{t('vHours')}</dt><dd>{t('hoursEveryDay', { open: fmtTime(SHOP.openMin), close: fmtTime(SHOP.closeMin) })}</dd></div>
          <div><dt>{t('vAddress')}</dt><dd><address>{lang === 'th' ? SHOP.addressTh : SHOP.addressEn}</address></dd></div>
          <div><dt>{t('vPhone')}</dt><dd><a href={`tel:${SHOP.phoneTel}`}>{SHOP.phoneDisplay}</a></dd></div>
          <div><dt>{t('vLine')}</dt><dd><a href={SHOP.lineUrl} target="_blank" rel="noopener noreferrer">{SHOP.lineHandle}</a></dd></div>
        </dl>
        <div className="xp-actions">
          <a className="btn btn--inverse btn--shine" href="#/book">{t('ctaBookNow')} <IconArrow className="btn__icon" /></a>
          <a className="btn btn--outline-inverse" href={MAPS_DIRECTIONS_URL} target="_blank" rel="noopener noreferrer"><IconPin className="btn__icon" /> {t('directions')}</a>
        </div>
      </Scene>

      <Rail />
    </div>
  );
}
