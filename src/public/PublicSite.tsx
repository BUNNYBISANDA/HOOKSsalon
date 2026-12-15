import { useEffect, useMemo, useState } from 'react';
import { BarberExperience } from '../experience/BarberExperience';
import { canRunExperience } from '../experience/capability';
import { SHOP } from '../config/shop';
import { fmtTime } from '../lib/time';
import { useLang } from '../i18n/LangContext';
import type { Booking as BookingT } from '../types';
import { SectionLink } from '../router';
import { About } from './About';
import { BookingFlow } from './BookingFlow';
import { Confirmation } from './Confirmation';
import { useSmoothScroll, useTilt } from '../lib/motion';
import { Marquee } from './Decor';
import { Header } from './Header';
import { Hero } from './Hero';
import { HowItWorks, Stats } from './Highlights';
import { IconArrow } from './Icons';
import { Reveal } from './Reveal';
import { Services } from './Services';
import { Showcase3D } from './Showcase3D';
import { StickyBar } from './StickyBar';
import { Visit } from './Visit';
import { Wordmark } from './Wordmark';

export type PublicPage = 'home' | 'classic' | 'about' | 'book';

export function PublicSite({ page, section }: { page: PublicPage; section: string | null }) {
  const { t, lang } = useLang();
  const [booked, setBooked] = useState<BookingT | null>(null);
  useSmoothScroll(true);
  useTilt();
  const capable = useMemo(() => canRunExperience(), []);
  const [glFailed, setGlFailed] = useState(false);
  const immersive = page === 'home' && capable && !glFailed;
  const classic = page === 'classic' || (page === 'home' && !immersive);

  useEffect(() => {
    document.title =
      lang === 'th'
        ? 'Hook Menclub — ร้านตัดผมชาย บางแค จองคิวออนไลน์'
        : "Hook Menclub — Men's Barber, Bang Khae, Bangkok · Book online";
    const desc =
      lang === 'th'
        ? `Hook Menclub ร้านตัดผมชาย บางแค กรุงเทพฯ เปิดทุกวัน ${fmtTime(SHOP.openMin)}–${fmtTime(SHOP.closeMin)} จองเก้าอี้ออนไลน์ได้ทันที`
        : `Men's barber in Bang Khae, Bangkok. Open daily ${fmtTime(SHOP.openMin)}–${fmtTime(SHOP.closeMin)}. Book your chair online.`;
    document.querySelector('meta[name="description"]')?.setAttribute('content', desc);
  }, [lang]);

  return (
    <>
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>
        {t('skip')}
      </a>
      <Header page={page} overlay={immersive} />
      <main id="main" tabIndex={-1} key={page} className="page-in">
        {immersive && <BarberExperience section={section} onFail={() => setGlFailed(true)} />}
        {classic && (
          <>
            <Hero />
            <Marquee />
            <Showcase3D />
            <Services />
            <Reveal className="container center-cta">
              <SectionLink section="book" className="btn btn--solid btn--shine">
                {t('ctaBookNow')} <IconArrow className="btn__icon" />
              </SectionLink>
            </Reveal>
            <HowItWorks />
            <Stats />
            <Visit />
          </>
        )}
        {page === 'about' && <About />}
        {page === 'book' && (
          <section id="book" className="section book-page" aria-labelledby="book-title">
            <div className="container">
              {booked ? (
                <Confirmation booking={booked} onAnother={() => setBooked(null)} />
              ) : (
                <BookingFlow onBooked={(b) => { setBooked(b); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
              )}
            </div>
          </section>
        )}
      </main>
      <footer className="site-footer">
        <div className="container site-footer__inner">
          <Wordmark size="sm" />
          <p className="muted small">© {new Date().getFullYear()} {SHOP.name}</p>
          <span className="site-footer__links">
            {immersive && <a className="small" href="#/classic">{t('expClassic')}</a>}
            <a className="small" href="#/admin">{t('staffLink')}</a>
          </span>
        </div>
      </footer>
      {page !== 'book' && !immersive && <StickyBar />}
    </>
  );
}
