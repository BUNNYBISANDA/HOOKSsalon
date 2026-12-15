import { useCallback, useEffect, useMemo, useState } from 'react';
import { BarberExperience } from '../experience/BarberExperience';
import { canRunExperience } from '../experience/capability';
import { SHOP } from '../../config/shop';
import { fmtTime } from '../../lib/time';
import { useLang } from '../../i18n/LangContext';
import type { Booking as BookingT } from '../../types';
import { About } from './About';
import { BookingFlow } from './BookingFlow';
import { Confirmation } from './Confirmation';
import { useSmoothScroll, useTilt } from '../../lib/motion';
import { Marquee } from './Decor';
import { Header } from './Header';
import { HowItWorks, Stats } from './Highlights';
import { Services } from './Services';
import { StillHero } from './StillHero';
import { StickyBar } from './StickyBar';
import { Visit } from './Visit';
import { Wordmark } from './Wordmark';

export type PublicPage = 'home' | 'about' | 'book';

export function PublicSite({ page }: { page: PublicPage }) {
  const { t, lang } = useLang();
  const [booked, setBooked] = useState<BookingT | null>(null);
  useSmoothScroll(true);
  useTilt();
  const capable = useMemo(() => canRunExperience(), []);
  const [glFailed, setGlFailed] = useState(false);
  const home = page === 'home';
  const animated = capable && !glFailed;
  const [heroInView, setHeroInView] = useState(home);
  // the still photo hero is short; only the walkthrough keeps the header dark while it plays
  const darkHeader = home && animated && heroInView;
  const onHeroInView = useCallback((v: boolean) => setHeroInView(v), []);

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
      <Header page={page} fixed={home} dark={darkHeader} />
      <main id="main" tabIndex={-1} key={page} className="page-in">
        {home && (
          <>
            {animated
              ? <BarberExperience section={null} onFail={() => setGlFailed(true)} onInView={onHeroInView} />
              : <StillHero />}
            <Marquee />
            <Services />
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
            <a className="small" href="#/admin">{t('staffLink')}</a>
          </span>
        </div>
      </footer>
      {page !== 'book' && !darkHeader && <StickyBar />}
    </>
  );
}
