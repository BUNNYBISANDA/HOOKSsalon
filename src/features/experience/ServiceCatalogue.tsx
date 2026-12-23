import './serviceCatalogue.css';
import { ServiceIcon, SelectionIcons } from './ServiceIcon';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, MouseEvent } from 'react';
import { SHOP } from '@/shared/config/shop';
import { useLang } from '@/shared/i18n/LangContext';
import { fmtDuration, fmtPrice } from '@/shared/lib/format';
import { sanitize, summarize, toggleSelection, washCoveredByPerm } from '@/shared/lib/selection';
import { fmtTime } from '@/shared/lib/time';
import { repo } from '@/services/data';
import { useConfig } from '@/services/data/hooks';
import { setDraft, useDraft } from '@/features/booking';
import type { Barber, Service } from '@/shared/types';
import { IconArrow } from '@/shared/components/Icons';

const baht = (n: number) => `฿${n.toLocaleString('en-US')}`;

/** Counts to a new amount over ~250 ms (instantly when the visitor prefers reduced motion). */
function Money({ value, from }: { value: number; from?: string }) {
  const [shown, setShown] = useState(value);
  const shownRef = useRef(value);
  useEffect(() => {
    const start = shownRef.current;
    if (start === value) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { shownRef.current = value; setShown(value); return; }
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 250);
      const v = Math.round(start + (value - start) * (1 - Math.pow(1 - k, 3)));
      shownRef.current = v;
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span className="money">{from ? `${from} ` : ''}{baht(shown)}</span>;
}

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '·';
  const last = words[words.length - 1];
  if (words.length > 1 && /^\d+$/.test(last)) return Array.from(words[0])[0].toUpperCase() + last;
  return words.slice(0, 2).map((w) => Array.from(w)[0].toUpperCase()).join('');
}

function Row({ s, on, covered, onToggle }: { covered: boolean; s: Service; on: boolean; onToggle: () => void }) {
  const { t, serviceName, serviceNote } = useLang();
  const note = serviceNote(s);
  return (
    <li className="cat-row">
      <button type="button" className={`cat-item ${on ? 'is-on' : ''}`} aria-pressed={on} disabled={covered} onClick={onToggle}>
        <span className="cat-item__mark" aria-hidden="true">
          <svg viewBox="0 0 12 12" className="cat-item__check"><path d="M1.8 6.4 4.8 9.4 10.4 2.8" /></svg>
        </span>
        <span className="menu-item__name">
          {serviceName(s)}
          {note ? <span className="menu-item__note">{note}</span> : null}
        </span>
        <span className="menu-item__leader" aria-hidden="true" />
        <span className="menu-item__price">{covered ? t('permWash') : fmtPrice(s.price, s.plus)}</span>
      </button>
    </li>
  );
}

function Group({ title, note, items, selected, multi, onToggle }: { multi?: boolean; title: string; note?: string; items: Service[]; selected: string[]; onToggle: (s: Service) => void }) {
  return (
    <div className="menu-group">
      <h3 className="menu-group__title">{title}</h3>
      {note && <p className="menu-group__note">{note}</p>}
      <ul className="menu-group__list">
        {items.map((s) => <Row key={s.id} s={s} on={selected.includes(s.id)} covered={!!multi && washCoveredByPerm(selected, s.id)} onToggle={() => onToggle(s)} />)}
      </ul>
    </div>
  );
}

function BarberPicker({ barbers, value, onChange }: { barbers: Barber[]; value: number | null; onChange: (id: number | null) => void }) {
  const { t, barberName } = useLang();
  const options: Array<{ id: number | null; label: string; short: string }> = [
    { id: null, label: t('selAny'), short: t('selAnyShort') },
    ...barbers.map((b) => ({ id: b.id, label: barberName(b), short: initials(barberName(b)) })),
  ];
  const at = Math.max(0, options.findIndex((o) => o.id === value));
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const onKey = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = (at + d + options.length) % options.length;
    onChange(options[n].id);
    refs.current[n]?.focus();
  };
  return (
    <>
      <div role="radiogroup" aria-label={t('selBarberTitle')} className="cat-barbers" onKeyDown={onKey}>
        {options.map((o, i) => (
          <button
            key={o.id ?? 'any'}
            ref={(el) => { refs.current[i] = el; }}
            type="button"
            role="radio"
            aria-checked={i === at}
            aria-label={o.label}
            tabIndex={i === at ? 0 : -1}
            className={`barber-opt ${i === at ? 'is-on' : ''} ${o.id === null ? 'is-any' : ''}`}
            onClick={() => onChange(o.id)}
          >
            <span className="barber-opt__disc">
              <span className="barber-opt__ini">{o.short}</span>
              <svg className="barber-opt__tick" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.2 6.3 4.8 8.9 9.8 3.2" /></svg>
            </span>
          </button>
        ))}
      </div>
      <p className="cat-barber-name" aria-live="polite">{options[at].label}</p>
    </>
  );
}

/**
 * The printed price menu, presented in the shop interior: pick services, see the total and choose a barber.
 * The choice lives in the booking draft (localStorage), so it follows the visitor to sign-in and the booking page.
 */
export function ServiceCatalogue() {
  const { t, serviceName, lang } = useLang();
  const cfg = useConfig();
  const draft = useDraft();
  const receipt = useRef<HTMLDialogElement>(null);
  const multi = repo.capabilities.multiService;
  const main = cfg?.services.filter((s) => s.group === 'main') ?? [];
  const perm = cfg?.services.filter((s) => s.group === 'perm') ?? [];

  const ids = useMemo(() => (cfg ? sanitize(draft.serviceIds, cfg.services, multi) : []), [cfg, draft.serviceIds, multi]);
  const barberId = cfg?.barbers.some((b) => b.id === draft.barberId) ? draft.barberId : null;
  const sum = useMemo(() => summarize(ids, cfg?.services ?? []), [ids, cfg]);
  const view = sum;
  const open = sum.count > 0;

  const commit = (serviceIds: string[], barber = barberId) => setDraft({ serviceIds, barberId: barber });

  const toggle = (s: Service) => {
    commit(toggleSelection(ids, s.id, multi, cfg?.services));
  };

  const from = view.variable ? t('selFrom') : undefined;
  const ctaLabel = open ? `${t('selContinue')} · ${view.variable ? `${t('selFrom')} ` : ''}${baht(sum.total)}` : t('ctaBookNow');
  const go = (e: MouseEvent) => {
    e.preventDefault();
    // the draft is already saved; #/book sends visitors who are not signed in to the login page and back
    window.location.hash = '#/book';
  };

  return (
    <div className="cat">
      <article className={`menu-card cat-card ${open ? 'cat--open' : ''}`}>
        <div className="menu-card__frame">
          <div className="cat-scroll">
            <header className="menu-card__head">
              <h2 id="services-title" className="menu-card__title" tabIndex={-1}>{t('servicesTitle')}</h2>
              <p className="menu-card__note" role="status">
                {!multi ? t('selSingle') : ids.includes('wash-set') && ids.length > 1 ? t('selOneWash') : t('priceNote')}
              </p>
            </header>

            {cfg && (
              <div className="menu-card__cols">
                <Group title={t('menuMain')} items={main} multi={multi} selected={ids} onToggle={toggle} />
                <div className="menu-card__side">
                  <Group title={t('permTitle')} note={t('permNote')} items={perm} selected={ids} onToggle={toggle} />

                  <div className="cat-sel is-open">
                    <div className="cat-sel__clip">
                      <section className="cat-sel__inner" aria-label={t('selTitle')}>
                        <h3 className="menu-group__title cat-ticket-title">
                          <button type="button" className="ticket-open" disabled={!open} aria-haspopup="dialog" onClick={() => receipt.current?.showModal()}>
                            <span className="ticket-label">{t('selTitle')}</span>{open && <>
                              <span className="ticket-count">{view.count}</span>
                              <SelectionIcons items={view.items} />
                              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="m4 1 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.5"/></svg>
                            </>}
                          </button>
                        </h3>
                        <dialog ref={receipt} className="ticket-detail" onWheel={e => e.stopPropagation()} onTouchMove={e => e.stopPropagation()} aria-label={t('selTitle')} data-lenis-prevent="">
                          <header><strong>{t('selTitle')} &middot; {view.count}</strong>
                            <button type="button" onClick={() => receipt.current?.close()} aria-label={t('close')}>&times;</button>
                          </header>
                        <ul className="ticket-lines">
                          {view.items.map((s) => (
                            <li key={s.id} className="cat-sel__row">
                              <ServiceIcon id={s.id} />
                              <span className="cat-sel__name">{serviceName(s)}<small>{fmtDuration(s.durationMin, t('hrUnit'), t('minUnit'))}</small></span>
                              <span className="menu-item__leader" aria-hidden="true" />
                              <span className="menu-item__price">{baht(s.price)}{s.plus ? '++' : ''}</span>
                              <button type="button" className="cat-sel__x" aria-label={t('selRemove', { name: serviceName(s) })} onClick={() => { if (ids.length === 1) receipt.current?.close(); commit(ids.filter(x => x !== s.id)); }}>
                                <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7" /></svg>
                              </button>
                            </li>
                          ))}
                        </ul>
                          <footer><strong>{t('selTotal')}</strong><span>{fmtDuration(view.durationMin, t('hrUnit'), t('minUnit'))}</span><strong>{from} {baht(sum.total)}</strong></footer>
                        </dialog>
                        <div className="cat-totals">
                        <p className="cat-sel__line">
                          <span>{t('selDuration')}</span><span className="menu-item__leader" aria-hidden="true" />
                          <span className="cat-sel__val">{open ? fmtDuration(view.durationMin, t('hrUnit'), t('minUnit')) : fmtDuration(0, t('hrUnit'), t('minUnit'))}</span>
                        </p>
                        <p className="cat-sel__line cat-sel__line--total">
                          <span>{t('selTotal')}</span><span className="menu-item__leader" aria-hidden="true" />
                          <span className="cat-sel__val">{open ? <Money value={view.total} from={from} /> : baht(0)}</span>
                        </p>
                        </div>
                        <button hidden={!open && barberId === null} type="button" className="cat-sel__clear" onClick={() => { setDraft({ serviceIds: [], barberId: null }); }}>{t('selClear')}</button>

                        <h3 className="menu-group__title cat-sel__title2">{t('selBarberTitle')}</h3>
                        <div className="cat-picker">
                          <BarberPicker barbers={cfg.barbers} value={barberId} onChange={(b) => commit(ids, b)} />
                        </div>
                      </section>
                    </div>
                  </div>
                </div>
              </div>
            )}

          </div>
          <footer className="menu-card__foot">
              <p className="menu-card__hours">{t('hoursEveryDay', { open: fmtTime(SHOP.openMin), close: fmtTime(SHOP.closeMin) })}</p>
              <a href="#/book" className="btn btn--inverse cta" onClick={go} data-lang={lang}>
                <span className="cta__label" key={ctaLabel}>{ctaLabel}</span>
                <IconArrow className="btn__icon" />
              </a>
          </footer>
        </div>
      </article>
    </div>
  );
}
