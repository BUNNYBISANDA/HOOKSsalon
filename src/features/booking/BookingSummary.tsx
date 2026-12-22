import { useLang } from '@/shared/i18n/LangContext';
import { fmtDuration, fmtPrice } from '@/shared/lib/format';
import { fmtDateShort, fmtTime } from '@/shared/lib/time';
import type { Appointment } from './details';
import { ScissorsArt } from './ServiceArt';
import type { StepNo } from './wizard';

interface Props {
  a: Appointment;
  onEdit: (n: StepNo) => void;
  onRemove: (id: string) => void;
}

/** The body of the appointment ticket. With no service there is no visit yet, so nothing else is claimed. */
export function BookingSummary({ a, onEdit, onRemove }: Props) {
  const { t, lang, serviceName } = useLang();
  const { picked } = a;
  const has = picked.count > 0;
  const row = (label: string, value: string | null, step: StepNo) => (
    <div key={label}>
      <dt>{label}</dt>
      <dd key={value ?? ''}>
        {has && value
          ? <button type="button" onClick={() => onEdit(step)} aria-label={`${t('wzEdit')} ${label}: ${value}`}>{value}<small>{t('wzEdit')}</small></button>
          : <span>{t('wzNotSelected')}</span>}
      </dd>
    </div>
  );

  return (
    <div className="wz-receipt">
      {has ? (
        <ul className="wz-lines" data-lenis-prevent>
          {picked.items.map((s) => (
            <li key={s.id} className="wz-line">
              <span>{serviceName(s)}</span><i /><b>฿{fmtPrice(s.price, s.plus)}</b>
              <button type="button" className="wz-remove" aria-label={t('selRemove', { name: serviceName(s) })} onClick={() => onRemove(s.id)}>×</button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="wz-receipt__empty">
          <ScissorsArt />
          <strong>{t('wzStartsHere')}</strong>
          <p>{t('wzStartsSub')}</p>
        </div>
      )}
      <dl className="wz-facts">
        {!has && row(t('wzNav1'), null, 1)}
        {row(t('wzBarber'), a.barber, 2)}
        {has && a.chair && row(t('sChair'), a.chair, 2)}
        {row(t('sDay'), a.date ? fmtDateShort(a.date, lang) : null, 3)}
        {row(t('sTime'), has && a.date && a.time !== null ? `${fmtTime(a.time)}–${fmtTime(a.time + picked.durationMin)}` : null, 3)}
        {has && <div><dt>{t('selDuration')}</dt><dd><span className="is-set">{fmtDuration(picked.durationMin, t('hrUnit'), t('minUnit'))}</span></dd></div>}
      </dl>
      <div className="wz-cut" aria-hidden="true"><ScissorsArt /></div>
      <div className="wz-total" aria-live="polite">
        <span>{t('wzEstTotal')}</span>
        <b key={picked.total}>{picked.variable ? <small>{t('selFrom')} </small> : null}฿{fmtPrice(picked.total, picked.variable)}</b>
      </div>
      {picked.variable && <p className="wz-total__note">{t('selVariable')}</p>}
    </div>
  );
}
