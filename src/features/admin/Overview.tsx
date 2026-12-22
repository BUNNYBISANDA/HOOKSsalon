import { useMemo } from 'react';
import { fmtPrice } from '@/shared/lib/format';
import { useBookings, useConfig } from '@/services/data/hooks';
import { useNow } from '@/shared/lib/useNow';
import { fmtTime } from '@/shared/lib/time';
import { useLang } from '@/shared/i18n/LangContext';
import { useA } from './adminStrings';
import { IcArrowRight, IcBookings, IcDone, IcNext, IcRevenue } from './AdminIcons';
import { dayKpis, greetingPart } from './kpi';
import { bookingService } from '@/shared/lib/selection';
import type { Booking } from '@/shared/types';

/** Tiny monochrome bar sparkline: real bookings per opening hour. */
function Spark({ data, label }: { data: number[]; label: string }) {
  const max = Math.max(1, ...data);
  return (
    <svg className="kpi__spark" viewBox={`0 0 ${data.length * 6} 20`} preserveAspectRatio="none" role="img" aria-label={label}>
      {data.map((v, i) => {
        const h = v === 0 ? 1.5 : 3 + (v / max) * 16;
        return <rect key={i} x={i * 6 + 1} y={20 - h} width="4" height={h} rx="0.5" fill="currentColor" opacity={v === 0 ? 0.25 : 1} />;
      })}
    </svg>
  );
}

export function Overview({ name, onOpenSchedule }: { name: string | null; onOpenSchedule: (bookingId?: string) => void }) {
  const a = useA();
  const { t, serviceName } = useLang();
  const now = useNow();
  const cfg = useConfig();
  const list = useBookings(now.date);
  const k = useMemo(() => (list ? dayKpis(list, now.minutes, true, false) : null), [list, now.minutes]);
  if (!k || !cfg || !list) return <div className="adm__skeleton" aria-busy="true" />;

  const part = greetingPart(now.minutes);
  const hello = a(part === 'morning' ? 'greetMorning' : part === 'afternoon' ? 'greetAfternoon' : 'greetEvening');
  const next = k.next;
  const svcName = (b: Booking) => { const s = bookingService(b, cfg.services); return s ? serviceName(s) : b.serviceId; };
  const upcoming = list
    .filter((b) => (b.status === 'confirmed' || b.status === 'arrived') && b.endMin > now.minutes)
    .sort((x, y) => x.startMin - y.startMin || x.stationId - y.stationId)
    .slice(0, 5);

  return (
    <div className="ov">
      <section className="ov__hello">
        <h2>{hello}{name ? `, ${name}` : ''}</h2>
        <p>{a('greetSub')}</p>
      </section>

      <section className="kpis" aria-label={a('overviewTitle')}>
        <button type="button" className="kpi" onClick={() => onOpenSchedule()}>
          <span className="kpi__head"><IcBookings /> {a('kpiBookings')}</span>
          <span className="kpi__value">{k.bookings}</span>
          <span className="kpi__sub">
            {a('kpiBookingsSub', { n: k.remaining })}{k.cancelled > 0 ? ` · ${a('kpiBookingsCancelled', { n: k.cancelled })}` : ''}
          </span>
          <Spark data={k.perHour.map((h) => h.count)} label={a('perHourLabel')} />
        </button>

        <button type="button" className="kpi" onClick={() => onOpenSchedule()}>
          <span className="kpi__head"><IcRevenue /> {a('kpiRevenue')}</span>
          <span className="kpi__value">฿{fmtPrice(k.estimatedRevenue)}</span>
          <span className="kpi__sub">{a('kpiRevenueSub')}</span>
        </button>

        <button type="button" className="kpi" onClick={() => onOpenSchedule()}>
          <span className="kpi__head"><IcDone /> {a('kpiCompleted')}</span>
          <span className="kpi__value">{k.completed}</span>
          <span className="kpi__sub">{a('kpiCompletedSub', { n: k.bookings })}</span>
        </button>

        <button type="button" className="kpi" onClick={() => onOpenSchedule(next?.id)}>
          <span className="kpi__head"><IcNext /> {a('kpiNext')}</span>
          <span className="kpi__value">{next ? fmtTime(next.startMin) : a('kpiNextNone')}</span>
          <span className="kpi__sub">{next ? `${next.customerName} · ${svcName(next)}` : a('kpiNextNoneSub')}</span>
        </button>
      </section>

      <section className="ov__panel" aria-labelledby="ov-next">
        <div className="ov__panel-head">
          <h3 id="ov-next">{a('recent')}</h3>
          <button type="button" className="adm__link" onClick={() => onOpenSchedule()}>{a('viewSchedule')} <IcArrowRight width={16} height={16} /></button>
        </div>
        {upcoming.length === 0 ? <p className="adm__empty">{a('recentEmpty')}</p> : (
          <ul className="ov__list">
            {upcoming.map((b) => (
              <li key={b.id}>
                <button type="button" className="ov__row" onClick={() => onOpenSchedule(b.id)}>
                  <b className="ov__time">{fmtTime(b.startMin)}</b>
                  <span className="ov__who">{b.customerName}</span>
                  <span className="ov__what">{svcName(b)}</span>
                  <span className="ov__chair">{a('atChair', { n: b.stationId })}</span>
                  <span className="ov__status">{t(b.status === 'arrived' ? 'stArrived' : 'stConfirmed')}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
