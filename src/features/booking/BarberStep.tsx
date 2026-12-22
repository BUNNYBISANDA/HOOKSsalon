import { SHOP } from '@/shared/config/shop';
import { IconCheck, IconScissors } from '@/shared/components/Icons';
import { useLang } from '@/shared/i18n/LangContext';
import type { Barber } from '@/shared/types';
import type { Mode } from './draft';
import { BarberArt } from './ServiceArt';

interface Props {
  barbers: Barber[];
  mode: Mode | null;
  barberId: number | null;
  chairId: number | null;
  onAny: () => void;
  onMode: (m: 'barber' | 'station') => void;
  onBarber: (b: Barber) => void;
  onChair: (id: number) => void;
}

/** A barber's initials, or a drawn portrait while the shop has not entered a name. There are no barber photos yet. */
function Portrait({ barber }: { barber?: Barber }) {
  const initials = (barber?.name ?? '').trim().split(/\s+/).slice(0, 2).map((w) => [...w][0]).join('');
  return <span className="wz-portrait" aria-hidden="true">{initials ? <b>{initials}</b> : <BarberArt />}</span>;
}

export function BarberStep({ barbers, mode, barberId, chairId, onAny, onMode, onBarber, onChair }: Props) {
  const { t, barberName } = useLang();
  const view = mode === 'station' ? 'station' : 'barber';
  const picked = view === 'station' ? mode === 'station' && chairId !== null : mode === 'barber' && barberId !== null;
  const cards = view === 'barber'
    ? barbers.map((b) => ({ key: b.id, on: mode === 'barber' && barberId === b.id, barber: b as Barber | undefined, title: barberName(b), sub: t('station', { n: b.stationId }), pick: () => onBarber(b) }))
    : SHOP.stationIds.map((id) => {
        const b = barbers.find((x) => x.stationId === id);
        return { key: id, on: mode === 'station' && chairId === id, barber: b, title: t('station', { n: id }), sub: b ? barberName(b) : '—', pick: () => onChair(id) };
      });

  return (
    <>
      <button type="button" className="wz-any" aria-pressed={mode === 'any'} onClick={onAny}>
        <span className="wz-any__icon" aria-hidden="true"><IconScissors /></span>
        <span className="wz-row__main">
          <span className="wz-row__name">{t('wzAny')}</span>
          <span className="wz-row__sub">{t('anyHelp')}</span>
        </span>
        <span className="wz-mark" aria-hidden="true">{mode === 'any' ? <IconCheck /> : null}</span>
      </button>

      <div className="wz-seg" role="group" aria-label={t('wzOrChoose')}>
        <button type="button" aria-pressed={mode !== 'any' && view === 'barber'} onClick={() => onMode('barber')}>{t('modeBarber')}</button>
        <button type="button" aria-pressed={view === 'station'} onClick={() => onMode('station')}>{t('modeStation')}</button>
      </div>

      <div className={`wz-barbers ${picked ? 'has-pick' : ''}`}>
        {cards.map((c) => (
          <button key={`${view}-${c.key}`} type="button" className="wz-barber" aria-pressed={c.on} onClick={c.pick}>
            <Portrait barber={c.barber} />
            <span className="wz-barber__name">{c.title}</span>
            <span className="wz-row__sub">{c.sub}</span>
            <span className="wz-mark" aria-hidden="true">{c.on ? <IconCheck /> : null}</span>
          </button>
        ))}
      </div>
    </>
  );
}
