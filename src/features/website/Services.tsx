import { AsciiReveal, AsciiSkeleton } from 'ascii-reveal';
import { SHOP } from '@/shared/config/shop';
import { useLang } from '@/shared/i18n/LangContext';
import { fmtPrice } from '@/shared/lib/format';
import { useConfig } from '@/services/data/hooks';
import { fmtTime } from '@/shared/lib/time';
import type { Service } from '@/shared/types';
import { SectionLink } from '@/app/router';
import { IconArrow, IconScissors, IconStar } from '@/shared/components/Icons';
import { Wordmark } from '@/shared/components/Wordmark';

function MenuRow({ s }: { s: Service }) {
  const { serviceName, serviceNote } = useLang();
  const note = serviceNote(s);
  return (
    <li className="menu-item">
      <span className="menu-item__name">
        {serviceName(s)}
        {note ? <span className="menu-item__note">{note}</span> : null}
      </span>
      <span className="menu-item__leader" aria-hidden="true" />
      <span className="menu-item__price">{fmtPrice(s.price, s.plus)}</span>
    </li>
  );
}

function MenuGroup({ title, note, items }: { title: string; note?: string; items: Service[] }) {
  return (
    <div className="menu-group">
      <h3 className="menu-group__title">{title}</h3>
      {note && <p className="menu-group__note">{note}</p>}
      <ul className="menu-group__list">{items.map((s) => <MenuRow key={s.id} s={s} />)}</ul>
    </div>
  );
}

/** The price list as a single black barbershop menu card. */
export function Services() {
  const { t } = useLang();
  const cfg = useConfig();
  const main = cfg?.services.filter((s) => s.group === 'main') ?? [];
  const perm = cfg?.services.filter((s) => s.group === 'perm') ?? [];
  return (
    <section id="services" className="section" aria-labelledby="services-title">
      <div className="container">
        <article className="menu-card">
          <div className="menu-card__stripe" aria-hidden="true" />
          <div className="menu-card__frame">
            <header className="menu-card__head">
              <Wordmark size="sm" />
              <p className="menu-card__est">{t('menuEst')}</p>
              <div className="menu-card__rule" aria-hidden="true"><span /><IconScissors className="menu-card__mark" /><span /></div>
              <h2 id="services-title" className="menu-card__title">{t('servicesTitle')}</h2>
              <p className="menu-card__note">{t('priceNote')}</p>
            </header>

            <AsciiReveal loading={!cfg} preset="decode">
              {!cfg ? <AsciiSkeleton lines={8} /> : (
                <div className="menu-card__cols">
                  <MenuGroup title={t('menuMain')} items={main} />
                  <div className="menu-card__side">
                    <MenuGroup title={t('permTitle')} note={t('permNote')} items={perm} />
                    <p className="menu-card__badge">
                      <span className="menu-card__score"><IconStar className="menu-card__star" />{SHOP.rating.toFixed(1)}</span>
                      <span className="menu-card__reviews">{t('rating', { rating: SHOP.rating.toFixed(1), n: SHOP.reviewCount })}</span>
                    </p>
                  </div>
                </div>
              )}
            </AsciiReveal>

            <footer className="menu-card__foot">
              <p className="menu-card__hours">{t('hoursEveryDay', { open: fmtTime(SHOP.openMin), close: fmtTime(SHOP.closeMin) })}</p>
              <SectionLink section="book" className="btn btn--inverse btn--shine">
                {t('ctaBookNow')} <IconArrow className="btn__icon" />
              </SectionLink>
            </footer>
          </div>
        </article>
      </div>
    </section>
  );
}
