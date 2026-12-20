import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ADMIN_PIN, SHOW_PIN_HINT } from '@/shared/config/shop';
import { AuthPage } from '@/features/auth';
import { useAuth } from '@/services/auth';
import { runReminderTick } from '@/services/automation/tick';
import { useLang } from '@/shared/i18n/LangContext';
import { Wordmark } from '@/shared/components/Wordmark';
import { Schedule } from './Schedule';
import { Settings } from './Settings';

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
  const { t, lang, setLang } = useLang();
  const auth = useAuth();
  // Demo: the PIN gate. With Supabase: only signed-in users listed in public.staff get in.
  const [pinOk, setPinOk] = useState(() => sessionStorage.getItem(SESSION_KEY) === '1');
  const authed = auth.demo ? pinOk : auth.staffRole !== null;
  const setAuthed = setPinOk;
  const [tab, setTab] = useState<'schedule' | 'settings'>('schedule');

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

  return (
    <div className="admin">
      <header className="admin__bar">
        <div className="admin__bar-inner">
          <div className="admin__title"><Wordmark size="sm" /><span>{t('adminTitle')}</span></div>
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'schedule'} onClick={() => setTab('schedule')}>{t('tabSchedule')}</button>
            <button role="tab" aria-selected={tab === 'settings'} onClick={() => setTab('settings')}>{t('tabSettings')}</button>
          </div>
          <div className="lang-toggle" role="group" aria-label={t('langToggle')}>
            <button type="button" aria-pressed={lang === 'th'} onClick={() => setLang('th')}>TH</button>
            <button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>EN</button>
          </div>
          <a className="btn btn--ghost btn--sm" href="#/">{t('backToSite')}</a>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => { sessionStorage.removeItem(SESSION_KEY); setAuthed(false); if (!auth.demo) void auth.backend.signOut(); }}>{auth.demo ? t('lock') : t('authSignOut')}</button>
        </div>
      </header>
      <main className="admin__wrap">{tab === 'schedule' ? <Schedule /> : <Settings isOwner={auth.demo || auth.staffRole === 'owner'} />}</main>
    </div>
  );
}
