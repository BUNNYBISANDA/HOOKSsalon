import { useEffect, useState } from 'react';
import { readOutbox } from '@/services/automation/notifications';
import type { LogEntry } from '@/services/automation/notifications';
import { repo } from '@/services/data';
import { downloadText } from '@/shared/lib/download';
import { useConfig } from '@/services/data/hooks';
import { STATION_IDS } from '@/shared/lib/availability';
import { useLang } from '@/shared/i18n/LangContext';
import type { ShopConfig } from '@/shared/types';
import { bookingsToCsv } from './csv';

export function Settings() {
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
          <thead><tr><th>#</th><th>{t('setBarberName')}</th><th>{t('setBarberStation')}</th></tr></thead>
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
              </tr>
            ))}
          </tbody>
        </table>
      </section>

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
          <button type="button" className="btn btn--outline" onClick={async () => { if (confirm(t('confirmSample'))) await repo.loadSample(); }}>{t('loadSample')}</button>
          <button type="button" className="btn btn--outline" onClick={async () => {
            const all = await repo.listAllBookings();
            downloadText('hook-menclub-bookings.csv', bookingsToCsv(all, cfg), 'text/csv;charset=utf-8');
          }}>{t('exportCsv')}</button>
          <button type="button" className="btn btn--solid" onClick={async () => {
            if (confirm(t('confirmReset'))) { await repo.resetAll(); setCfg(await repo.getConfig()); }
          }}>{t('resetData')}</button>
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
