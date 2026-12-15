import { useState } from 'react';
import type { FormEvent } from 'react';
import { BookingError, repo } from '@/services/data';
import { notifyBookingConfirmed } from '@/services/automation/notifications';
import { slotStarts } from '@/shared/lib/availability';
import { fmtTime } from '@/shared/lib/time';
import { isValidThaiPhone } from '@/shared/lib/phone';
import { useLang } from '@/shared/i18n/LangContext';
import type { BookingSource, ShopConfig } from '@/shared/types';
import { Modal } from './Modal';

const SOURCES: Array<[BookingSource, 'srcWalkIn' | 'srcPhone' | 'srcLine']> = [
  ['walk-in', 'srcWalkIn'], ['phone', 'srcPhone'], ['line', 'srcLine'],
];

/** Staff booking (walk-in / phone / LINE). Goes through the same conflict check as the public flow. */
export function AddBookingModal(p: { config: ShopConfig; date: string; stationId: number; startMin: number; onClose: () => void }) {
  const { t, lang, serviceName } = useLang();
  const [serviceId, setServiceId] = useState(p.config.services[0].id);
  const [startMin, setStartMin] = useState(p.startMin);
  const [source, setSource] = useState<BookingSource>('walk-in');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (phone.trim() && !isValidThaiPhone(phone)) return setError(t('errPhone'));
    try {
      const b = await repo.createBooking({
        serviceId, date: p.date, startMin, stationId: p.stationId, source, staff: true,
        customerName: name.trim() || t('walkInName'), phone, note,
      });
      if (b.phone) void notifyBookingConfirmed({ booking: b, service: p.config.services.find((s) => s.id === serviceId), barber: p.config.barbers.find((x) => x.id === b.barberId) }, lang);
      p.onClose();
    } catch (err) {
      const code = err instanceof BookingError ? err.code : '';
      setError(code === 'SLOT_TAKEN' ? t('errTaken') : code === 'AFTER_HOURS' ? t('errHours') : t('errGeneric'));
    }
  }

  return (
    <Modal title={t('addBookingFor', { station: t('station', { n: p.stationId }), time: fmtTime(p.startMin) })} onClose={p.onClose}>
      <form onSubmit={submit} noValidate>
        <div className="field" style={{ marginBottom: 12 }}>
          <label htmlFor="a-svc">{t('sService')}</label>
          <select id="a-svc" value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
            {p.config.services.map((s) => (
              <option key={s.id} value={s.id}>{serviceName(s)} · {s.durationMin} {t('minutes')}</option>
            ))}
          </select>
        </div>
        <div className="field" style={{ marginBottom: 12 }}>
          <label htmlFor="a-start">{t('fStart')}</label>
          <select id="a-start" value={startMin} onChange={(e) => setStartMin(Number(e.target.value))}>
            {slotStarts().map((s) => <option key={s} value={s}>{fmtTime(s)}</option>)}
          </select>
        </div>
        <div className="field" style={{ marginBottom: 12 }}>
          <label htmlFor="a-src">{t('fSource')}</label>
          <select id="a-src" value={source} onChange={(e) => setSource(e.target.value as BookingSource)}>
            {SOURCES.map(([v, k]) => <option key={v} value={v}>{t(k)}</option>)}
          </select>
        </div>
        <div className="field" style={{ marginBottom: 12 }}>
          <label htmlFor="a-name">{t('fName')}</label>
          <input id="a-name" value={name} maxLength={80} placeholder={t('walkInName')} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="field" style={{ marginBottom: 12 }}>
          <label htmlFor="a-phone">{t('fPhoneOptional')}</label>
          <input id="a-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        <div className="field" style={{ marginBottom: 12 }}>
          <label htmlFor="a-note">{t('fNote')}</label>
          <input id="a-note" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
        </div>
        {error && <p className="notice notice--error" role="alert">{error}</p>}
        <button type="submit" className="btn btn--solid btn--block">{t('add')}</button>
      </form>
    </Modal>
  );
}

