import { useEffect, useState } from 'react';
import { readOutbox } from '@/services/automation/notifications';
import type { LogEntry } from '@/services/automation/notifications';
import { addStaff, listStaff, removeStaff } from '@/services/auth/staffAdmin';
import type { StaffMember } from '@/services/auth/staffAdmin';
import { IS_DEMO } from '@/services/supabase';
import { repo } from '@/services/data';
import { downloadText } from '@/shared/lib/download';
import { useConfig } from '@/services/data/hooks';
import { STATION_IDS } from '@/shared/lib/availability';
import { useLang } from '@/shared/i18n/LangContext';
import type { ShopConfig } from '@/shared/types';
import { bookingsToCsv } from './csv';

function StaffAccounts() {
  const { t, barberName } = useLang();
  const cfg = useConfig();
  const [list, setList] = useState<StaffMember[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'owner' | 'barber'>('barber');
  const [barberId, setBarberId] = useState<number>(1);
  const [err, setErr] = useState<string | null>(null);
  const reload = () => listStaff().then(setList).catch(() => setList([]));
  useEffect(() => { void reload(); }, []);

  const add = async () => {
    setErr(null);
    try {
      await addStaff(email, role, role === 'barber' ? barberId : null);
      setEmail('');
      await reload();
    } catch (e) {
      setErr(e instanceof Error && e.message.includes('no_such_user') ? t('setStaffErr') : t('authErrGeneric'));
    }
  };

  return (
    <section aria-labelledby="s-staff">
      <h2 id="s-staff">{t('setStaff')}</h2>
      <p className="muted small">{t('setStaffHelp')}</p>
      <table className="table table--stack">
        <thead><tr><th>{t('fEmail')}</th><th>{t('setStaffRole')}</th><th /></tr></thead>
        <tbody>
          {list.map((m) => (
            <tr key={m.userId}>
              <td>{m.email}</td>
              <td>{m.role === 'owner' ? t('roleOwner') : `${t('roleBarber')}${m.barberId ? ` · ${barberName(cfg?.barbers.find((b) => b.id === m.barberId) ?? { id: m.barberId, name: '', stationId: 0 })}` : ''}`}</td>
              <td><button type="button" className="btn btn--outline btn--sm" onClick={async () => { await removeStaff(m.userId); await reload(); }}>{t('setStaffRemove')}</button></td>
            </tr>
          ))}
          <tr>
            <td><input type="email" aria-label={t('fEmail')} value={email} onChange={(e) => setEmail(e.target.value)} /></td>
            <td>
              <select aria-label={t('setStaffRole')} value={role} onChange={(e) => setRole(e.target.value as 'owner' | 'barber')}>
                <option value="barber">{t('roleBarber')}</option><option value="owner">{t('roleOwner')}</option>
              </select>
              {role === 'barber' && (
                <select aria-label={t('setStaffBarber')} value={barberId} onChange={(e) => setBarberId(Number(e.target.value))}>
                  {(cfg?.barbers ?? []).map((b) => <option key={b.id} value={b.id}>{barberName(b)}</option>)}
                </select>
              )}
            </td>
            <td><button type="button" className="btn btn--solid btn--sm" disabled={!email.includes('@')} onClick={add}>{t('add')}</button></td>
          </tr>
        </tbody>
      </table>
      {err && <p className="notice notice--error" role="alert">{err}</p>}
    </section>
  );
}

export function Settings({ isOwner = true }: { isOwner?: boolean }) {
  const { t, serviceName, barberName } = useLang();
  const stored = useConfig();
  const [cfg, setCfg] = useState<ShopConfig | null>(null);
  const [saved, setSaved] = useState(false);
  const [log, setLog] = useState<LogEntry[]>(readOutbox);

  useEffect(() => { if (stored && !cfg) setCfg(stored); }, [stored, cfg]);
  useEffect(() => repo.subscribe(() => setLog(readOutbox())), []);
  if (!cfg) return null;

  async function persist(next: ShopConfig) {
    setCfg(next);
    await repo.saveConfig(next);
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  }

  const setBarberName = (id: number, name: string) =>
    persist({ ...cfg, barbers: cfg.barbers.map((b) => (b.id === id ? { ...b, name } : b)) });

  const setBarberEmail = (id: number, email: string) =>
    persist({ ...cfg, barbers: cfg.barbers.map((b) => (b.id === id ? { ...b, email } : b)) });

  // Choosing a station that another barber holds swaps the two, so a chair never has two barbers.
  const setBarberStation = (id: number, stationId: number) => {
    const me = cfg.barbers.find((b) => b.id === id)!;
    persist({
      ...cfg,
      barbers: cfg.barbers.map((b) =>
        b.id === id ? { ...b, stationId } : b.stationId === stationId ? { ...b, stationId: me.stationId } : b),
    });
  };

  const setService = (id: string, patch: { price?: number; durationMin?: number }) =>
    persist({ ...cfg, services: cfg.services.map((s) => (s.id === id ? { ...s, ...patch } : s)) });

  const num = (v: string, min: number) => Math.max(min, Math.round(Number(v) || 0));

  return (
    <div className="settings">
      <section aria-labelledby="s-barbers">
        <h2 id="s-barbers">{t('setBarbers')}{saved && <span className="saved" role="status">✓ {t('saved')}</span>}</h2>
        <p className="muted small">{t('setBarbersHelp')}</p>
        <table className="table table--stack">
          <thead><tr><th>#</th><th>{t('setBarberName')}</th><th>{t('setBarberStation')}</th><th>{t('setBarberEmail')}</th></tr></thead>
          <tbody>
            {cfg.barbers.map((b) => (
              <tr key={b.id}>
                <td>{b.id}</td>
                <td>
                  <input aria-label={`${t('setBarberName')} ${b.id}`} value={b.name} placeholder={barberName({ ...b, name: '' })}
                    maxLength={40} onChange={(e) => setBarberName(b.id, e.target.value)} />
                </td>
                <td>
                  <select aria-label={`${t('setBarberStation')} · ${barberName(b)}`} value={b.stationId}
                    onChange={(e) => setBarberStation(b.id, Number(e.target.value))}>
                    {STATION_IDS.map((s) => <option key={s} value={s}>{t('station', { n: s })}</option>)}
                  </select>
                </td>
                <td>
                  <input type="email" inputMode="email" autoComplete="off" aria-label={`${t('setBarberEmail')} · ${barberName(b)}`} value={b.email ?? ''}
                    maxLength={120} onChange={(e) => setBarberEmail(b.id, e.target.value)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {!IS_DEMO && isOwner && <StaffAccounts />}

      <section aria-labelledby="s-services">
        <h2 id="s-services">{t('setServices')}</h2>
        <p className="muted small">{t('setServicesHelp')}</p>
        <table className="table table--stack">
          <thead><tr><th>{t('colService')}</th><th>{t('colPrice')}</th><th>{t('colDuration')}</th></tr></thead>
          <tbody>
            {cfg.services.map((s) => (
              <tr key={s.id}>
                <td>{serviceName(s)}{s.plus ? ' (++)' : ''}</td>
                <td>
                  <input type="number" inputMode="numeric" min={0} step={10} aria-label={`${serviceName(s)} ${t('colPrice')}`}
                    value={s.price} onChange={(e) => setService(s.id, { price: num(e.target.value, 0) })} />
                </td>
                <td>
                  <input type="number" inputMode="numeric" min={30} step={30} aria-label={`${serviceName(s)} ${t('colDuration')}`}
                    value={s.durationMin} onChange={(e) => setService(s.id, { durationMin: num(e.target.value, 30) })} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section aria-labelledby="s-data">
        <h2 id="s-data">{t('setData')}</h2>
        <div className="row-actions">
          {IS_DEMO && <button type="button" className="btn btn--outline" onClick={async () => { if (confirm(t('confirmSample'))) await repo.loadSample(); }}>{t('loadSample')}</button>}
          <button type="button" className="btn btn--outline" onClick={async () => {
            const all = await repo.listAllBookings();
            downloadText('hook-menclub-bookings.csv', bookingsToCsv(all, cfg), 'text/csv;charset=utf-8');
          }}>{t('exportCsv')}</button>
          {IS_DEMO && <button type="button" className="btn btn--solid" onClick={async () => {
            if (confirm(t('confirmReset'))) { await repo.resetAll(); setCfg(await repo.getConfig()); }
          }}>{t('resetData')}</button>}
        </div>
      </section>

      <section aria-labelledby="s-log">
        <h2 id="s-log">{t('setLog')}</h2>
        <p className="muted small">{t('setLogHelp')}</p>
        {log.length === 0 ? <p className="muted">{t('logEmpty')}</p> : (
          <ul className="log">
            {log.slice(0, 10).map((m, i) => (
              <li key={i}><b>{m.channel.toUpperCase()} → {m.to}</b> · {m.kind} · {m.bookingCode}<pre>{m.text}</pre></li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
