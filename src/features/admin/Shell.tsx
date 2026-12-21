import { useEffect, useState } from 'react';
import type { ComponentType, ReactNode, SVGProps } from 'react';
import { useLang } from '@/shared/i18n/LangContext';
import { Wordmark } from '@/shared/components/Wordmark';
import { useNow } from '@/shared/lib/useNow';
import { fmtDateLong, fmtTime } from '@/shared/lib/time';
import { useA } from './adminStrings';
import type { AKey } from './adminStrings';
import { IcBack, IcClose, IcCollapse, IcExpand, IcGlobe, IcLock, IcMenu, IcMoon, IcOverview, IcSchedule, IcSettings, IcSignOut, IcSun } from './AdminIcons';
import type { Theme } from './prefs';

export type Page = 'overview' | 'schedule' | 'settings';
type Icon = ComponentType<SVGProps<SVGSVGElement>>;

/** Only destinations that really work are listed. */
const NAV: Array<{ page: Page; icon: Icon; label: AKey }> = [
  { page: 'overview', icon: IcOverview, label: 'navOverview' },
  { page: 'schedule', icon: IcSchedule, label: 'navSchedule' },
  { page: 'settings', icon: IcSettings, label: 'navSettings' },
];

interface Props {
  page: Page;
  onPage: (p: Page) => void;
  theme: Theme;
  onToggleTheme: () => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  initials: string;
  demo: boolean;
  /** Lock (demo) or sign out (Supabase) */
  onLeave: () => void;
  children: ReactNode;
}

export function Shell(p: Props) {
  const a = useA();
  const { t, lang, setLang } = useLang();
  const now = useNow(30_000);
  const [drawer, setDrawer] = useState(false);

  // Close the mobile menu with Escape and whenever the page changes
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setDrawer(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawer]);

  const title = a(p.page === 'overview' ? 'overviewTitle' : p.page === 'schedule' ? 'scheduleTitle' : 'settingsTitle');
  const collapsed = p.collapsed;

  return (
    <div className="adm__shell" data-collapsed={collapsed} data-drawer={drawer}>
      <button type="button" className="adm__scrim" aria-label={a('closeMenu')} tabIndex={drawer ? 0 : -1} onClick={() => setDrawer(false)} />
      <aside className="adm__side" id="adm-side">
        <div className="adm__brand">
          <Wordmark size="sm" />
          <span className="adm__brand-label">{a('workspace')}</span>
          <button type="button" className="adm__icon-btn adm__only-mobile" onClick={() => setDrawer(false)} aria-label={a('closeMenu')}><IcClose /></button>
        </div>

        <nav className="adm__nav" aria-label={a('navMain')}>
          {NAV.map(({ page, icon: Icon, label }) => (
            <button key={page} type="button" className="adm__nav-item" aria-current={p.page === page ? 'page' : undefined}
              data-tip={a(label)} onClick={() => { p.onPage(page); setDrawer(false); }}>
              <Icon /><span>{a(label)}</span>
            </button>
          ))}
        </nav>

        <div className="adm__foot">
          <button type="button" className="adm__nav-item" data-tip={p.theme === 'dark' ? a('themeToLight') : a('themeToDark')}
            onClick={p.onToggleTheme} aria-label={p.theme === 'dark' ? a('themeToLight') : a('themeToDark')}>
            {p.theme === 'dark' ? <IcSun /> : <IcMoon />}<span>{p.theme === 'dark' ? a('themeLight') : a('themeDark')}</span>
          </button>
          <button type="button" className="adm__nav-item" data-tip={a('language')} aria-label={`${a('language')}: ${lang === 'th' ? 'English' : 'ไทย'}`}
            onClick={() => setLang(lang === 'th' ? 'en' : 'th')}>
            <IcGlobe /><span>{lang === 'th' ? 'English' : 'ไทย'}</span>
          </button>
          <a className="adm__nav-item" href="#/" data-tip={a('backToSite')}><IcBack /><span>{a('backToSite')}</span></a>
          <button type="button" className="adm__nav-item" data-tip={p.demo ? a('lock') : a('signOut')} onClick={p.onLeave}>
            {p.demo ? <IcLock /> : <IcSignOut />}<span>{p.demo ? a('lock') : a('signOut')}</span>
          </button>
          <button type="button" className="adm__nav-item adm__only-desktop" data-tip={collapsed ? a('expand') : a('collapse')}
            aria-label={collapsed ? a('expand') : a('collapse')} aria-expanded={!collapsed} onClick={p.onToggleCollapsed}>
            {collapsed ? <IcExpand /> : <IcCollapse />}<span>{collapsed ? a('expand') : a('collapse')}</span>
          </button>
        </div>
      </aside>

      <div className="adm__main">
        <header className="adm__top">
          <button type="button" className="adm__icon-btn adm__only-mobile" onClick={() => setDrawer(true)}
            aria-label={a('openMenu')} aria-controls="adm-side" aria-expanded={drawer}><IcMenu /></button>
          <div className="adm__top-title">
            <h1>{title}</h1>
            <p className="adm__top-meta">{fmtDateLong(now.date, lang)} · {fmtTime(now.minutes)}</p>
          </div>
          {p.demo && <span className="adm__badge" title={a('demoBadgeHelp')}>{a('demoBadge')}</span>}
          <span className="adm__avatar" aria-label={t('adminTitle')} role="img">{p.initials}</span>
        </header>
        <main className="adm__content" id="adm-main">{p.children}</main>
      </div>
    </div>
  );
}
