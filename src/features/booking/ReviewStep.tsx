import { useState } from 'react';
import type { ReactNode } from 'react';
import { useLang } from '@/shared/i18n/LangContext';
import { fmtDuration, fmtPrice } from '@/shared/lib/format';
import { formatPhone } from '@/shared/lib/phone';
import { fmtDateLong, fmtTime } from '@/shared/lib/time';
import type { CustomerProfile } from '@/shared/types';
import type { Appointment } from './details';
import { TicketHead } from './TicketHead';
import type { StepNo } from './wizard';

export const NOTE_MAX = 200;

interface Props {
  a: Appointment;
  me: CustomerProfile | null;
  note: string;
  onNote: (v: string) => void;
  onEdit: (n: StepNo) => void;
}

/** The whole appointment on one ticket: a row per card, so it is read at a glance and fits the screen. */
export function ReviewStep({ a, me, note, onNote, onEdit }: Props) {
  const { t, lang, serviceName } = useLang();
  const { picked } = a;
  const [noting, setNoting] = useState(note !== '');
  const row = (title: string, step: StepNo, children: ReactNode) => (
    <div className="wz-item">
      <p className="wz-item__label">{title}</p>
      <div className="wz-item__value">{children}</div>
      <button type="button" className="wz-link" onClick={() => onEdit(step)} aria-label={`${t('wzEdit')}: ${title}`}>{t('wzEdit')}</button>
    </div>
  );

  return (
    <div className="wz-review">
      <div className="wz-ticket">
        <TicketHead />
        {row(t('sService'), 1, picked.items.map((s) => (
          <p key={s.id} className="wz-line"><span>{serviceName(s)}</span><i /><b>฿{fmtPrice(s.price, s.plus)}</b></p>
        )))}
        {row(t('wzBarber'), 2, <p><b>{a.barber}</b> · {a.chair ?? t('wzChairLater')}</p>)}
        {row(t('wzNav3'), 3, a.date && a.time !== null ? <>
          <p><b>{fmtDateLong(a.date, lang)}</b></p>
          <p>{fmtTime(a.time)}–{fmtTime(a.time + picked.durationMin)} · {fmtDuration(picked.durationMin, t('hrUnit'), t('minUnit'))}</p>
        </> : null)}
        <div className="wz-ticket__total">
          <span>{t('wzEstimate')}</span>
          <b>{picked.variable ? `${t('selFrom')} ` : ''}฿{fmtPrice(picked.total, picked.variable)}</b>
        </div>
      </div>

      {me && (
        <div className="wz-who">
          <span>
            <small>{t('bookAs')}</small>
            <strong>{me.name}</strong>
            <small>{formatPhone(me.phone)} · {me.email}</small>
          </span>
          <a className="wz-link" href="#/account">{t('bookAsEdit')}</a>
        </div>
      )}
      {noting ? (
        <div className="field wz-note">
          <label htmlFor="f-note">{t('fNote')} <span className="wz-count">{note.length}/{NOTE_MAX}</span></label>
          <textarea id="f-note" rows={2} autoFocus={note === ''} maxLength={NOTE_MAX} placeholder={t('fNotePh')} value={note} onChange={(e) => onNote(e.target.value)} />
        </div>
      ) : (
        <button type="button" className="wz-link" onClick={() => setNoting(true)}>+ {t('fNote')}</button>
      )}
    </div>
  );
}
