import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AsciiReveal } from 'ascii-reveal';
import interiorImg from '../../images/interior.webp';
import outsideImg from '../../images/outsideshop.webp';
import { MAPS_DIRECTIONS_URL, SHOP } from '../config/shop';
import { useLang } from '../i18n/LangContext';
import type { StringKey } from '../i18n/strings';
import { fmtPrice } from '../lib/format';
import { useConfig, useNow } from '../lib/hooks';
import { fmtTime } from '../lib/time';
import { IconArrow, IconPin, IconStar } from '../public/Icons';
import { Wordmark } from '../public/Wordmark';
import { OVERLAYS, SCENES, TOOL_FOCUS_RADIUS, TOOLS, fade } from './config/sceneTimeline';
import type { Fade, ToolId } from './config/sceneTimeline';
import { jumpTo, onProgress } from './progress';

/** Fades an overlay block in and out with scroll progress (no React re-renders). */
function Scene({ range, className, children, onFrame }: { range: Fade; className: string; children: ReactNode; onFrame?: (el: HTMLElement, f: number, p: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => onProgress((p) => {
    const el = ref.current;
    if (!el) return;
    const f = fade(p, range);
    el.style.opacity = f.toFixed(3);
    el.style.visibility = f < 0.01 ? 'hidden' : 'visible';
    el.style.pointerEvents = f > 0.6 ? 'auto' : 'none';
    onFrame?.(el, f, p);
  }), [range, onFrame]);
  return <div ref={ref} className={`xp-scene ${className}`}>{children}</div>;
}

const TOOL_LABEL: Record<ToolId, StringKey> = { scissors: 'toolScissors', clippers: 'toolClippers', razor: 'toolRazor', comb: 'toolComb' };

function useActiveTool() {
  const [idx, setIdx] = useState(0);
  useEffect(() => onProgress((p) => {
    let best = 0, d = Infinity;
    TOOLS.forEach((t, i) => { const di = Math.abs(p - t.at); if (di < d) { d = di; best = i; } });
    setIdx((cur) => (cur === best ? cur : best));
  }), []);
  return idx;
}

function ServicePanel() {
  const { t, serviceName, serviceNote } = useLang();
  const cfg = useConfig();
  const idx = useActiveTool();
  const tool = TOOLS[idx];
  const s = cfg?.services.find((x) => x.id === tool.serviceId);
  const note = s ? serviceNote(s) : undefined;
  const focusRef = useRef<HTMLDivElement>(null);
  useEffect(() => onProgress((p) => {
    // copy sharpens as its tool comes into focus
    const f = Math.max(0, 1 - Math.abs(p - tool.at) / (TOOL_FOCUS_RADIUS * 1.4));
    if (focusRef.current) focusRef.current.style.setProperty('--focus', f.toFixed(3));
  }), [tool.at]);
  return (
    <div className="xp-service" ref={focusRef} key={tool.id} aria-live="polite">
      <p className="xp-eyebrow">{t('expTools')} · <span className="xp-mono">{String(idx + 1).padStart(2, '0')} / {String(TOOLS.length).padStart(2, '0')}</span></p>
      <p className="xp-tool">{t(TOOL_LABEL[tool.id])}</p>
      {s ? (
        <>
          <h2 className="xp-service__name">{serviceName(s)}</h2>
          {note && <p className="xp-service__note">{note}</p>}
          <dl className="xp-service__meta">
            <div><dt>฿</dt><dd>{fmtPrice(s.price, s.plus)}</dd></div>
            <div><dt aria-label="duration">⏱</dt><dd>{t('durationApprox', { n: s.durationMin })}</dd></div>
          </dl>
          <div className="xp-actions">
            <a className="btn btn--inverse btn--shine" href={`#/book?service=${encodeURIComponent(s.id)}`}>
              {t('expBookService')} <IconArrow className="btn__icon" />
            </a>
            <a className="xp-link" href="#/book">{t('expAllServices')}</a>
          </div>
        </>
      ) : (
        <p className="xp-service__name">…</p>
      )}
      <ol className="xp-dots" aria-hidden="true">
        {TOOLS.map((x, i) => <li key={x.id} className={i === idx ? 'is-on' : ''} />)}
      </ol>
    </div>
  );
}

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

  const intro = (el: HTMLElement, f: number) => {
    // the headline drifts forward and dissolves into the street as the camera moves in
    el.style.transform = `translate3d(0, ${(-(1 - f) * 40).toFixed(1)}px, 0) scale(${(1 + (1 - f) * 0.18).toFixed(3)})`;
    el.style.filter = f < 0.999 ? `blur(${((1 - f) * 8).toFixed(1)}px)` : '';
  };
  const lift = (el: HTMLElement, f: number) => { el.style.transform = `translate3d(0, ${((1 - f) * 28).toFixed(1)}px, 0)`; };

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
      <Scene range={[-1, -1, 0.02, 0.06]} className="xp-hint">
        <span>{t('expScroll')}</span>
        <span className="xp-hint__line" aria-hidden="true" />
      </Scene>

      {/* 03 — welcome inside */}
      <Scene range={OVERLAYS.takeSeat} className="xp-seat" onFrame={lift}>
        <h2 className="xp-display">{t('expTakeSeat')}</h2>
        <p className="xp-lead">{t('expNextLook')}</p>
      </Scene>

      {/* 04 — services */}
      <Scene range={OVERLAYS.services} className="xp-services">
        <ServicePanel />
      </Scene>

      {/* 05 — the mirror frames the About content */}
      <Scene range={OVERLAYS.mirror} className="xp-mirror" onFrame={(el, f) => { el.style.transform = `scale(${(0.96 + 0.04 * f).toFixed(3)})`; }}>
        <div className="xp-mirror__frame">
          <div className="xp-mirror__copy">
            <p className="xp-eyebrow">{t('aboutEyebrow')}</p>
            <h2 className="xp-mirror__title">{t('aboutTitle')}</h2>
            <p className="xp-mirror__lead">{t('aboutLead')}</p>
            <a className="xp-link" href="#/about">{t('navAbout')} <IconArrow className="btn__icon" /></a>
          </div>
          <div className="xp-mirror__photos">
            <img src={outsideImg} alt={t('altOutside')} loading="lazy" />
            <img src={interiorImg} alt={t('altInside')} loading="lazy" />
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
