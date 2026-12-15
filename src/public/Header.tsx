import { useLang } from '../i18n/LangContext';
import { SectionLink } from '../router';
import type { PublicPage } from './PublicSite';
import { Wordmark } from './Wordmark';

export function Header({ page, overlay = false }: { page: PublicPage; overlay?: boolean }) {
  const { t, lang, setLang } = useLang();
  return (
    <header className={`site-header ${overlay ? 'site-header--overlay' : ''}`}>
      <div className="container site-header__inner">
        <a href="#/" className="site-header__brand">
          <Wordmark size="sm" />
        </a>
        <nav className="site-header__nav" aria-label="Main">
          <a href="#/" aria-current={page === 'home' || page === 'classic' ? 'page' : undefined}>{t('navHome')}</a>
          <SectionLink section="services" prefix={page === 'classic' ? 'classic/' : ''}>{t('navServices')}</SectionLink>
          <a href="#/about" aria-current={page === 'about' ? 'page' : undefined}>{t('navAbout')}</a>
          <SectionLink section="visit" prefix={page === 'classic' ? 'classic/' : ''}>{t('navVisit')}</SectionLink>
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
