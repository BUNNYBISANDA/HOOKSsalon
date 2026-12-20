import { useLang } from '@/shared/i18n/LangContext';
import { IconScissors } from '@/shared/components/Icons';

/** Spinning barber pole, pure CSS. */
export function BarberPole({ className = '' }: { className?: string }) {
  return (
    <div className={`pole ${className}`} aria-hidden="true">
      <div className="pole__cap" />
      <div className="pole__tube"><div className="pole__stripes" /></div>
      <div className="pole__cap" />
    </div>
  );
}

/** Infinite scrolling ticker of services. */
export function Marquee() {
  const { t } = useLang();
  // Repeat the list so one loop section is always wider than the screen; the track then slides exactly
  // one section (-50%) and restarts invisibly, with no gap at the end on wide monitors.
  const base = t('marquee').split('|');
  const words = Array.from({ length: 4 }, () => base).flat();
  const row = (k: string) => (
    <div className="marquee__row" aria-hidden={k === 'b' ? true : undefined} key={k}>
      {words.map((w, i) => (
        <span className="marquee__item" key={i}>
          {w}
          <IconScissors className="marquee__icon" />
        </span>
      ))}
    </div>
  );
  return (
    <div className="marquee" role="presentation">
      <div className="marquee__track">{row('a')}{row('b')}</div>
    </div>
  );
}
