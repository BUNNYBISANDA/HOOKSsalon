import { AsciiReveal } from 'ascii-reveal';
import interiorImg from '@/assets/images/interior.webp';
import outsideImg from '@/assets/images/outsideshop.webp';
import { SHOP } from '@/shared/config/shop';
import { fmtTime } from '@/shared/lib/time';
import { useLang } from '@/shared/i18n/LangContext';
import { SectionLink } from '@/app/router';
import { IconArrow, IconClock, IconComb, IconRazor, IconScissors } from '@/shared/components/Icons';
import { BarberPole } from './Decor';
import { Reveal } from './Reveal';
import { Stats } from './Highlights';

export function About() {
  const { t } = useLang();
  const vars = { open: fmtTime(SHOP.openMin), close: fmtTime(SHOP.closeMin) };
  const values = [
    { Icon: IconScissors, title: t('val1T'), body: t('val1D') },
    { Icon: IconClock, title: t('val2T'), body: t('val2D') },
    { Icon: IconRazor, title: t('val3T'), body: t('val3D') },
  ];
  return (
    <>
      <section className="page-hero on-dark" aria-labelledby="about-title">
        <div className="container page-hero__inner">
          <AsciiReveal as="div" preset="decode" duration="cinematic">
            <p className="eyebrow">{t('aboutEyebrow')}</p>
            <h1 id="about-title" className="page-hero__title">{t('aboutTitle')}</h1>
            <p className="page-hero__lead">{t('aboutLead')}</p>
          </AsciiReveal>
          <BarberPole className="rise" />
        </div>
      </section>

      <section className="section">
        <div className="container about__cols">
          <Reveal><p className="about__p">{t('aboutP1', vars)}</p></Reveal>
          <Reveal delay={120}><p className="about__p">{t('aboutP2')}</p></Reveal>
        </div>
      </section>

      <section className="container photos" aria-label="Photos">
        <Reveal as="figure" className="photo"><img src={outsideImg} alt={t('altOutside')} loading="lazy" /></Reveal>
        <Reveal as="figure" delay={140} className="photo"><img src={interiorImg} alt={t('altInside')} loading="lazy" /></Reveal>
      </section>

      <Stats />

      <section className="section" aria-labelledby="values-title">
        <div className="container">
          <Reveal><h2 id="values-title" className="h2">{t('valuesTitle')}</h2></Reveal>
          <ul className="values">
            {values.map(({ Icon, title, body }, i) => (
              <Reveal as="li" key={title} delay={i * 120} className="value tilt">
                <span className="how__icon"><Icon /></span>
                <h3 className="how__title">{title}</h3>
                <p className="muted">{body}</p>
              </Reveal>
            ))}
          </ul>
        </div>
      </section>

      <section className="cta-band on-dark">
        <div className="container cta-band__inner">
          <IconComb className="cta-band__icon" />
          <h2 className="cta-band__title">{t('aboutCtaTitle')}</h2>
          <SectionLink section="book" className="btn btn--inverse btn--shine">
            {t('ctaBookNow')} <IconArrow className="btn__icon" />
          </SectionLink>
        </div>
      </section>
    </>
  );
}
