import { AsciiReveal, AsciiSkeleton } from 'ascii-reveal';
import { fmtPrice } from '../../lib/format';
import { useConfig } from '../../lib/hooks';
import { useLang } from '../../i18n/LangContext';
import type { Service } from '../../types';
import { IconComb, IconRazor, IconScissors } from './Icons';

function MenuRow({ s, i }: { s: Service; i: number }) {
  const { serviceName, serviceNote } = useLang();
  const note = serviceNote(s);
  return (
    <li className="menu-row">
      <span className="menu-row__icon" aria-hidden="true">{[<IconScissors key="s" />, <IconRazor key="r" />, <IconComb key="c" />][i % 3]}</span>
      <span className="menu-row__name">
        {serviceName(s)}
        {note ? <span className="menu-row__note"> ({note})</span> : null}
      </span>
      <span className="menu-row__leader" aria-hidden="true" />
      <span className="menu-row__price">{fmtPrice(s.price, s.plus)}</span>
    </li>
  );
}

export function Services() {
  const { t } = useLang();
  const cfg = useConfig();
  const main = cfg?.services.filter((s) => s.group === 'main') ?? [];
  const perm = cfg?.services.filter((s) => s.group === 'perm') ?? [];
  return (
    <section id="services" className="section" aria-labelledby="services-title">
      <div className="container">
        <p className="eyebrow">{t('servicesEyebrow')}</p>
        <h2 id="services-title" className="h2">{t('servicesTitle')}</h2>
        <p className="muted small">{t('priceNote')}</p>
        <AsciiReveal loading={!cfg} preset="decode">
        {!cfg ? <AsciiSkeleton lines={8} /> : <>
        <ul className="menu-list">{main.map((s, i) => <MenuRow key={s.id} s={s} i={i} />)}</ul>
        <div className="perm-block">
          <div className="perm-block__head">
            <h3 className="perm-block__title">{t('permTitle')}</h3>
            <p className="eyebrow eyebrow--plain">{t('permNote')}</p>
          </div>
          <ul className="menu-list menu-list--flush">{perm.map((s, i) => <MenuRow key={s.id} s={s} i={i} />)}</ul>
        </div>
        </>}
        </AsciiReveal>
      </div>
    </section>
  );
}
