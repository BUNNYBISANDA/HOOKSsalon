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

// Both languages use the same service order.
const bandIcons = [
  <IconScissors className="marquee__icon" />,
  <path d="M5 3h14v4H5zM8 3v2m4-2v2m4-2v2M6 7l2 12q.3 2 2 2h4q1.7 0 2-2l2-12m-6 4v4" />,
  <path d="M2 4h15v5H5L2 7zM17 6h5L7 21q-3 1-3-2L17 9M6 7h8" />,
  <path d="M3 6c5-6 9 6 16 0M3 12c5-6 9 6 18-1M3 18c5-6 9 6 16 0" />,
  <><path d="M2 6l13-3a5.5 5.5 0 1 1 0 11L2 11zm10 8-2 7h4l2-7M6 6v5"/><circle cx="16" cy="8.5" r="2"/></>,
  <path d="M4 5h16v16H4zM8 3v4m8-4v4M4 10h16m-11 5 2 2 4-4"/>,
  <><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></>,
];

function BandIcon({ index }: { index: number }) {
  if (!index) return bandIcons[0];
  return <svg className="marquee__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{bandIcons[index]}</svg>;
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
          <BandIcon index={i % bandIcons.length} />
        </span>
      ))}
    </div>
  );
  return (
    <div className="marquee" aria-hidden="true">
      <div className="marquee__track">{row('a')}{row('b')}</div>
    </div>
  );
}
