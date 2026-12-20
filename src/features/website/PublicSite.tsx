import { useCallback, useEffect, useMemo, useState } from 'react';
import { BarberExperience, canRunExperience } from '@/features/experience';
import { SHOP } from '@/shared/config/shop';
import { fmtTime } from '@/shared/lib/time';
import { useLang } from '@/shared/i18n/LangContext';
import type { PublicPage } from '@/app/router';
import type { Booking as BookingT } from '@/shared/types';
import { AccountPage } from '@/features/auth';
import { BookingFlow, Confirmation } from '@/features/booking';
import { useAuth } from '@/services/auth';
import { loginHash } from '@/app/router';
import { useSmoothScroll, useTilt } from '@/shared/lib/motion';
import { Wordmark } from '@/shared/components/Wordmark';
import { About } from './About';
import { Marquee } from './Decor';
import { Header } from './Header';
import { Services } from './Services';
import { StillHero } from './StillHero';
import { StickyBar } from './StickyBar';
import { Visit } from './Visit';

export function PublicSite({ page }: { page: PublicPage }) {
  const { t, lang } = useLang();
  const auth = useAuth();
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

  // Booking needs a signed-in customer with a complete profile (name, phone, email).
  const needsLogin = page === 'book' && auth.status === 'ready' && !auth.canBook;
  useEffect(() => {
    // (StrictMode runs effects twice in dev: never wrap a login URL inside another)
    if (needsLogin && !window.location.hash.startsWith('#/login')) window.location.replace(loginHash(window.location.hash || '#/book'));
  }, [needsLogin]);
  const bookingReady = page === 'book' && auth.status === 'ready' && auth.canBook;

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
            <Visit />
          </>
        )}
        {page === 'about' && <About />}
        {page === 'account' && <AccountPage />}
        {page === 'book' && !bookingReady && <section className="section book-page" aria-busy="true"><div className="container" /></section>}
        {page === 'book' && bookingReady && (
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
          <Wordmark size="sm" inverse />
          <p className="small site-footer__copy">© {new Date().getFullYear()} {SHOP.name}</p>
          <span className="site-footer__links">
            <a className="small" href="#/admin">{t('staffLink')}</a>
          </span>
        </div>
      </footer>
      {page !== 'book' && !darkHeader && <StickyBar />}
    </>
  );
}
