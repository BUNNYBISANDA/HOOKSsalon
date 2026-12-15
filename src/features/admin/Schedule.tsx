import { useMemo, useState } from 'react';
import { CLOSE_MIN, OPEN_MIN, STEP_MIN, slotStarts } from '@/shared/lib/availability';
import { fmtPrice } from '@/shared/lib/format';
import { useBookings, useConfig } from '@/services/data/hooks';
import { useNow } from '@/shared/lib/useNow';
import { addDays, fmtDateLong, fmtTime } from '@/shared/lib/time';
import { SHOP } from '@/shared/config/shop';
import { useLang } from '@/shared/i18n/LangContext';
import type { Booking } from '@/shared/types';
import { AddBookingModal } from './AddBookingModal';
import { BookingModal, STATUSES } from './BookingModal';

const ROW_H = 44;
const toY = (min: number) => ((min - OPEN_MIN) / STEP_MIN) * ROW_H;

export function Schedule() {
  const { t, lang, serviceName, barberName } = useLang();
  const now = useNow();
  const cfg = useConfig();
  const [date, setDate] = useState(() => now.date);
  const list = useBookings(date);
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState<{ stationId: number; startMin: number } | null>(null);

  const active = useMemo(() => (list ?? []).filter((b) => b.status !== 'cancelled'), [list]);
  const cancelled = (list?.length ?? 0) - active.length;
  const revenue = active.filter((b) => b.status !== 'no-show').reduce((s, b) => s + b.price, 0);
  const isToday = date === now.date;
  const next: Booking | undefined = active
    .filter((b) => b.status === 'confirmed' && (date > now.date || (isToday && b.endMin > now.minutes)))
    .sort((a, b) => a.startMin - b.startMin)[0];
  const opened = list?.find((b) => b.id === openId) ?? null;
  const svcOf = (b: Booking) => cfg?.services.find((s) => s.id === b.serviceId);

  if (!cfg) return null;
  const starts = slotStarts();
  const statusKey = (b: Booking) => STATUSES.find(([s]) => s === b.status)![1];

  return (
    <div>
      <div className="day-nav">
        <button type="button" className="btn btn--outline" onClick={() => setDate(addDays(date, -1))} aria-label={t('prevDay')}>←</button>
        <button type="button" className="btn btn--outline" onClick={() => setDate(now.date)} disabled={isToday}>{t('todayBtn')}</button>
        <button type="button" className="btn btn--outline" onClick={() => setDate(addDays(date, 1))} aria-label={t('nextDay')}>→</button>
        <h2 className="day-nav__label" aria-live="polite">{fmtDateLong(date, lang)}</h2>
      </div>

      <div className="stats">
        <div className="stat">
          <div className="stat__label">{t('sumBookings')}</div>
          <div className="stat__value">{active.length}</div>
          {cancelled > 0 && <div className="stat__sub">{t('sumCancelled', { n: cancelled })}</div>}
        </div>
        <div className="stat">
          <div className="stat__label">{t('sumRevenue')}</div>
          <div className="stat__value">฿{fmtPrice(revenue)}</div>
        </div>
        <div className="stat">
          <div className="stat__label">{t('sumNext')}</div>
          <div className="stat__value">{next ? fmtTime(next.startMin) : t('sumNone')}</div>
          {next && <div className="stat__sub">{next.customerName} · {t('station', { n: next.stationId })}</div>}
        </div>
      </div>

      <div className="sched" style={{ ['--row-h' as string]: `${ROW_H}px` }}>
        <div className="sched__inner">
          <div className="sched__head" />
          {SHOP.stationIds.map((id) => {
            const barber = cfg.barbers.find((b) => b.stationId === id);
            return (
              <div className="sched__head" key={id}>
                <b>{t('station', { n: id })}</b>
                <span>{barber ? barberName(barber) : '—'}</span>
              </div>
            );
          })}

          <div className="sched__times" aria-hidden="true">
            {[...starts, CLOSE_MIN].map((m) => (
              <div className="sched__time" key={m} style={{ top: toY(m) }}>{fmtTime(m)}</div>
            ))}
          </div>

          {SHOP.stationIds.map((id) => (
            <div className="sched__col" key={id}>
              {starts.map((m) => (
                <button key={m} type="button" className="slot"
                  aria-label={t('slotAddAria', { station: t('station', { n: id }), time: fmtTime(m) })}
                  onClick={() => setAdding({ stationId: id, startMin: m })} />
              ))}
              {active.filter((b) => b.stationId === id).map((b) => {
                const s = svcOf(b);
                return (
                  <button key={b.id} type="button" className={`block block--${b.status}`}
                    style={{ top: toY(b.startMin) + 1, height: toY(b.endMin) - toY(b.startMin) - 2 }}
                    onClick={() => setOpenId(b.id)}
                    aria-label={`${fmtTime(b.startMin)} ${b.customerName} ${s ? serviceName(s) : ''} ${t(statusKey(b))}`}>
                    <b>{fmtTime(b.startMin)} {b.customerName}</b>
                    <span>{s ? serviceName(s) : b.serviceId}</span>
                    <span className="block__status">{t(statusKey(b))}</span>
                  </button>
                );
              })}
              {isToday && now.minutes >= OPEN_MIN && now.minutes <= CLOSE_MIN && (
                <div className="now-line" data-label={id === 1 ? fmtTime(now.minutes) : ''} style={{ top: toY(now.minutes) }} aria-hidden="true" />
              )}
            </div>
          ))}
        </div>
      </div>

      {opened && <BookingModal booking={opened} config={cfg} onClose={() => setOpenId(null)} />}
      {adding && <AddBookingModal config={cfg} date={date} {...adding} onClose={() => setAdding(null)} />}
    </div>
  );
}
