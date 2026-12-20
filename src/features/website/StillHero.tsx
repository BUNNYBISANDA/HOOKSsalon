import { AsciiReveal } from 'ascii-reveal';
import outsideImg from '@/assets/images/outsideshop.webp';
import heroLogo from '@/assets/images/hook-hero.svg';
import { SHOP } from '@/shared/config/shop';
import { useLang } from '@/shared/i18n/LangContext';
import { useNow } from '@/shared/lib/useNow';
import { fmtTime } from '@/shared/lib/time';
import { SectionLink } from '@/app/router';
import { IconArrow, IconStar } from '@/shared/components/Icons';

/** Home hero for devices that can't run the 3D walkthrough (no WebGL, reduced motion): the shopfront photo. */
export function StillHero() {
  const { t } = useLang();
  const now = useNow();
  const open = now.minutes >= SHOP.openMin && now.minutes < SHOP.closeMin;
  const status = open
    ? t('openNow', { time: fmtTime(SHOP.closeMin) })
    : now.minutes < SHOP.openMin ? t('closedToday', { time: fmtTime(SHOP.openMin) }) : t('closedTomorrow', { time: fmtTime(SHOP.openMin) });
  return (
    <section className="xh xh--still on-dark" aria-labelledby="hero-title">
      <img className="xh-photo" src={outsideImg} alt={t('altOutside')} width={426} height={510} />
      <div className="xh-shade" aria-hidden="true" />
      <div className="xh-copy xh-copy--still">
        <AsciiReveal as="div" className="xh-copy__inner" preset="decode" duration="cinematic">
          <h1 id="hero-title" className="xh-title"><img className="wordmark wordmark--xl wordmark--inverse" src={heroLogo} alt="Hook Menclub" /></h1>
          <p className="xh-tag">{t('tagline')}</p>
          <ul className="xh-facts">
            <li><span className={`status-dot ${open ? 'is-open' : ''}`} aria-hidden="true" />{status}</li>
            <li><IconStar className="hero__star" />{t('rating', { rating: SHOP.rating.toFixed(1), n: SHOP.reviewCount })}</li>
          </ul>
          <div className="xh-cta">
            <SectionLink section="book" className="btn btn--inverse btn--shine">{t('ctaBook')} <IconArrow className="btn__icon" /></SectionLink>
            <a className="btn btn--outline-inverse" href={SHOP.lineUrl} target="_blank" rel="noopener noreferrer">{t('ctaLine')}</a>
          </div>
        </AsciiReveal>
      </div>
    </section>
  );
}
