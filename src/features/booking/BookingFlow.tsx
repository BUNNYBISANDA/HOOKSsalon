import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { SHOP } from '@/shared/config/shop';
import { logBookingEmails, notifyBookingConfirmed, notifyOwnerNewBooking } from '@/services/automation/notifications';
import { useAuth } from '@/services/auth';
import { BookingError, repo } from '@/services/data';
import { composite, sanitize } from '@/shared/lib/selection';
import { clearDraft, getDraft, setDraft } from './draft';
import { slotStarts, slotState } from '@/shared/lib/availability';
import type { SlotState } from '@/shared/lib/availability';
import { fmtPrice } from '@/shared/lib/format';
import { useBusy, useConfig } from '@/services/data/hooks';
import { useNow } from '@/shared/lib/useNow';
import { formatPhone, normalizePhone } from '@/shared/lib/phone';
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
  NOT_SIGNED_IN: 'errSignIn',
  PROFILE_INCOMPLETE: 'errSignIn',
};

export function BookingFlow({ onBooked }: { onBooked: (b: Booking) => void }) {
  const { t, lang, serviceName, serviceNote, barberName } = useLang();
  const cfg = useConfig();
  const auth = useAuth();
  const me = auth.profile;
  const now = useNow();
  const days = useMemo(() => nextDays(now.date, SHOP.bookingWindowDays), [now.date]);

  // The walkthrough catalogue leaves its choice in the booking draft; `#/book?service=<id>` (a direct link) wins over it.
  const multi = repo.capabilities.multiService;
  const [serviceIds, setServiceIds] = useState<string[]>(() => {
    const link = getHashParam('service');
    return link ? [link] : getDraft().serviceIds;
  });
  const [mode, setMode] = useState<Mode | null>(null);
  const [stationId, setStationId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const seeded = useRef(false);
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const busy = useBusy(date ?? days[0]);
  // The several chosen services act as one: summed price and duration decide the free time slots.
  const service: Service | undefined = cfg ? composite(serviceIds, cfg.services) : undefined;
  const step1 = !!service;

  // Once the catalogue is known: re-validate the carried-over choice and restore the preferred barber.
  useEffect(() => {
    if (!cfg || seeded.current) return;
    seeded.current = true;
    const clean = sanitize(serviceIds, cfg.services, multi);
    if (clean.length !== serviceIds.length) {
      setServiceIds(clean);
      if (serviceIds.length > 0) setNotice(t('selRevalidated'));
    }
    if (clean.length === 0) return;
    const b = cfg.barbers.find((x) => x.id === getDraft().barberId);
    if (b) { setMode('barber'); setStationId(b.stationId); }
    else setMode('any');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg]);

  const changeServices = (next: string[]) => {
    setServiceIds(next);
    setNotice(null);
    setDraft({ serviceIds: next, barberId: getDraft().barberId });
  };
  const toggleService = (s: Service) => {
    if (serviceIds.includes(s.id)) return changeServices(serviceIds.filter((x) => x !== s.id));
    if (!multi) return changeServices([s.id]);
    changeServices([...serviceIds, s.id]);
  };
  const pickBarber = (b: { id: number; stationId: number }) => { setStationId(b.stationId); setDraft({ serviceIds, barberId: b.id }); };
  const pickMode = (m: Mode) => {
    setMode(m);
    if (m === 'any') setDraft({ serviceIds, barberId: null });
  };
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

  const chairText = (id: number | null) => {
    if (id === null) return t('modeAny');
    const b = cfg?.barbers.find((x) => x.stationId === id);
    return `${t('station', { n: id })}${b ? ` · ${barberName(b)}` : ''}`;
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (submitting || !cfg || !service || !date || time === null) return;
    setError(null);
    if (!me || !auth.user) return void (window.location.hash = '#/login?next=%2Fbook');
    setSubmitting(true);
    try {
      // The data layer re-checks everything atomically; this is the "re-check at confirmation time".
      const booking = await repo.createBooking({
        serviceId: serviceIds[0],
        ...(serviceIds.length > 1 ? { serviceIds } : {}),
        date,
        startMin: time,
        stationId: targetStation,
        customerName: me.name,
        phone: me.phone,
        email: me.email,
        userId: auth.user.id,
        note,
        source: 'web',
      });
      const ctx = {
        booking: { ...booking, email: me.email, userId: auth.user.id },
        service,
        barber: cfg.barbers.find((b) => b.id === booking.barberId),
      };
      void notifyBookingConfirmed(ctx, lang);
      void notifyOwnerNewBooking(ctx);
      // Demo: show the emails in the log. With Supabase the database webhook sends the real ones.
      if (auth.demo) void logBookingEmails(ctx, lang);
      clearDraft();
      onBooked(ctx.booking);
    } catch (err) {
      if (err instanceof BookingError) {
        setError(t(ERROR_KEY[err.code] ?? 'errGeneric'));
        if (err.code === 'SLOT_TAKEN' || err.code === 'PAST') setTime(null);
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
      role={multi ? 'checkbox' : 'radio'}
      aria-checked={serviceIds.includes(s.id)}
      className="choice choice--row"
      onClick={() => toggleService(s)}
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
        <p className="muted small">{multi ? t('selMulti') : t('selSingle')}</p>
        {notice && <p className="notice" role="status">{notice}</p>}
        <div role={multi ? 'group' : 'radiogroup'} aria-label={t('step1')} className="choice-list">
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
              onClick={() => pickMode(m)}
            >
              {t(m === 'barber' ? 'modeBarber' : m === 'station' ? 'modeStation' : 'modeAny')}
            </button>
          ))}
        </div>
        {mode === 'barber' && (
          <div role="radiogroup" aria-label={t('modeBarber')} className="cards">
            {barbers.map((b) => (
              <button key={b.id} type="button" role="radio" aria-checked={stationId === b.stationId} className="choice choice--card" onClick={() => pickBarber(b)}>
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
        {me && (
          <div className="booking-as">
            <span className="booking-as__who">
              <small>{t('bookAs')}</small>
              <strong>{me.name}</strong>
              <small>{formatPhone(me.phone)} · {me.email}</small>
            </span>
            <a className="btn btn--outline btn--sm" href="#/account">{t('bookAsEdit')}</a>
          </div>
        )}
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
            {me && normalizePhone(me.phone) && <div><dt>{t('sPhone')}</dt><dd>{formatPhone(me.phone)}</dd></div>}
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
