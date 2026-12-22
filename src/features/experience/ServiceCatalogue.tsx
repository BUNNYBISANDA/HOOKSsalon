import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, MouseEvent } from 'react';
import { SHOP } from '@/shared/config/shop';
import { useLang } from '@/shared/i18n/LangContext';
import { fmtDuration, fmtPrice } from '@/shared/lib/format';
import { sanitize, summarize } from '@/shared/lib/selection';
import { fmtTime } from '@/shared/lib/time';
import { repo } from '@/services/data';
import { useConfig } from '@/services/data/hooks';
import { setDraft, useDraft } from '@/features/booking';
import type { Barber, Service } from '@/shared/types';
import { IconArrow, IconScissors } from '@/shared/components/Icons';
import { Wordmark } from '@/shared/components/Wordmark';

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

function Row({ s, on, onToggle }: { s: Service; on: boolean; onToggle: () => void }) {
  const { serviceName, serviceNote } = useLang();
  const note = serviceNote(s);
  return (
    <li className="cat-row">
      <button type="button" className={`cat-item ${on ? 'is-on' : ''}`} aria-pressed={on} onClick={onToggle}>
        <span className="cat-item__mark" aria-hidden="true">
          <svg viewBox="0 0 12 12" className="cat-item__check"><path d="M1.8 6.4 4.8 9.4 10.4 2.8" /></svg>
        </span>
        <span className="menu-item__name">
          {serviceName(s)}
          {note ? <span className="menu-item__note">{note}</span> : null}
        </span>
        <span className="menu-item__leader" aria-hidden="true" />
        <span className="menu-item__price">{fmtPrice(s.price, s.plus)}</span>
      </button>
    </li>
  );
}

function Group({ title, note, items, selected, onToggle }: { title: string; note?: string; items: Service[]; selected: string[]; onToggle: (s: Service) => void }) {
  return (
    <div className="menu-group">
      <h3 className="menu-group__title">{title}</h3>
      {note && <p className="menu-group__note">{note}</p>}
      <ul className="menu-group__list">
        {items.map((s) => <Row key={s.id} s={s} on={selected.includes(s.id)} onToggle={() => onToggle(s)} />)}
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
  const multi = repo.capabilities.multiService;
  const main = cfg?.services.filter((s) => s.group === 'main') ?? [];
  const perm = cfg?.services.filter((s) => s.group === 'perm') ?? [];

  const ids = useMemo(() => (cfg ? sanitize(draft.serviceIds, cfg.services, multi) : []), [cfg, draft.serviceIds, multi]);
  const barberId = cfg?.barbers.some((b) => b.id === draft.barberId) ? draft.barberId : null;
  const sum = useMemo(() => summarize(ids, cfg?.services ?? []), [ids, cfg]);
  // keep the last summary so the panel can animate out
  const lastSum = useRef(sum);
  if (sum.count > 0) lastSum.current = sum;
  const view = sum.count > 0 ? sum : lastSum.current;
  const open = sum.count > 0;

  const commit = (serviceIds: string[], barber = barberId) => setDraft({ serviceIds, barberId: serviceIds.length ? barber : null });

  const toggle = (s: Service) => {
    if (ids.includes(s.id)) return commit(ids.filter((x) => x !== s.id));
    commit(multi ? [...ids, s.id] : [s.id]);
  };

  // Desktop: scale the printed card down (never up) so it always fits between the header and the bottom buttons.
  const rootRef = useRef<HTMLDivElement>(null);
  const askRef = useRef<HTMLParagraphElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ on: false, s: 1, h: 0 });
  useLayoutEffect(() => {
    const root = rootRef.current, inner = innerRef.current, ask = askRef.current;
    if (!root || !inner || !ask) return;
    const scene = root.parentElement as HTMLElement;
    const measure = () => {
      const on = window.innerWidth >= 860;
      if (!on) return setFit((f) => (f.on || f.s !== 1 ? { on: false, s: 1, h: 0 } : f));
      const cs = getComputedStyle(scene);
      const avail = scene.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - ask.offsetHeight - 12;
      const h = inner.offsetHeight; // layout height: not affected by the scale below
      const s = h > 0 ? Math.max(0.6, Math.min(1, avail / h)) : 1;
      setFit((f) => (f.on && Math.abs(f.s - s) < 0.003 && Math.abs(f.h - h) < 1 ? f : { on, s, h }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(inner);
    window.addEventListener('resize', measure);
    return () => { ro.disconnect(); window.removeEventListener('resize', measure); };
  }, [cfg, lang]);

  const from = view.variable ? t('selFrom') : undefined;
  const ctaLabel = open ? `${t('selContinue')} · ${view.variable ? `${t('selFrom')} ` : ''}${baht(sum.total)}` : t('ctaBookNow');
  const sizer = `${t('selContinue')} · ${t('selFrom')} ${baht(99999)}`;
  const go = (e: MouseEvent) => {
    e.preventDefault();
    // the draft is already saved; #/book sends visitors who are not signed in to the login page and back
    window.location.hash = '#/book';
  };

  return (
    <>
    <div className="cat" ref={rootRef}>
      <p className="cat__ask" ref={askRef}>{t('catAsk')}</p>
      <div className={`cat-fit ${fit.on ? 'is-fit' : ''}`} style={fit.on ? { height: fit.h * fit.s } : undefined}>
      <div className="cat-fit__in" ref={innerRef} style={fit.on && fit.s < 1 ? { width: `${100 / fit.s}%`, transform: `scale(${fit.s})` } : undefined}>
      <article className={`menu-card cat-card ${open ? 'cat--open' : ''}`}>
        <div className="menu-card__stripe" aria-hidden="true" />
        <div className="menu-card__frame">
          <div className="cat-scroll" {...(fit.on ? {} : { 'data-lenis-prevent': '' })}>
            <header className="menu-card__head">
              <Wordmark size="sm" />
              <p className="menu-card__est">{t('menuEst')}</p>
              <div className="menu-card__rule" aria-hidden="true"><span /><IconScissors className="menu-card__mark" /><span /></div>
              <h2 className="menu-card__title">{t('servicesTitle')}</h2>
              <p className="menu-card__note">{t('priceNote')}</p>
              <p className="menu-card__hint">{t('selHint')}</p>
            </header>

            {cfg && (
              <div className="menu-card__cols">
                <Group title={t('menuMain')} items={main} selected={ids} onToggle={toggle} />
                <div className="menu-card__side">
                  <Group title={t('permTitle')} note={t('permNote')} items={perm} selected={ids} onToggle={toggle} />

                  <div className={`cat-sel ${open ? 'is-open' : ''}`} inert={!open}>
                    <div className="cat-sel__clip">
                      <section className="cat-sel__inner" aria-label={t('selTitle')}>
                        <h3 className="menu-group__title">{t('selTitle')}</h3>
                        <ul className="cat-sel__list">
                          {view.items.map((s) => (
                            <li key={s.id} className="cat-sel__row">
                              <span className="cat-sel__name">{serviceName(s)}</span>
                              <span className="menu-item__leader" aria-hidden="true" />
                              <span className="menu-item__price">{baht(s.price)}{s.plus ? '++' : ''}</span>
                              <button type="button" className="cat-sel__x" aria-label={t('selRemove', { name: serviceName(s) })} onClick={() => commit(ids.filter((x) => x !== s.id))}>
                                <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7" /></svg>
                              </button>
                            </li>
                          ))}
                        </ul>
                        <p className="cat-sel__line">
                          <span>{t('selDuration')}</span><span className="menu-item__leader" aria-hidden="true" />
                          <span className="cat-sel__val">{fmtDuration(view.durationMin, t('hrUnit'), t('minUnit'))}</span>
                        </p>
                        <p className="cat-sel__line cat-sel__line--total">
                          <span>{t('selTotal')}</span><span className="menu-item__leader" aria-hidden="true" />
                          <span className="cat-sel__val"><Money value={view.total} from={from} /></span>
                        </p>
                        {view.variable && <p className="cat-sel__note">{t('selVariable')}</p>}
                        <button type="button" className="cat-sel__clear" onClick={() => { setDraft({ serviceIds: [], barberId: null }); }}>{t('selClear')}</button>

                        <h3 className="menu-group__title cat-sel__title2">{t('selBarberTitle')}</h3>
                        <BarberPicker barbers={cfg.barbers} value={barberId} onChange={(b) => commit(ids, b)} />
                      </section>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <footer className="menu-card__foot">
              <p className="menu-card__hours">{t('hoursEveryDay', { open: fmtTime(SHOP.openMin), close: fmtTime(SHOP.closeMin) })}</p>
              <a href="#/book" className="btn btn--inverse btn--shine cta" onClick={go} data-lang={lang}>
                <span className="cta__stack">
                  <span className="cta__sizer" aria-hidden="true">{sizer}</span>
                  <span className="cta__label" key={ctaLabel}>{ctaLabel}</span>
                </span>
                <IconArrow className="btn__icon" />
              </a>
            </footer>
          </div>
        </div>
      </article>
      </div>
      </div>
    </div>

      {/* phones: a compact summary bar once something is selected */}
      <div className={`cat-bar ${open ? 'is-on' : ''}`} inert={!open} role="region" aria-label={t('selSummaryBar')}>
        <span className="cat-bar__sum">
          <small>{t('selCount', { n: sum.count })}</small>
          <strong><Money value={view.total} from={from} /></strong>
        </span>
        <a href="#/book" className="btn btn--inverse btn--sm" onClick={go}>{t('selContinue')} <IconArrow className="btn__icon" /></a>
      </div>
    </>
  );
}
