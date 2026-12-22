import { useEffect, useState } from 'react';
import { repo } from '@/services/data';
import { fmtPrice } from '@/shared/lib/format';
import { formatPhone } from '@/shared/lib/phone';
import { fmtDateLong, fmtTime } from '@/shared/lib/time';
import { useLang } from '@/shared/i18n/LangContext';
import type { StringKey } from '@/shared/i18n/strings';
import type { Booking, BookingStatus, ShopConfig } from '@/shared/types';
import { Modal } from './Modal';
import { bookingService } from '@/shared/lib/selection';

export const STATUSES: Array<[BookingStatus, StringKey]> = [
  ['confirmed', 'stConfirmed'],
  ['arrived', 'stArrived'],
  ['done', 'stDone'],
  ['no-show', 'stNoShow'],
  ['cancelled', 'stCancelled'],
];
export const SOURCE_KEY: Record<Booking['source'], StringKey> = {
  web: 'srcWeb', 'walk-in': 'srcWalkIn', phone: 'srcPhone', line: 'srcLine',
};

export function BookingModal({ booking: b, config, onClose }: { booking: Booking; config: ShopConfig; onClose: () => void }) {
  const { t, lang, serviceName, barberName } = useLang();
  const [stats, setStats] = useState({ visits: 0, noShows: 0 });
  useEffect(() => { void repo.customerStats(b.phone).then(setStats); }, [b.phone, b.status]);
  const svc = bookingService(b, config.services);
  const barber = config.barbers.find((x) => x.id === b.barberId);

  return (
    <Modal title={`${b.code} · ${b.customerName}`} onClose={onClose}>
      <dl className="summary" style={{ maxWidth: 'none' }}>
        <div><dt>{t('sService')}</dt><dd>{svc ? serviceName(svc) : b.serviceId}</dd></div>
        <div><dt>{t('sDay')}</dt><dd>{fmtDateLong(b.date, lang)}</dd></div>
        <div><dt>{t('sTime')}</dt><dd>{fmtTime(b.startMin)}–{fmtTime(b.endMin)}</dd></div>
        <div><dt>{t('sChair')}</dt><dd>{t('station', { n: b.stationId })}{barber ? ` · ${barberName(barber)}` : ''}</dd></div>
        <div><dt>{t('sPrice')}</dt><dd>฿{fmtPrice(b.price, b.pricePlus)}</dd></div>
        <div><dt>{t('fSource')}</dt><dd>{t(SOURCE_KEY[b.source])}</dd></div>
        {b.phone && <div><dt>{t('sPhone')}</dt><dd><a href={`tel:${b.phone}`}>{formatPhone(b.phone)}</a></dd></div>}
        {b.note && <div><dt>{t('fNote')}</dt><dd>{b.note}</dd></div>}
      </dl>
      {b.phone && (
        <p className="muted small">
          {t('customerVisits', { n: stats.visits })} · {t('customerNoShows', { n: stats.noShows })}
        </p>
      )}
      <div className="status-picker" role="group" aria-label="Status">
        {STATUSES.map(([s, key]) => (
          <button key={s} type="button" aria-pressed={b.status === s}
            onClick={async () => { await repo.setStatus(b.id, s); onClose(); }}>
            {t(key)}
          </button>
        ))}
      </div>
    </Modal>
  );
}
