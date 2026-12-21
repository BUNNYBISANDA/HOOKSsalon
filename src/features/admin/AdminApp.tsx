import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ADMIN_PIN, SHOW_PIN_HINT } from '@/shared/config/shop';
import { AuthPage } from '@/features/auth';
import { useAuth } from '@/services/auth';
import { runReminderTick } from '@/services/automation/tick';
import { useLang } from '@/shared/i18n/LangContext';
import { Wordmark } from '@/shared/components/Wordmark';
import { Overview } from './Overview';
import { Schedule } from './Schedule';
import { Settings } from './Settings';
import { Shell } from './Shell';
import type { Page } from './Shell';
import { useSidebarCollapsed, useTheme } from './prefs';

const SESSION_KEY = 'hook.v1.admin';

function PinGate({ onOk }: { onOk: () => void }) {
  const { t } = useLang();
  const [pin, setPin] = useState('');
  const [bad, setBad] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (pin === ADMIN_PIN) { sessionStorage.setItem(SESSION_KEY, '1'); onOk(); } else setBad(true);
  };
  return (
    <form className="pin" onSubmit={submit} noValidate>
      <Wordmark size="md" />
      <h1>{t('adminTitle')}</h1>
      <div className="field">
        <label htmlFor="pin">{t('pinLabel')}</label>
        <input id="pin" type="password" inputMode="numeric" autoComplete="off" autoFocus value={pin}
          onChange={(e) => { setPin(e.target.value); setBad(false); }} aria-invalid={bad} aria-describedby={bad ? 'pin-err' : undefined} />
        {bad && <p className="field__err" id="pin-err" role="alert">{t('pinWrong')}</p>}
      </div>
      <button className="btn btn--solid btn--block" type="submit">{t('pinEnter')}</button>
      {SHOW_PIN_HINT && <p className="muted small" style={{ marginTop: 12 }}>{t('pinHint', { pin: ADMIN_PIN })}</p>}
      <p style={{ marginTop: 24 }}><a href="#/">{t('backToSite')}</a></p>
    </form>
  );
}

function NotStaff({ who }: { who: string }) {
  const { t } = useLang();
  const auth = useAuth();
  return (
    <div className="pin">
      <Wordmark size="md" />
      <h1>{t('adminTitle')}</h1>
      <p className="notice" role="alert">{t('authNotStaff', { who })}</p>
      <button type="button" className="btn btn--solid btn--block" onClick={() => void auth.backend.signOut()}>{t('authSignOut')}</button>
      <p style={{ marginTop: 24 }}><a href="#/">{t('backToSite')}</a></p>
    </div>
  );
}

export function AdminApp() {
  const { t } = useLang();
  const auth = useAuth();
  const [theme, toggleTheme] = useTheme();
  const [collapsed, toggleCollapsed] = useSidebarCollapsed();
  // Demo: the PIN gate. With Supabase: only signed-in users listed in public.staff get in.
  const [pinOk, setPinOk] = useState(() => sessionStorage.getItem(SESSION_KEY) === '1');
  const authed = auth.demo ? pinOk : auth.staffRole !== null;
  const setAuthed = setPinOk;
  const [page, setPage] = useState<Page>('overview');
  const [focus, setFocus] = useState<{ id: string | null; n: number }>({ id: null, n: 0 });

  useEffect(() => { document.title = `${t('adminTitle')} · Hook Menclub`; }, [t]);

  // Demo scheduler: while the admin page is open, send due 24h / 2h reminders (logged only)
  useEffect(() => {
    if (!authed) return;
    void runReminderTick();
    const id = setInterval(() => void runReminderTick(), 60_000);
    return () => clearInterval(id);
  }, [authed]);

  if (auth.demo) { if (!pinOk) return <PinGate onOk={() => setAuthed(true)} />; }
  else {
    if (auth.status === 'loading') return null;
    if (!auth.user) return <AuthPage staff next="#/admin" onSignedIn={() => void auth.refresh()} />;
    if (auth.staffRole === null) return <NotStaff who={auth.user.email ?? auth.user.phone ?? ''} />;
  }

  const email = auth.user?.email ?? null;
  // Demo mode has no staff identity (its "user" is a sample customer), so no name is shown there.
  const name = auth.demo ? null : auth.user?.name ?? auth.profile?.name ?? (email ? email.split('@')[0] : null);
  const initials = name ? name.trim().split(/\s+/).slice(0, 2).map((w) => Array.from(w)[0]?.toUpperCase() ?? '').join('') : 'HK';
  const leave = () => { sessionStorage.removeItem(SESSION_KEY); setAuthed(false); if (!auth.demo) void auth.backend.signOut(); };
  const openSchedule = (id?: string) => { setFocus((f) => ({ id: id ?? null, n: f.n + 1 })); setPage('schedule'); };

  return (
    <div className="adm" data-theme={theme}>
      <Shell page={page} onPage={setPage} theme={theme} onToggleTheme={toggleTheme} collapsed={collapsed}
        onToggleCollapsed={toggleCollapsed} initials={initials || 'HK'} demo={auth.demo} onLeave={leave}>
        {page === 'overview' && <Overview name={name} onOpenSchedule={openSchedule} />}
        {page === 'schedule' && <Schedule key={focus.n} initialOpenId={focus.id} />}
        {page === 'settings' && <Settings isOwner={auth.demo || auth.staffRole === 'owner'} />}
      </Shell>
    </div>
  );
}
