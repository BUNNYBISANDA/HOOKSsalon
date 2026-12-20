import { useEffect, useState } from 'react';
import { useLang } from '@/shared/i18n/LangContext';
import { SectionLink } from '@/app/router';
import type { PublicPage } from '@/app/router';
import { useAuth } from '@/services/auth';
import { IconArrow, IconUser } from '@/shared/components/Icons';
import { Wordmark } from '@/shared/components/Wordmark';

export function Header({ page, fixed = false, dark = false }: { page: PublicPage; fixed?: boolean; dark?: boolean }) {
  const { t, lang, setLang } = useLang();
  const auth = useAuth();
  const initial = (auth.profile?.name || auth.user?.name || auth.user?.email || '?').trim().charAt(0).toUpperCase();

  // compact the bar once the page has moved
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  return (
    <header className={`site-header ${fixed ? 'site-header--fixed' : ''} ${dark ? 'site-header--dark' : ''} ${scrolled ? 'is-scrolled' : ''}`}>
      <div className="container site-header__inner">
        <a href="#/" className="site-header__brand" aria-label="Hook Menclub">
          <Wordmark size="sm" inverse={dark} />
        </a>

        <nav className="site-header__nav" aria-label="Main">
          <a href="#/" aria-current={page === 'home' ? 'page' : undefined}><span>{t('navHome')}</span></a>
          <SectionLink section="services"><span>{t('navServices')}</span></SectionLink>
          <a href="#/about" aria-current={page === 'about' ? 'page' : undefined}><span>{t('navAbout')}</span></a>
          <SectionLink section="visit"><span>{t('navVisit')}</span></SectionLink>
        </nav>

        <div className="site-header__actions">
          {auth.user ? (
            <a href="#/account" className="hdr-account" aria-current={page === 'account' ? 'page' : undefined} aria-label={t('navAccount')}>
              <span className="avatar" aria-hidden="true">{initial}</span>
              <span className="hdr-account__label">{t('navAccount')}</span>
            </a>
          ) : (
            <a href="#/login" className="hdr-account" aria-label={t('authSignIn')}>
              <IconUser className="hdr-account__icon" />
              <span className="hdr-account__label">{t('authSignIn')}</span>
            </a>
          )}
          <div className="lang-toggle" role="group" aria-label={t('langToggle')}>
            <button type="button" aria-pressed={lang === 'th'} onClick={() => setLang('th')} lang="th">TH</button>
            <button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')} lang="en">EN</button>
          </div>
          <a href="#/book" className="hdr-book" aria-current={page === 'book' ? 'page' : undefined}>
            <span>{t('navBook')}</span><IconArrow className="hdr-book__icon" />
          </a>
        </div>
      </div>
    </header>
  );
}
