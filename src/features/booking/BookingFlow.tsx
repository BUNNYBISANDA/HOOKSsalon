import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { SHOP } from '@/shared/config/shop';
import { notifyBookingConfirmed, notifyOwnerNewBooking } from '@/services/automation/notifications';
import { BookingError, repo } from '@/services/data';
import { slotStarts, slotState } from '@/shared/lib/availability';
import type { SlotState } from '@/shared/lib/availability';
import { fmtPrice } from '@/shared/lib/format';
import { useBusy, useConfig } from '@/services/data/hooks';
import { useNow } from '@/shared/lib/useNow';
import { isValidThaiPhone, normalizePhone } from '@/shared/lib/phone';
import { fmtDateLong, fmtDayNum, fmtMonthShort, fmtTime, fmtWeekdayShort, nextDays } from '@/shared/lib/time';
import { useLang } from '@/shared/i18n/LangContext';
import { getHashParam } from '@/app/router';
import type { StringKey } from '@/shared/i18n/strings';
import type { Booking, Service } from '@/shared/types';

type Mode = 'barber' | 'station' | 'any';

function Step({ n, title, locked, children }: { n: number; title: string; locked: boolean; children: ReactNode }) {
  const { t } = useLang();
  return (
    <section className={`step ${locked ? 'is-locked' : ''}`} aria-labelledby={`step-${n}`}>
      <h3 className="step__title" id={`step-${n}`}>
        <span className="step__num">{String(n).padStart(2, '0')}</span>
        {title}
      </h3>
      {locked ? <p className="muted small step__locked">{t('locked')}</p> : children}
    </section>
  );
}

const ERROR_KEY: Record<string, StringKey> = {
  SLOT_TAKEN: 'errTaken',
  PAST: 'errPast',
  AFTER_HOURS: 'errHours',
};

export function BookingFlow({ onBooked }: { onBooked: (b: Booking) => void }) {
  const { t, lang, serviceName, serviceNote, barberName } = useLang();
  const cfg = useConfig();
  const now = useNow();
  const days = useMemo(() => nextDays(now.date, SHOP.bookingWindowDays), [now.date]);

  // `#/book?service=<id>` (from the walkthrough) preselects a service
  const [serviceId, setServiceId] = useState<string | null>(() => getHashParam('service'));
  const [mode, setMode] = useState<Mode | null>(null);
  const [stationId, setStationId] = useState<number | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);

  const busy = useBusy(date ?? days[0]);
  const service: Service | undefined = cfg?.services.find((s) => s.id === serviceId);
  const step1 = !!service;
  const step2 = step1 && (mode === 'any' || (mode !== null && stationId !== null));
  const step3 = step2 && date !== null;
  const targetStation = mode === 'any' ? null : stationId;

  const states = useMemo(() => {
    const map = new Map<number, SlotState>();
    if (!service || !date || !busy) return map;
    for (const s of slotStarts()) {
      map.set(s, slotState({ date, startMin: s, durationMin: service.durationMin, stationId: targetStation, busy, now }));
    }
    return map;
  }, [service, date, busy, targetStation, now]);

  // Drop a chosen time that is no longer available (service / chair / day changed, or someone else booked it)
  useEffect(() => {
    if (time !== null && states.size > 0 && states.get(time) !== 'ok') setTime(null);
  }, [states, time]);

  const step4 = step3 && time !== null;
  const anyOpen = [...states.values()].some((s) => s === 'ok');
  const nameErr = attempted && name.trim().length === 0;
  const phoneErr = attempted && !isValidThaiPhone(phone);

  const chairText = (id: number | null) => {
    if (id === null) return t('modeAny');
    const b = cfg?.barbers.find((x) => x.stationId === id);
    return `${t('station', { n: id })}${b ? ` · ${barberName(b)}` : ''}`;
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (submitting || !cfg || !service || !date || time === null) return;
    setAttempted(true);
    setError(null);
    if (name.trim().length === 0) return nameRef.current?.focus();
    if (!isValidThaiPhone(phone)) return phoneRef.current?.focus();
    setSubmitting(true);
    try {
      // The data layer re-checks everything atomically; this is the "re-check at confirmation time".
      const booking = await repo.createBooking({
        serviceId: service.id,
        date,
        startMin: time,
        stationId: targetStation,
        customerName: name,
        phone,
        note,
        source: 'web',
      });
      const ctx = {
        booking,
        service,
        barber: cfg.barbers.find((b) => b.id === booking.barberId),
      };
      void notifyBookingConfirmed(ctx, lang);
      void notifyOwnerNewBooking(ctx);
      onBooked(booking);
    } catch (err) {
      if (err instanceof BookingError) {
        setError(t(ERROR_KEY[err.code] ?? 'errGeneric'));
        if (err.code === 'SLOT_TAKEN' || err.code === 'PAST') setTime(null);
        if (err.code === 'INVALID_PHONE') setAttempted(true);
      } else {
        setError(t('errGeneric'));
      }
    } finally {
      setSubmitting(false);
    }
  }

  const barbers = cfg?.barbers ?? [];
  const main = cfg?.services.filter((s) => s.group === 'main') ?? [];
  const perm = cfg?.services.filter((s) => s.group === 'perm') ?? [];

  const serviceBtn = (s: Service) => (
    <button
      key={s.id}
      type="button"
      role="radio"
      aria-checked={serviceId === s.id}
      className="choice choice--row"
      onClick={() => setServiceId(s.id)}
    >
      <span className="choice__main">
        {serviceName(s)}
        {serviceNote(s) ? <span className="choice__sub"> ({serviceNote(s)})</span> : null}
        <span className="choice__sub choice__sub--block">{t('durationApprox', { n: s.durationMin })}</span>
      </span>
      <span className="choice__price">{fmtPrice(s.price, s.plus)}</span>
    </button>
  );

  return (
    <form onSubmit={submit} noValidate>
      <p className="eyebrow">{t('bookEyebrow')}</p>
      <h2 className="h2" id="book-title">{t('bookTitle')}</h2>
      <p className="muted">{t('bookLead')}</p>

      <Step n={1} title={t('step1')} locked={false}>
        <div role="radiogroup" aria-label={t('step1')} className="choice-list">
          {main.map(serviceBtn)}
          {perm.length > 0 && <p className="eyebrow eyebrow--plain choice-list__label">{t('permTitle')} · {t('permNote')}</p>}
          {perm.map(serviceBtn)}
        </div>
      </Step>

      <Step n={2} title={t('step2')} locked={!step1}>
        <div role="radiogroup" aria-label={t('step2')} className="segmented">
          {(['barber', 'station', 'any'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => setMode(m)}
            >
              {t(m === 'barber' ? 'modeBarber' : m === 'station' ? 'modeStation' : 'modeAny')}
            </button>
          ))}
        </div>
        {mode === 'barber' && (
          <div role="radiogroup" aria-label={t('modeBarber')} className="cards">
            {barbers.map((b) => (
              <button key={b.id} type="button" role="radio" aria-checked={stationId === b.stationId} className="choice choice--card" onClick={() => setStationId(b.stationId)}>
                <span className="choice__main">{barberName(b)}</span>
                <span className="choice__sub">{t('station', { n: b.stationId })}</span>
              </button>
            ))}
          </div>
        )}
        {mode === 'station' && (
          <div role="radiogroup" aria-label={t('modeStation')} className="cards">
            {SHOP.stationIds.map((id) => {
              const b = barbers.find((x) => x.stationId === id);
              return (
                <button key={id} type="button" role="radio" aria-checked={stationId === id} className="choice choice--card" onClick={() => setStationId(id)}>
                  <span className="choice__main">{t('station', { n: id })}</span>
                  <span className="choice__sub">{b ? barberName(b) : '—'}</span>
                </button>
              );
            })}
          </div>
        )}
        {mode === 'any' && <p className="muted">{t('anyHelp')}</p>}
      </Step>

      <Step n={3} title={t('step3')} locked={!step2}>
        <div role="radiogroup" aria-label={t('step3')} className="days">
          {days.map((d, i) => (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={date === d}
              aria-label={fmtDateLong(d, lang)}
              className="day"
              onClick={() => setDate(d)}
            >
              <span className="day__wd">{i === 0 ? t('today') : fmtWeekdayShort(d, lang)}</span>
              <span className="day__num">{fmtDayNum(d)}</span>
              <span className="day__mo">{fmtMonthShort(d, lang)}</span>
            </button>
          ))}
        </div>
      </Step>

      <Step n={4} title={t('step4')} locked={!step3}>
        <p className="muted small">{t('timeLegend')}</p>
        <div role="radiogroup" aria-label={t('step4')} className="times">
          {slotStarts().map((s) => {
            const st = states.get(s) ?? 'taken';
            const ok = st === 'ok';
            return (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={time === s}
                disabled={!ok}
                aria-label={ok ? fmtTime(s) : `${fmtTime(s)} ${t('slotUnavailable')}`}
                className="time"
                onClick={() => setTime(s)}
              >
                {fmtTime(s)}
              </button>
            );
          })}
        </div>
        {states.size > 0 && !anyOpen && <p className="notice" role="status">{t('noTimes')}</p>}
      </Step>

      <Step n={5} title={t('step5')} locked={!step4}>
        <div className="field">
          <label htmlFor="f-name">{t('fName')}</label>
          <input id="f-name" ref={nameRef} name="name" autoComplete="name" value={name} maxLength={80}
            onChange={(e) => setName(e.target.value)} aria-invalid={nameErr} aria-describedby={nameErr ? 'f-name-err' : undefined} />
          {nameErr && <p className="field__err" id="f-name-err" role="alert">{t('errName')}</p>}
        </div>
        <div className="field">
          <label htmlFor="f-phone">{t('fPhone')}</label>
          <input id="f-phone" ref={phoneRef} name="tel" type="tel" inputMode="tel" autoComplete="tel" placeholder="099 059 2205"
            value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={phoneErr}
            aria-describedby={phoneErr ? 'f-phone-err' : undefined} />
          {phoneErr && <p className="field__err" id="f-phone-err" role="alert">{t('errPhone')}</p>}
        </div>
        <div className="field">
          <label htmlFor="f-note">{t('fNote')}</label>
          <textarea id="f-note" rows={2} maxLength={200} placeholder={t('fNotePh')} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </Step>

      <Step n={6} title={t('step6')} locked={!step4}>
        {service && date && time !== null && (
          <dl className="summary">
            <div><dt>{t('sService')}</dt><dd>{serviceName(service)}</dd></div>
            <div><dt>{t('sDay')}</dt><dd>{fmtDateLong(date, lang)}</dd></div>
            <div><dt>{t('sTime')}</dt><dd>{fmtTime(time)}–{fmtTime(time + service.durationMin)}</dd></div>
            <div><dt>{t('sChair')}</dt><dd>{chairText(targetStation)}</dd></div>
            <div><dt>{t('sPrice')}</dt><dd>฿{fmtPrice(service.price, service.plus)}</dd></div>
            {normalizePhone(phone) && <div><dt>{t('sPhone')}</dt><dd>{phone}</dd></div>}
          </dl>
        )}
        <p className="muted small">{t('confirmHint')}</p>
        {error && <p className="notice notice--error" role="alert">{error}</p>}
        <button type="submit" className="btn btn--solid btn--block" disabled={submitting || !step4}>
          {submitting ? t('confirming') : t('confirmBtn')}
        </button>
      </Step>
    </form>
  );
}
