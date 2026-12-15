import { SHOP } from '@/shared/config/shop';
import { useLang } from '@/shared/i18n/LangContext';
import { IconCalendar, IconChair, IconCheck } from '@/shared/components/Icons';
import { CountUp, Reveal } from './Reveal';

export function Stats() {
  const { t } = useLang();
  const items = [
    { n: SHOP.stationIds.length, d: 0, label: t('statChairs') },
    { n: 7, d: 0, label: t('statDays') },
    { n: SHOP.rating, d: 1, label: t('statRating') },
    { n: SHOP.reviewCount, d: 0, label: t('statReviews') },
  ];
  return (
    <section className="stats" aria-label="Highlights">
      <div className="container stats__grid">
        {items.map((it, i) => (
          <Reveal key={it.label} delay={i * 90} className="stat">
            <span className="stat__num"><CountUp to={it.n} decimals={it.d} /></span>
            <span className="stat__label">{it.label}</span>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

export function HowItWorks() {
  const { t } = useLang();
  const steps = [
    { Icon: IconCheck, title: t('how1T'), body: t('how1D') },
    { Icon: IconCalendar, title: t('how2T'), body: t('how2D') },
    { Icon: IconChair, title: t('how3T'), body: t('how3D') },
  ];
  return (
    <section className="section" aria-labelledby="how-title">
      <div className="container">
        <Reveal>
          <p className="eyebrow">{t('howEyebrow')}</p>
          <h2 id="how-title" className="h2">{t('howTitle')}</h2>
        </Reveal>
        <ol className="how">
          {steps.map(({ Icon, title, body }, i) => (
            <Reveal as="li" key={title} delay={i * 120} className="how__card tilt">
              <span className="how__num">{String(i + 1).padStart(2, '0')}</span>
              <span className="how__icon"><Icon /></span>
              <h3 className="how__title">{title}</h3>
              <p className="muted">{body}</p>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}
