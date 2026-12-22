import { useEffect, useRef } from 'react';
import { IconChevron } from '@/shared/components/Icons';
import { useLang } from '@/shared/i18n/LangContext';
import { slotStarts } from '@/shared/lib/availability';
import type { SlotState } from '@/shared/lib/availability';
import { fmtDateLong, fmtDayNum, fmtMonthShort, fmtTime, fmtWeekdayShort } from '@/shared/lib/time';
import { periodOf } from './wizard';
import type { Period } from './wizard';

interface Props {
  days: string[];
  /** null = availability still loading; false = no free start time on that day */
  open: ReadonlyMap<string, boolean> | null;
  failed: boolean;
  onRetry: () => void;
  date: string | null;
  time: number | null;
  states: ReadonlyMap<number, SlotState>;
  onDate: (d: string) => void;
  onTime: (m: number) => void;
}

const PERIODS: { id: Period; key: 'wzMorning' | 'wzAfternoon' | 'wzEvening' }[] = [
  { id: 'morning', key: 'wzMorning' },
  { id: 'afternoon', key: 'wzAfternoon' },
  { id: 'evening', key: 'wzEvening' },
];

export function DateTimeStep({ days, open, failed, onRetry, date, time, states, onDate, onTime }: Props) {
  const { t, lang } = useLang();
  const strip = useRef<HTMLDivElement>(null);
  const scroll = (dir: 1 | -1) => strip.current?.scrollBy({ left: dir * strip.current.clientWidth * 0.8, behavior: 'smooth' });

  // Bring a restored date into view without moving the page.
  useEffect(() => {
    const box = strip.current, el = box?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (box && el) box.scrollLeft = el.offsetLeft - box.clientWidth / 2 + el.clientWidth / 2;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const anyOpen = [...states.values()].some((s) => s === 'ok');

  return (
    <>
      <div className="wz-dates">
        <button type="button" className="wz-arrow wz-arrow--prev" aria-label={t('wzEarlier')} onClick={() => scroll(-1)}><IconChevron /></button>
        <div className="wz-dates__strip" ref={strip} role="group" aria-label={t('step3')}>
          {days.map((d, i) => {
            const full = open?.get(d) === false;
            return (
              <button
                key={d}
                type="button"
                className="wz-day"
                aria-pressed={date === d}
                disabled={full}
                aria-label={full ? `${fmtDateLong(d, lang)} ${t('slotUnavailable')}` : fmtDateLong(d, lang)}
                onClick={() => onDate(d)}
              >
                <span className="wz-day__wd">{i === 0 ? t('today') : fmtWeekdayShort(d, lang)}</span>
                <span className="wz-day__num">{fmtDayNum(d)}</span>
                <span className="wz-day__mo">{fmtMonthShort(d, lang)}</span>
                <span className={`wz-day__dot ${open?.get(d) ? 'is-open' : ''}`} aria-hidden="true" />
              </button>
            );
          })}
        </div>
        <button type="button" className="wz-arrow wz-arrow--next" aria-label={t('wzLater')} onClick={() => scroll(1)}><IconChevron /></button>
      </div>

      {failed && (
        <div className="notice notice--error" role="alert">
          {t('wzLoadFail')} <button type="button" className="wz-link" onClick={onRetry}>{t('wzRetry')}</button>
        </div>
      )}
      {!failed && !open && <p className="wz-loading" role="status">{t('wzChecking')}</p>}
      {open && !date && <p className="wz-empty">{t('wzPickDay')}</p>}

      {open && date && (
        <div className="wz-times" key={date}>
          {!anyOpen && <p className="notice" role="status">{t('noTimes')}</p>}
          {anyOpen && PERIODS.map((p) => {
            const slots = slotStarts().filter((s) => periodOf(s) === p.id);
            if (slots.length === 0) return null;
            return (
              <div key={p.id} role="group" aria-label={t(p.key)}>
                <p className="wz-group__title">{t(p.key)}</p>
                <div className="wz-slots">
                  {slots.map((s) => {
                    const ok = states.get(s) === 'ok';
                    return (
                      <button
                        key={s}
                        type="button"
                        className="wz-slot"
                        aria-pressed={time === s && ok}
                        disabled={!ok}
                        aria-label={ok ? fmtTime(s) : `${fmtTime(s)} ${t('slotUnavailable')}`}
                        onClick={() => onTime(s)}
                      >
                        {fmtTime(s)}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
