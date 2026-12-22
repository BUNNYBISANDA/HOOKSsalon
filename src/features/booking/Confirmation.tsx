import { useEffect, useRef, useState } from 'react';
import { MAPS_DIRECTIONS_URL, SHOP } from '@/shared/config/shop';
import { confirmationMessage } from '@/services/automation/messages';
import { fmtPrice } from '@/shared/lib/format';
import { useConfig } from '@/services/data/hooks';
import { useAuth } from '@/services/auth';
import { downloadText } from '@/shared/lib/download';
import { fmtDateLong, fmtTime } from '@/shared/lib/time';
import { useLang } from '@/shared/i18n/LangContext';
import { IconCheck } from '@/shared/components/Icons';
import { Wordmark } from '@/shared/components/Wordmark';
import type { Booking } from '@/shared/types';
import { buildIcs } from './ics';
import { bookingService, summarize } from '@/shared/lib/selection';

/** The icon's scissors split at the pivot so the two blades can close. */
function Snips() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
      <g className="wz-blade wz-blade--a"><circle cx="6" cy="6" r="2.6" /><path d="M8 7.6 20 17" /></g>
      <g className="wz-blade wz-blade--b"><circle cx="6" cy="18" r="2.6" /><path d="M8 16.4 20 7" /></g>
    </svg>
  );
}

/** Shown only for a booking the data layer has saved. */
export function Confirmation({ booking: b, onAnother }: { booking: Booking; onAnother: () => void }) {
  const { t, lang, serviceName, barberName } = useLang();
  const cfg = useConfig();
  const auth = useAuth();
  const [copied, setCopied] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);

  const service = cfg ? bookingService(b, cfg.services) : undefined;
  const items = cfg ? summarize(b.serviceIds?.length ? b.serviceIds : [b.serviceId], cfg.services).items : [];
  const barber = cfg?.barbers.find((x) => x.id === b.barberId);
  const sName = service ? serviceName(service) : b.serviceId;
  const chair = `${t('station', { n: b.stationId })}${barber ? ` · ${barberName(barber)}` : ''}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(b.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard unavailable (e.g. file://) – the code is visible anyway */
    }
  };
  const line = (label: string, value: string, key = label) => (
    <div className="wz-line" key={key}><span>{label}</span><i /><b>{value}</b></div>
  );

  return (
    <div className="wz-done">
      <div className="wz-done__cut" aria-hidden="true"><span><Snips /></span></div>
      <header className="wz-done__head" role="status">
        <span className="wz-done__check" aria-hidden="true"><IconCheck /></span>
        <h2 className="wz-title" id="book-title" ref={heading} tabIndex={-1}>{t('confTitle')}</h2>
        <p className="wz-sub">{t('confLead')}</p>
      </header>

      <div className="wz-ticket wz-done__ticket">
        <Wordmark size="sm" />
        <div className="wz-code">
          <small>{t('sCode')}</small>
          <strong>{b.code}</strong>
          <button type="button" className="wz-link" onClick={copy}>{copied ? t('copied') : t('copyCode')}</button>
        </div>
        <div className="wz-ticket__section">
          {line(t('sDay'), fmtDateLong(b.date, lang))}
          {line(t('sTime'), `${fmtTime(b.startMin)}–${fmtTime(b.endMin)}`)}
          {line(t('sChair'), chair)}
          {line(t('sName'), b.customerName)}
        </div>
        <div className="wz-ticket__section">
          {/* Prices can change in Admin, so the saved total below is the figure that counts. */}
          {items.length > 0 ? items.map((s) => <p key={s.id} className="wz-done__service">{serviceName(s)}</p>) : <p className="wz-done__service">{sName}</p>}
        </div>
        <div className="wz-ticket__total">
          <span>{t('wzEstimate')}</span>
          <b>{b.pricePlus ? `${t('selFrom')} ` : ''}฿{fmtPrice(b.price, b.pricePlus)}</b>
        </div>
        <p className="wz-done__where"><strong>{SHOP.name}</strong><br />{lang === 'th' ? SHOP.addressTh : SHOP.addressEn}</p>
      </div>

      {b.email && <p className="notice">{t('confEmailSent', { email: b.email })}{auth.demo ? ` ${t('confEmailDemo')}` : ''}</p>}

      <div className="wz-done__actions">
        <button type="button" className="btn btn--solid" onClick={() => downloadText(`hook-menclub-${b.code}.ics`, buildIcs(b, sName, chair), 'text/calendar;charset=utf-8')}>
          {t('addCal')}
        </button>
        <a className="btn btn--outline" href={MAPS_DIRECTIONS_URL} target="_blank" rel="noopener noreferrer">{t('wzDirections')}</a>
        <a className="btn btn--outline" href="#/account">{t('wzMyBookings')}</a>
        <a className="btn btn--outline" href="#/">{t('wzHome')}</a>
      </div>

      <p className="wz-done__more">
        <a className="wz-link" href={SHOP.lineUrl} target="_blank" rel="noopener noreferrer">{t('msgLine')}</a>
        <button type="button" className="wz-link" onClick={onAnother}>{t('bookAnother')}</button>
      </p>

      <details className="wz-done__message">
        <summary>{t('previewTitle')}</summary>
        <pre className="message-preview" lang={lang}>{confirmationMessage({ booking: b, service, barber }, lang)}</pre>
        <p className="muted small">{t('previewNote')}</p>
      </details>
    </div>
  );
}
