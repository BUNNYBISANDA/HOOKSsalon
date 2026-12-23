import { useCallback, useEffect, useRef, useState } from 'react';
import { useLang } from '@/shared/i18n/LangContext';
import { getHashParam, loginHash, SectionLink, useRoute } from '@/app/router';
import type { PublicPage } from '@/app/router';
import { useAuth } from '@/services/auth';
import { IconAppointments, IconArrow, IconChevron, IconProfile, IconSignOut, IconUser } from '@/shared/components/Icons';
import { onProgress, progress } from '@/features/experience/progress';
import { OVERLAYS, fade } from '@/features/experience/config/sceneTimeline';
import { Wordmark } from '@/shared/components/Wordmark';

export function Header({ page, fixed = false }: { page: PublicPage; fixed?: boolean }) {
  const { t, lang, setLang } = useLang();
  const auth = useAuth();
  const route = useRoute();
  const [section, setSection] = useState<string | null>(null);
  useEffect(() => {
    if (route.page !== 'home') { setSection(null); return; }
    const update = () => {
      const visit = document.getElementById('visit')?.getBoundingClientRect();
      const services = document.getElementById('services');
      const visible = services?.closest('.xp')
        ? fade(progress.value, OVERLAYS.catalogue) >= .5
        : services && services.getBoundingClientRect().top < innerHeight * .48;
      const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
      setSection(visit && (visit.top < innerHeight * .42 || atEnd) ? 'visit' : visible ? 'services' : null);
    };
    const unsubscribe = onProgress(update);
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      unsubscribe();
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [route.page]);
  const customerName = auth.profile?.name.trim() || auth.user?.name?.trim() || '';
  const firstName = customerName.split(/\s+/)[0];
  const initial = Array.from(firstName)[0]?.toUpperCase();
  const [open, setOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState<'desktop' | 'mobile' | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState(false);
  const header = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const desktopAccount = useRef<HTMLButtonElement>(null);
  const mobileAccount = useRef<HTMLButtonElement>(null);
  const accountView = page === 'account' ? getHashParam('view') : null;
  const hasProfile = !!auth.profile;

  const closeMenus = useCallback(() => {
    setOpen(false);
    setAccountOpen(null);
    setSignOutError(false);
  }, []);

  const focusAccountView = useCallback((view: string) => {
    const target = view === 'profile' ? document.querySelector<HTMLElement>('.account .acc-form') : document.querySelector<HTMLElement>('.account .acc-h');
    if (!target) return;
    const focus = view === 'profile' ? document.getElementById('ac-name') : document.getElementById('main');
    focus?.focus({ preventScroll: true });
    const offset = header.current?.getBoundingClientRect().bottom ?? 88;
    window.scrollTo({ top: window.scrollY + target.getBoundingClientRect().top - offset - 16, behavior: 'instant' });
  }, []);

  useEffect(() => {
    if (!hasProfile || (accountView !== 'profile' && accountView !== 'appointments')) return;
    const frame = requestAnimationFrame(() => focusAccountView(accountView));
    return () => cancelAnimationFrame(frame);
  }, [accountView, hasProfile, focusAccountView]);

  useEffect(() => {
    if (!open && !accountOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (accountOpen) {
          setAccountOpen(null);
          setSignOutError(false);
          (accountOpen === 'desktop' ? desktopAccount : mobileAccount).current?.focus();
        } else {
          closeMenus();
          toggle.current?.focus();
        }
      }
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as HTMLElement;
      if (!header.current?.contains(target)) closeMenus();
      else if (accountOpen && !target.closest('.hdr-account-group') && !target.closest('.lang-toggle')) setAccountOpen(null);
    };
    const desktop = window.matchMedia('(min-width: 900px)');
    const onResize = () => closeMenus();
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointer);
    window.addEventListener('hashchange', closeMenus);
    desktop.addEventListener('change', onResize);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('hashchange', closeMenus);
      desktop.removeEventListener('change', onResize);
    };
  }, [open, accountOpen, closeMenus]);

  useEffect(() => {
    setAccountOpen(null);
  }, [auth.user?.id]);

  const signOut = async () => {
    setSigningOut(true);
    setSignOutError(false);
    try {
      await auth.backend.signOut();
      await auth.refresh();
      // Let the protected page react to the cleared session before returning home.
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      window.location.hash = '#/';
      closeMenus();
    } catch {
      setSignOutError(true);
    } finally {
      setSigningOut(false);
    }
  };

  const links = (
    <>
      <a href="#/" onClick={() => { if (location.hash === '#/') window.scrollTo({ top: 0, behavior: 'instant' }); }} aria-current={page === 'home' && !section ? 'page' : undefined}><span>{t('navHome')}</span></a>
      <SectionLink section="services" current={section === 'services'}><span>{t('navServices')}</span></SectionLink>
      <a href="#/about" aria-current={page === 'about' ? 'page' : undefined}><span>{t('navAbout')}</span></a>
      <SectionLink section="visit" current={section === 'visit'}><span>{t('navVisit')}</span></SectionLink>
    </>
  );
  const account = (placement: 'desktop' | 'mobile') => {
    const mobile = placement === 'mobile';
    const expanded = accountOpen === placement;
    const panelId = `header-account-${placement}`;
    if (!auth.user && mobile) return (
      <a href="#/login" className="hdr-account" aria-label={t('authSignIn')} onClick={closeMenus}>
        <IconUser className="hdr-account__icon" strokeWidth={2.25} /><span>{t('authSignIn')}</span>
      </a>
    );
    if (!auth.user) return (
      <div className="hdr-account-group">
        <button ref={desktopAccount} type="button" className="hdr-account" aria-label={t('authSignIn')} aria-expanded={expanded} aria-controls={panelId} onClick={() => setAccountOpen(expanded ? null : placement)}>
          <IconUser className="hdr-account__icon" strokeWidth={2.25} />
        </button>
        <div id={panelId} className="hdr-account-panel" hidden={!expanded}>
          <div className="hdr-account-panel__identity">{t('navYourAccount')}</div>
          <a href="#/login" onClick={closeMenus}><IconUser strokeWidth={2.25} />{t('authSignIn')}</a>
          <p className="hdr-account-panel__hint">{t('navManageAppointments')}</p>
        </div>
      </div>
    );
    const accountHref = (view: string) => {
      const href = `#/account?view=${view}`;
      return auth.profile ? href : loginHash(href);
    };
    const selectView = (view: string) => {
      closeMenus();
      if (window.location.hash === accountHref(view)) requestAnimationFrame(() => focusAccountView(view));
    };
    return (
      <div className="hdr-account-group">
        <button ref={mobile ? mobileAccount : desktopAccount} type="button" className={`hdr-account${mobile ? ' hdr-account--mobile' : ''}`} aria-label={customerName || t('navAccount')} aria-expanded={expanded} aria-controls={panelId} onClick={() => { setSignOutError(false); setAccountOpen(expanded ? null : placement); }}>
          <span className="avatar" aria-hidden="true">{initial ? <span className="avatar__initial">{initial}</span> : <IconUser strokeWidth={2.25} />}</span>{mobile && <><span className="hdr-account__name">{firstName || t('navAccountShort')}</span><IconChevron className="hdr-account__chevron" strokeWidth={2.25} /></>}
        </button>
        <div id={panelId} className="hdr-account-panel" hidden={!expanded}>
          {!mobile && <div className={`hdr-account-panel__identity${firstName ? ' hdr-account-panel__identity--name' : ''}`}>{firstName || t('navYourAccount')}</div>}
          <a href={accountHref('appointments')} onClick={() => selectView('appointments')}><IconAppointments strokeWidth={2.25} />{t('navAppointments')}</a>
          <a href={accountHref('profile')} onClick={() => selectView('profile')}><IconProfile strokeWidth={2.25} />{t('navProfile')}</a>
          <button type="button" disabled={signingOut} onClick={() => void signOut()}><IconSignOut strokeWidth={2.25} />{t('authSignOut')}</button>
          {signOutError && <p role="alert">{t('authErrGeneric')}</p>}
        </div>
      </div>
    );
  };
  const language = (
    <div className="lang-toggle" role="group" aria-label={t('langToggle')}>
      <button type="button" aria-pressed={lang === 'th'} onClick={() => setLang('th')} lang="th">TH</button>
      <button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')} lang="en">EN</button>
    </div>
  );

  return (
    <header ref={header} className={`site-header ${fixed ? 'site-header--fixed' : ''}`}>
      <div className="site-header__inner">
        <a href="#/" className="site-header__brand" aria-label="Hook Menclub" onClick={() => { closeMenus(); if (location.hash === '#/') window.scrollTo({ top: 0, behavior: 'instant' }); }}><Wordmark size="sm" /></a>
        <nav className="site-header__nav" aria-label={t('navMain')} onClick={closeMenus}>{links}</nav>
        <div className="site-header__actions">
          <div className="site-header__desktop-tools">
            {account('desktop')}
            {language}
          </div>
          <a href="#/book" className="hdr-book" aria-current={page === 'book' ? 'page' : undefined} onClick={closeMenus}>
            <span>{t('navBookNow')}</span><IconArrow className="hdr-book__icon" />
          </a>
          <button ref={toggle} type="button" className="hdr-menu" aria-label={t(open ? 'navCloseMenu' : 'navOpenMenu')} aria-expanded={open} aria-controls="site-mobile-menu" onClick={() => { if (open) closeMenus(); else { setOpen(true); if (auth.user) setAccountOpen('mobile'); } }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
              {open ? <path d="m6 6 12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </div>
      <div id="site-mobile-menu" className="site-header__mobile-menu" hidden={!open}>
        <nav className="site-header__mobile-nav" aria-label={t('navMain')} onClick={() => { closeMenus(); toggle.current?.focus(); }}>{links}</nav>
        <div className="site-header__mobile-tools">{language}{account('mobile')}</div>
      </div>
    </header>
  );
}
