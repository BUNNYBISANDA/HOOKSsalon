import { useEffect, useRef, useState } from 'react';
import { useLang } from '@/shared/i18n/LangContext';
import { SectionLink, useRoute } from '@/app/router';
import type { PublicPage } from '@/app/router';
import { useAuth } from '@/services/auth';
import { IconArrow } from '@/shared/components/Icons';
import { Wordmark } from '@/shared/components/Wordmark';

export function Header({ page, fixed = false }: { page: PublicPage; fixed?: boolean }) {
  const { t, lang, setLang } = useLang();
  const auth = useAuth();
  const route = useRoute();
  const section = route.page === 'home' ? route.section : null;
  const [open, setOpen] = useState(false);
  const header = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        close();
        toggle.current?.focus();
      }
    };
    const onPointer = (event: PointerEvent) => {
      if (!header.current?.contains(event.target as Node)) close();
    };
    const desktop = window.matchMedia('(min-width: 900px)');
    const onResize = () => { if (desktop.matches) close(); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointer);
    window.addEventListener('hashchange', close);
    desktop.addEventListener('change', onResize);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('hashchange', close);
      desktop.removeEventListener('change', onResize);
    };
  }, [open]);

  const links = (
    <>
      <a href="#/" aria-current={page === 'home' && !section ? 'page' : undefined}><span>{t('navHome')}</span></a>
      <SectionLink section="services" current={section === 'services'}><span>{t('navServices')}</span></SectionLink>
      <a href="#/about" aria-current={page === 'about' ? 'page' : undefined}><span>{t('navAbout')}</span></a>
      <SectionLink section="visit" current={section === 'visit'}><span>{t('navVisit')}</span></SectionLink>
    </>
  );
  const account = (
    <a href={auth.user ? '#/account' : '#/login'} className="hdr-account" aria-current={page === 'account' ? 'page' : undefined}>
      {t('navAccountShort')}
    </a>
  );
  const language = (
    <div className="lang-toggle" role="group" aria-label={t('langToggle')}>
      <button type="button" aria-pressed={lang === 'th'} onClick={() => setLang('th')} lang="th">TH</button>
      <button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')} lang="en">EN</button>
    </div>
  );

  return (
    <header ref={header} className={`site-header ${fixed ? 'site-header--fixed' : ''}`}>
      <div className="site-header__inner">
        <a href="#/" className="site-header__brand" aria-label="Hook Menclub" onClick={() => setOpen(false)}><Wordmark size="sm" /></a>
        <nav className="site-header__nav" aria-label={t('navMain')}>{links}</nav>
        <div className="site-header__actions">
          <div className="site-header__desktop-tools">{language}</div>
          <a href="#/book" className="hdr-book" aria-current={page === 'book' ? 'page' : undefined} onClick={() => setOpen(false)}>
            <span>{t('ctaBookNow')}</span><IconArrow className="hdr-book__icon" />
          </a>
          <button ref={toggle} type="button" className="hdr-menu" aria-label={t(open ? 'navCloseMenu' : 'navOpenMenu')} aria-expanded={open} aria-controls="site-mobile-menu" onClick={() => setOpen(!open)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
              {open ? <path d="m6 6 12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </div>
      <div id="site-mobile-menu" className="site-header__mobile-menu" hidden={!open}>
        <nav className="site-header__mobile-nav" aria-label={t('navMain')} onClick={() => { setOpen(false); toggle.current?.focus(); }}>{links}</nav>
        <div className="site-header__mobile-tools" onClick={(event) => { if ((event.target as HTMLElement).closest('a')) setOpen(false); }}>{language}{account}</div>
      </div>
    </header>
  );
}
