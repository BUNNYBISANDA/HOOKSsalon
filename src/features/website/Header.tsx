import { useLang } from '@/shared/i18n/LangContext';
import { SectionLink } from '@/app/router';
import type { PublicPage } from '@/app/router';
import { Wordmark } from '@/shared/components/Wordmark';

export function Header({ page, fixed = false, dark = false }: { page: PublicPage; fixed?: boolean; dark?: boolean }) {
  const { t, lang, setLang } = useLang();
  return (
    <header className={`site-header ${fixed ? 'site-header--fixed' : ''} ${dark ? 'site-header--dark' : ''}`}>
      <div className="container site-header__inner">
        <a href="#/" className="site-header__brand">
          <Wordmark size="sm" />
        </a>
        <nav className="site-header__nav" aria-label="Main">
          <a href="#/" aria-current={page === 'home' ? 'page' : undefined}>{t('navHome')}</a>
          <SectionLink section="services">{t('navServices')}</SectionLink>
          <a href="#/about" aria-current={page === 'about' ? 'page' : undefined}>{t('navAbout')}</a>
          <SectionLink section="visit">{t('navVisit')}</SectionLink>
          <a href="#/book" className="nav-book" aria-current={page === 'book' ? 'page' : undefined}>{t('navBook')}</a>
        </nav>
        <div className="lang-toggle" role="group" aria-label={t('langToggle')}>
          <button type="button" aria-pressed={lang === 'th'} onClick={() => setLang('th')} lang="th">TH</button>
          <button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')} lang="en">EN</button>
        </div>
      </div>
    </header>
  );
}
