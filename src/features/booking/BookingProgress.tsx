import { IconCheck } from '@/shared/components/Icons';
import { useLang } from '@/shared/i18n/LangContext';
import type { StepNo } from './wizard';

const LABELS = ['wzNav1', 'wzNav2', 'wzNav3', 'wzNav4'] as const;

export function BookingProgress({ step, reachable, onGo }: { step: StepNo; reachable: StepNo; onGo: (n: StepNo) => void }) {
  const { t } = useLang();
  return (
    <nav className="wz-progress" aria-label={t('wzProgress')}>
      <ol>
        {LABELS.map((key, i) => {
          const n = (i + 1) as StepNo;
          const current = n === step;
          const done = !current && (n < step || n < reachable);
          return (
            <li key={key} className={`${current ? 'is-current' : ''} ${done ? 'is-done' : ''}`}>
              <button type="button" disabled={n > reachable} aria-current={current ? 'step' : undefined} onClick={() => !current && onGo(n)}>
                <span className="wz-progress__dot">{done ? <IconCheck /> : n}</span>
                <span className="wz-progress__label">{t(key)}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
