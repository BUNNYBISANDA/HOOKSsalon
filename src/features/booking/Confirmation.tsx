import { useState } from 'react';
import { SHOP } from '@/shared/config/shop';
import { confirmationMessage } from '@/services/automation/messages';
import { fmtPrice } from '@/shared/lib/format';
import { useConfig } from '@/services/data/hooks';
import { useAuth } from '@/services/auth';
import { downloadText } from '@/shared/lib/download';
import { fmtDateLong, fmtTime } from '@/shared/lib/time';
import { useLang } from '@/shared/i18n/LangContext';
import type { Booking } from '@/shared/types';
import { buildIcs } from './ics';
import { bookingService } from '@/shared/lib/selection';

export function Confirmation({ booking: b, onAnother }: { booking: Booking; onAnother: () => void }) {
  const { t, lang, serviceName, barberName } = useLang();
  const cfg = useConfig();
  const auth = useAuth();
  const [copied, setCopied] = useState(false);
  const service = cfg ? bookingService(b, cfg.services) : undefined;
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

  return (
    <div className="confirmation" role="status" aria-live="polite">
      <p className="eyebrow">{t('bookEyebrow')}</p>
      <h2 className="h2" id="book-title">{t('confTitle')}</h2>
      <p className="muted">{t('confLead')}</p>
      {b.email && (
        <p className="notice" role="status">
          {t('confEmailSent', { email: b.email })}{auth.demo ? ` ${t('confEmailDemo')}` : ''}
        </p>
      )}

      <div className="code-box">
        <span className="eyebrow eyebrow--plain">{t('sCode')}</span>
        <strong className="code-box__code">{b.code}</strong>
        <button type="button" className="btn btn--outline btn--sm" onClick={copy}>
          {copied ? t('copied') : t('copyCode')}
        </button>
      </div>

      <dl className="summary">
        <div><dt>{t('sService')}</dt><dd>{sName}</dd></div>
        <div><dt>{t('sDay')}</dt><dd>{fmtDateLong(b.date, lang)}</dd></div>
        <div><dt>{t('sTime')}</dt><dd>{fmtTime(b.startMin)}–{fmtTime(b.endMin)}</dd></div>
        <div><dt>{t('sChair')}</dt><dd>{chair}</dd></div>
        <div><dt>{t('sPrice')}</dt><dd>฿{fmtPrice(b.price, b.pricePlus)}</dd></div>
        <div><dt>{t('sName')}</dt><dd>{b.customerName}</dd></div>
      </dl>

      <div className="actions">
        <button
          type="button"
          className="btn btn--solid"
          onClick={() => downloadText(`hook-menclub-${b.code}.ics`, buildIcs(b, sName, chair), 'text/calendar;charset=utf-8')}
        >
          {t('addCal')}
        </button>
        <a className="btn btn--outline" href={SHOP.lineUrl} target="_blank" rel="noopener noreferrer">
          {t('msgLine')}
        </a>
      </div>

      <h3 className="eyebrow eyebrow--plain preview-title">{t('previewTitle')}</h3>
      <pre className="message-preview" lang={lang}>{confirmationMessage({ booking: b, service, barber }, lang)}</pre>
      <p className="muted small">{t('previewNote')}</p>

      <button type="button" className="btn btn--outline" onClick={onAnother}>{t('bookAnother')}</button>
    </div>
  );
}
