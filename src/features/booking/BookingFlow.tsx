import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { SHOP } from '@/shared/config/shop';
import { logBookingEmails, notifyBookingConfirmed, notifyOwnerNewBooking } from '@/services/automation/notifications';
import { useAuth } from '@/services/auth';
import { BookingError, repo } from '@/services/data';
import { composite, sanitize, summarize } from '@/shared/lib/selection';
import { slotStarts, slotState } from '@/shared/lib/availability';
import type { Interval, SlotState } from '@/shared/lib/availability';
import { fmtDuration, fmtPrice } from '@/shared/lib/format';
import { useConfig } from '@/services/data/hooks';
import { useNow } from '@/shared/lib/useNow';
import { nextDays } from '@/shared/lib/time';
import { IconArrow, IconChevron } from '@/shared/components/Icons';
import { useLang } from '@/shared/i18n/LangContext';
import { getHashParam } from '@/app/router';
import type { StringKey } from '@/shared/i18n/strings';
import type { Booking, Service } from '@/shared/types';
import { clearDraft, getDraft, setDraft } from './draft';
import type { Mode } from './draft';
import { entryStep, maxStep } from './wizard';
import type { StepNo } from './wizard';
import { useWindowBusy } from './useWindowBusy';
import type { Appointment } from './details';
import { BookingProgress } from './BookingProgress';
import { BookingSummary } from './BookingSummary';
import { ServiceStep } from './ServiceStep';
import { TicketHead } from './TicketHead';
import { BarberStep } from './BarberStep';
import { DateTimeStep } from './DateTimeStep';
import { ReviewStep } from './ReviewStep';

const ERROR_KEY: Record<string, StringKey> = {
  SLOT_TAKEN: 'errTaken',
  PAST: 'errPast',
  AFTER_HOURS: 'errHours',
  NOT_SIGNED_IN: 'errSignIn',
  PROFILE_INCOMPLETE: 'errSignIn',
};

const HEADINGS: Record<StepNo, [StringKey, StringKey]> = {
  1: ['wzTitle1', 'wzSub1'],
  2: ['wzTitle2', 'wzSub2'],
  3: ['wzTitle3', 'wzSub3'],
  4: ['wzTitle4', 'confirmHint'],
};

const EYEBROWS: Record<StepNo, StringKey> = { 1: 'wzEyebrow1', 2: 'wzEyebrow2', 3: 'wzEyebrow3', 4: 'wzEyebrow4' };

/** Card transition: the old card leaves, then the new one arrives. Keep in step with booking.css. */
const OUT_MS = 140;
const IN_MS = 260;

export function BookingFlow({ onBooked }: { onBooked: (b: Booking) => void }) {
  const { t, lang, barberName } = useLang();
  const cfg = useConfig();
  const auth = useAuth();
  const me = auth.profile;
  const now = useNow();
  const days = useMemo(() => nextDays(now.date, SHOP.bookingWindowDays), [now.date]);
  const multi = repo.capabilities.multiService;

  // The draft is the one record of the choice; the walkthrough writes it and `#/book?service=<id>` wins over it.
  const [seed] = useState(getDraft);
  const [serviceIds, setServiceIds] = useState<string[]>(() => {
    const link = getHashParam('service');
    return link ? [link] : seed.serviceIds;
  });
  const [mode, setMode] = useState<Mode | null>(seed.mode ?? (seed.barberId !== null ? 'barber' : null));
  const [barberId, setBarberId] = useState<number | null>(seed.barberId);
  const [chairId, setChairId] = useState<number | null>(seed.stationId ?? null);
  const [date, setDate] = useState<string | null>(seed.date && days.includes(seed.date) ? seed.date : null);
  const [time, setTime] = useState<number | null>(seed.date && days.includes(seed.date) ? seed.time ?? null : null);
  const [note, setNote] = useState(seed.note ?? '');

  const [ready, setReady] = useState(false);
  const [step, setStep] = useState<StepNo>(1);
  const [phase, setPhase] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const sending = useRef(false);
  const done = useRef(false);

  const { busy, failed, reload } = useWindowBusy(days);

  const barber = mode === 'barber' ? cfg?.barbers.find((b) => b.id === barberId) : undefined;
  const station = mode === 'barber' ? barber?.stationId ?? null : mode === 'station' ? chairId : null;
  const picked = useMemo(() => summarize(serviceIds, cfg?.services ?? []), [serviceIds, cfg]);
  // The several chosen services act as one: summed price and duration decide the free time slots.
  const service: Service | undefined = cfg ? composite(serviceIds, cfg.services) : undefined;
  const hasWho = mode === 'any' || station !== null;
  const progress = { hasService: !!service, hasWho, hasSlot: date !== null && time !== null };
  const reachable = maxStep(progress);

  const slotsFor = useCallback((day: string, dayBusy: Interval[]) => {
    const map = new Map<number, SlotState>();
    if (!service) return map;
    for (const s of slotStarts()) map.set(s, slotState({ date: day, startMin: s, durationMin: service.durationMin, stationId: station, busy: dayBusy, now }));
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [service?.durationMin, station, now]);

  const open = useMemo(() => {
    if (!busy || !service || days.some((d) => !busy.has(d))) return null;
    return new Map(days.map((d) => [d, [...slotsFor(d, busy.get(d)!).values()].includes('ok')]));
  }, [busy, service, days, slotsFor]);
  const states = useMemo(() => {
    const dayBusy = date ? busy?.get(date) : undefined;
    return date && dayBusy ? slotsFor(date, dayBusy) : new Map<number, SlotState>();
  }, [busy, date, slotsFor]);
  const timeOk = time !== null && states.get(time) === 'ok';

  /* ---------- moving between cards ---------- */
  const timers = useRef<number[]>([]);
  const moving = useRef(false);
  const stepRef = useRef<StepNo>(1);
  const depth = useRef(0);
  const root = useRef<HTMLFormElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusNext = useRef(false);

  const show = useCallback((n: StepNo) => {
    timers.current.forEach(clearTimeout);
    const from = stepRef.current;
    stepRef.current = n;
    setSummaryOpen(false);
    const arrive = () => {
      focusNext.current = true;
      setStep(n);
      const top = root.current?.getBoundingClientRect().top ?? 0;
      if (top < 0) window.scrollTo({ top: window.scrollY + top - 96 });
    };
    if (n === from || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      moving.current = false;
      setPhase('');
      return arrive();
    }
    const dir = n > from ? 'fwd' : 'back';
    moving.current = true;
    setPhase(`is-out-${dir}`);
    timers.current = [
      window.setTimeout(() => { arrive(); setPhase(`is-in-${dir}`); }, OUT_MS),
      window.setTimeout(() => { moving.current = false; setPhase(''); }, OUT_MS + IN_MS),
    ];
  }, []);

  /** A customer-driven move: ignored while a card is still travelling, and remembered for the Back button. */
  const go = (n: StepNo) => {
    if (moving.current || submitting || n === stepRef.current) return;
    window.history.pushState({ hookStep: n }, '');
    depth.current += 1;
    show(n);
  };

  const reachableRef = useRef(reachable);
  reachableRef.current = reachable;
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const n = (e.state as { hookStep?: StepNo } | null)?.hookStep;
      if (!n || sending.current) return;
      depth.current = Math.max(0, depth.current - 1);
      show(Math.min(n, reachableRef.current) as StepNo);
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      timers.current.forEach(clearTimeout);
    };
  }, [show]);

  useEffect(() => {
    if (!focusNext.current) return;
    focusNext.current = false;
    heading.current?.focus({ preventScroll: true });
  }, [step]);

  // Once the catalogue is known: re-validate the carried-over choice and open the right card.
  useEffect(() => {
    if (!cfg || ready) return;
    const clean = sanitize(serviceIds, cfg.services, multi);
    if (clean.length !== serviceIds.length) {
      setServiceIds(clean);
      if (serviceIds.length > 0) setNotice(t('selRevalidated'));
    }
    const known = mode !== 'barber' || cfg.barbers.some((b) => b.id === barberId);
    const chose = mode !== null && known && (mode !== 'station' || chairId !== null);
    if (!known) { setMode(null); setBarberId(null); }
    if (clean.length > 0 && (mode === null || !known)) setMode('any');
    const start = entryStep({ hasService: clean.length > 0, hasWho: chose, chose, hasSlot: date !== null && time !== null });
    stepRef.current = start;
    setStep(start);
    window.history.replaceState({ hookStep: start }, '');
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg]);

  // Keep the draft current, so a sign-in, profile edit or reload loses nothing.
  useEffect(() => {
    if (!ready || done.current) return;
    setDraft({
      serviceIds,
      barberId: mode === 'barber' ? barberId : null,
      mode: mode ?? undefined,
      stationId: mode === 'station' && chairId !== null ? chairId : undefined,
      date: date ?? undefined,
      time: time ?? undefined,
      note: note || undefined,
    });
  }, [ready, serviceIds, mode, barberId, chairId, date, time, note]);

  // Drop a chosen time that is no longer available (service / chair / day changed, or someone else booked it)
  useEffect(() => {
    if (sending.current || done.current || time === null || states.size === 0 || states.get(time) === 'ok') return;
    setTime(null);
    setNotice(t('wzTimeGone'));
    if (stepRef.current === 4) show(3);
  }, [states, time, show, t]);

  const toggleService = (s: Service) => {
    setNotice(null);
    if (serviceIds.includes(s.id)) setServiceIds(serviceIds.filter((x) => x !== s.id));
    else setServiceIds(multi ? [...serviceIds, s.id] : [s.id]);
  };
  const removeService = (id: string) => { setNotice(null); setServiceIds((ids) => ids.filter((x) => x !== id)); };
  const pickDate = (d: string) => { setNotice(null); setError(null); setDate(d); };
  const pickTime = (m: number) => { setNotice(null); setError(null); setTime(m); };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (step !== 4 || moving.current || sending.current || !cfg || !service || !date || time === null || !timeOk) return;
    setError(null);
    if (!me || !auth.user) return void (window.location.hash = '#/login?next=%2Fbook');
    sending.current = true;
    setSubmitting(true);
    try {
      // The data layer re-checks everything atomically; this is the "re-check at confirmation time".
      const booking = await repo.createBooking({
        serviceId: serviceIds[0],
        ...(serviceIds.length > 1 ? { serviceIds } : {}),
        date,
        startMin: time,
        stationId: station,
        customerName: me.name,
        phone: me.phone,
        email: me.email,
        userId: auth.user.id,
        note,
        source: 'web',
      });
      done.current = true;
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
      // Forget the card-by-card history, so Back leaves the booking page instead of replaying it.
      if (depth.current > 0) window.history.go(-depth.current);
      onBooked(ctx.booking);
    } catch (err) {
      sending.current = false;
      const code = err instanceof BookingError ? err.code : '';
      setError(t(ERROR_KEY[code] ?? 'errGeneric'));
      if (code === 'SLOT_TAKEN' || code === 'PAST' || code === 'AFTER_HOURS') {
        setTime(null);
        reload();
        show(3);
      }
    } finally {
      setSubmitting(false);
    }
  }

  const appointment: Appointment = {
    picked,
    barber: mode === 'any' ? t('wzAny') : barber ? barberName(barber) : mode === 'station' && chairId !== null ? nameAt(chairId) : null,
    chair: station !== null ? t('station', { n: station }) : null,
    date,
    time,
  };
  function nameAt(id: number) {
    const b = cfg?.barbers.find((x) => x.stationId === id);
    return b ? barberName(b) : null;
  }

  const [titleKey, subKey] = HEADINGS[step];
  const canContinue = step === 1 ? !!service : step === 2 ? hasWho : timeOk;
  const total = picked.count > 0 ? `฿${fmtPrice(picked.total, picked.variable)}` : '';

  return (
    <form ref={root} className="wz" onSubmit={submit} noValidate>
      <h2 className="wz-sr" id="book-title">{t('bookTitle')}</h2>
      <BookingProgress step={step} reachable={submitting ? step : reachable} onGo={go} />

      <div className={`wz-grid ${step === 4 ? 'is-review' : ''}`}>
        <div className="wz-main">
          <div className="wz-card" aria-busy={!ready}>
            {!ready ? <p className="wz-loading" role="status">{t('wzChecking')}</p> : (
              <div className={`wz-panel ${phase}`} key={step}>
                <p className="wz-eyebrow"><span className="wz-sr">{t('wzStepOf', { n: step })}. </span>0{step} / {t(EYEBROWS[step])}</p>
                <h3 className="wz-title" ref={heading} tabIndex={-1}>{t(titleKey)}</h3>
                <p className="wz-sub">{t(step === 1 && !multi ? 'selSingle' : subKey)}</p>
                {notice && <p className="notice" role="status">{notice}</p>}
                {error && <p className="notice notice--error" role="alert">{error}</p>}

                {step === 1 && <ServiceStep services={cfg!.services} selected={serviceIds} multi={multi} onToggle={toggleService} />}
                {step === 2 && (
                  <BarberStep
                    barbers={cfg!.barbers}
                    mode={mode}
                    barberId={barberId}
                    chairId={chairId}
                    onAny={() => { setMode('any'); setBarberId(null); }}
                    onMode={(m) => setMode(m)}
                    onBarber={(b) => { setMode('barber'); setBarberId(b.id); }}
                    onChair={(id) => { setMode('station'); setChairId(id); setBarberId(null); }}
                  />
                )}
                {step === 3 && (
                  <DateTimeStep days={days} open={open} failed={failed} onRetry={reload} date={date} time={time} states={states} onDate={pickDate} onTime={pickTime} />
                )}
                {step === 4 && <ReviewStep a={appointment} me={me} note={note} onNote={setNote} onEdit={go} />}
              </div>
            )}
          </div>

          <div className="wz-dock">
            {picked.count > 0 && step < 4 && (
              <div className="wz-mobile-summary">
                {summaryOpen && <div id="wz-sheet" className="wz-sheet" data-lenis-prevent><BookingSummary a={appointment} onEdit={go} onRemove={removeService} /></div>}
                <button type="button" className="wz-strip" aria-expanded={summaryOpen} aria-controls="wz-sheet" onClick={() => setSummaryOpen(!summaryOpen)}>
                  <span>{t('selCount', { n: picked.count })} · {fmtDuration(picked.durationMin, t('hrUnit'), t('minUnit'))}</span>
                  <b>{total}</b>
                  <IconChevron />
                </button>
              </div>
            )}
            <div className="wz-nav">
              {/* Always present, so the buttons never move when the selection changes. */}
              <p className="wz-nav__info">
                {picked.count > 0 ? <>
                  <strong>{picked.count === 1 ? t('wzOneSelected') : t('wzNSelected', { n: picked.count })}</strong>
                  <span>{t('selDuration')}: {fmtDuration(picked.durationMin, t('hrUnit'), t('minUnit'))}</span>
                </> : <span>{t('selHint')}</span>}
              </p>
              {step > 1 && (
                <button type="button" className="btn btn--outline wz-back" disabled={submitting} onClick={() => go((step - 1) as StepNo)}>{t('wzBack')}</button>
              )}
              {/* Distinct keys: a Continue button must never turn into the submit button under the pointer. */}
              {step < 4 ? (
                <button key="next" type="button" className="btn btn--solid wz-next" disabled={!ready || !canContinue} onClick={() => go((step + 1) as StepNo)}>
                  {t('selContinue')}{total ? <span className="wz-next__total"> · {total}</span> : null} <IconArrow className="btn__icon" />
                </button>
              ) : (
                <button key="confirm" type="submit" className="btn btn--solid wz-next" disabled={submitting || !timeOk}>
                  {submitting ? t('confirming') : t('confirmBtn')} <IconArrow className="btn__icon" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* The review ticket is the summary, so the side panel steps aside for it. */}
        {step < 4 && (
          <aside className="wz-aside" aria-labelledby="wz-aside-title">
            <TicketHead id="wz-aside-title" />
            <BookingSummary a={appointment} onEdit={go} onRemove={removeService} />
          </aside>
        )}
      </div>
    </form>
  );
}
