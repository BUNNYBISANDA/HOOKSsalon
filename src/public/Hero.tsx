import { useEffect, useRef } from 'react';
import { AsciiReveal } from 'ascii-reveal';
import interiorImg from '../../images/interior.webp';
import outsideImg from '../../images/outsideshop.webp';
import { SHOP } from '../config/shop';
import { useNow } from '../lib/hooks';
import { fmtTime } from '../lib/time';
import { useLang } from '../i18n/LangContext';
import { SectionLink } from '../router';
import { IconArrow, IconStar } from './Icons';
import { Wordmark } from './Wordmark';

/**
 * Walk-in hero: a tall scroll track with a sticky stage. As the visitor scrolls, the shopfront
 * zooms toward the door, fades, and the interior settles into view. Progress is written to a CSS
 * variable (--p, 0..1) so scrolling never re-renders React.
 */
export function Hero() {
  const { t } = useLang();
  const now = useNow();
  const trackRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let raf = 0;
    const update = () => {
      raf = 0;
      if (reduce.matches) { el.style.setProperty('--p', '0'); return; }
      const max = el.offsetHeight - window.innerHeight;
      const p = max > 0 ? Math.min(1, Math.max(0, -el.getBoundingClientRect().top / max)) : 0;
      el.style.setProperty('--p', p.toFixed(4));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); cancelAnimationFrame(raf); };
  }, []);

  const open = now.minutes >= SHOP.openMin && now.minutes < SHOP.closeMin;
  const status = open
    ? t('openNow', { time: fmtTime(SHOP.closeMin) })
    : now.minutes < SHOP.openMin
      ? t('closedToday', { time: fmtTime(SHOP.openMin) })
      : t('closedTomorrow', { time: fmtTime(SHOP.openMin) });

  return (
    <section ref={trackRef} className="walkin on-dark" aria-labelledby="hero-title">
      <div className="walkin__stage">
        <img className="walkin__img walkin__img--in" src={interiorImg} alt={t('altInside')} width={680} height={452} />
        <img className="walkin__img walkin__img--out" src={outsideImg} alt={t('altOutside')} width={426} height={510} />
        <div className="walkin__shade" aria-hidden="true" />

        <div className="container walkin__front">
          <AsciiReveal as="div" className="walkin__copy" preset="decode" duration="cinematic">
            <h1 id="hero-title" className="hero__title"><Wordmark size="xl" /></h1>
            <p className="hero__tagline">{t('tagline')}</p>
            <ul className="hero__facts">
              <li>
                <span className={`status-dot ${open ? 'is-open' : ''}`} aria-hidden="true" />
                {status}
              </li>
              <li className="hero__rating">
                <IconStar className="hero__star" />
                {t('rating', { rating: SHOP.rating.toFixed(1), n: SHOP.reviewCount })}
              </li>
            </ul>
            <div className="hero__cta">
              <SectionLink section="book" className="btn btn--inverse btn--shine">
                {t('ctaBook')} <IconArrow className="btn__icon" />
              </SectionLink>
              <a className="btn btn--outline-inverse" href={SHOP.lineUrl} target="_blank" rel="noopener noreferrer">{t('ctaLine')}</a>
            </div>
          </AsciiReveal>
        </div>

        <div className="container walkin__inside">
          <p className="eyebrow">{t('hoursEveryDay', { open: fmtTime(SHOP.openMin), close: fmtTime(SHOP.closeMin) })}</p>
          <h2 className="walkin__inside-title">{t('insideTitle')}</h2>
          <p className="walkin__inside-lead">{t('insideLead')}</p>
          <SectionLink section="book" className="btn btn--inverse btn--shine">
            {t('ctaBookNow')} <IconArrow className="btn__icon" />
          </SectionLink>
        </div>

        <div className="walkin__hint" aria-hidden="true">
          <span>{t('enterHint')}</span>
          <span className="walkin__chev" />
        </div>
      </div>
    </section>
  );
}
