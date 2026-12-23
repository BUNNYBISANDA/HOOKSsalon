import { washCoveredByPerm } from '@/shared/lib/selection';
import { useState } from 'react';
import type { CSSProperties } from 'react';
import { IconCheck, IconClock } from '@/shared/components/Icons';
import { useLang } from '@/shared/i18n/LangContext';
import { fmtDuration, fmtPrice } from '@/shared/lib/format';
import type { Service } from '@/shared/types';
import { ServiceArt } from './ServiceArt';

interface Props {
  services: Service[];
  selected: string[];
  multi: boolean;
  onToggle: (s: Service) => void;
}

/** One category at a time as a tile grid, so the whole menu is visible without scrolling. */
export function ServiceStep({ services, selected, multi, onToggle }: Props) {
  const { t, serviceName, serviceNote } = useLang();
  const groups = [
    { key: 'main' as const, title: t('wzCuts'), note: '', items: services.filter((s) => s.group === 'main') },
    { key: 'perm' as const, title: t('permTitle'), note: t('permNote'), items: services.filter((s) => s.group === 'perm') },
  ].filter((g) => g.items.length > 0);
  // Open on the category that already has a choice (e.g. a perm picked in the walkthrough).
  const [tab, setTab] = useState(() => services.find((s) => selected.includes(s.id))?.group ?? 'main');
  const group = groups.find((g) => g.key === tab) ?? groups[0];
  if (!group) return <p className="wz-empty">{t('wzNoServices')}</p>;
  return (
    <>
      <div className="wz-seg wz-seg--slide" role="group" aria-label={t('wzCategory')} style={{ '--n': groups.length, '--i': groups.indexOf(group) } as CSSProperties}>
        {groups.map((g) => {
          const n = g.items.filter((s) => selected.includes(s.id)).length;
          return (
            <button key={g.key} type="button" aria-pressed={g.key === group.key} onClick={() => setTab(g.key)}>
              {g.title}{n > 0 ? <b className="wz-badge">{n}</b> : null}
            </button>
          );
        })}
      </div>
      {selected.length > 1 && selected.includes('wash-set') && <p className="wz-hint">{t('selOneWash')}</p>}
      {group.note && <p className="wz-hint">{group.note}</p>}
      <div key={group.key} className="wz-tiles" role="group" aria-label={group.title}>
        {group.items.map((s) => {
          const on = selected.includes(s.id);
          const covered = multi && washCoveredByPerm(selected, s.id);
          return (
            <button key={s.id} type="button" disabled={covered} aria-pressed={on} data-single={multi ? undefined : ''} className="wz-tile" onClick={() => onToggle(s)}>
              <ServiceArt id={s.id} />
              <span className="wz-mark" aria-hidden="true">{on ? <IconCheck /> : null}</span>
              <span className="wz-tile__text">
                <span className="wz-tile__name">{serviceName(s)}</span>
                {serviceNote(s) ? <span className="wz-row__sub">{serviceNote(s)}</span> : null}
              </span>
              <span className="wz-tile__time"><IconClock />{fmtDuration(s.durationMin, t('hrUnit'), t('minUnit'))}</span>
              <span className="wz-tile__price">{covered ? t('permWash') : '\u0e3f' + fmtPrice(s.price, s.plus)}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}
