import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ADMIN_PIN, SHOW_PIN_HINT } from '@/shared/config/shop';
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

export function AdminApp() {
  const { t, lang, setLang } = useLang();
  const [authed, setAuthed] = useState(() => sessionStorage.getItem(SESSION_KEY) === '1');
  const [tab, setTab] = useState<'schedule' | 'settings'>('schedule');

  useEffect(() => { document.title = `${t('adminTitle')} · Hook Menclub`; }, [t]);

  // Demo scheduler: while the admin page is open, send due 24h / 2h reminders (logged only)
  useEffect(() => {
    if (!authed) return;
    void runReminderTick();
    const id = setInterval(() => void runReminderTick(), 60_000);
    return () => clearInterval(id);
  }, [authed]);

  if (!authed) return <PinGate onOk={() => setAuthed(true)} />;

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
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => { sessionStorage.removeItem(SESSION_KEY); setAuthed(false); }}>{t('lock')}</button>
        </div>
      </header>
      <main className="admin__wrap">{tab === 'schedule' ? <Schedule /> : <Settings />}</main>
    </div>
  );
}
