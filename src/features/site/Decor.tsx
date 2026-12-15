import { useLang } from '../../i18n/LangContext';
import { IconComb, IconRazor, IconScissors } from './Icons';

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
  const words = t('marquee').split('|');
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

/** Floating tools drifting behind the hero. */
export function FloatingTools() {
  return (
    <div className="floaters" aria-hidden="true">
      <IconScissors className="floater f1" />
      <IconRazor className="floater f2" />
      <IconComb className="floater f3" />
      <IconScissors className="floater f4" />
    </div>
  );
}
