import { MAPS_DIRECTIONS_URL, SHOP } from '@/shared/config/shop';
import { fmtTime } from '@/shared/lib/time';
import { useLang } from '@/shared/i18n/LangContext';
import { IconArrow, IconPin } from '@/shared/components/Icons';
import { Reveal } from './Reveal';
import { ShopMap } from './ShopMap';

export function Visit() {
  const { t, lang } = useLang();
  const rows: Array<[string, React.ReactNode]> = [
    [t('vHours'), t('hoursEveryDay', { open: fmtTime(SHOP.openMin), close: fmtTime(SHOP.closeMin) })],
    [t('vAddress'), <address key="a">{lang === 'th' ? SHOP.addressTh : SHOP.addressEn}</address>],
    [t('vParking'), t('vParkingValue')],
    [t('vPhone'), <a key="p" href={`tel:${SHOP.phoneTel}`}>{SHOP.phoneDisplay}</a>],
    [t('vLine'), <a key="l" href={SHOP.lineUrl} target="_blank" rel="noopener noreferrer">{SHOP.lineHandle}</a>],
    [t('vInstagram'), <a key="i" href={SHOP.instagramUrl} target="_blank" rel="noopener noreferrer">@{SHOP.instagramHandle}</a>],
    [t('vFacebook'), <a key="f" href={SHOP.facebookUrl} target="_blank" rel="noopener noreferrer">{SHOP.facebookHandle}</a>],
  ];
  return (
    <section id="visit" className="section section--ruled" aria-labelledby="visit-title">
      <div className="container visit__grid">
        <Reveal className="visit__details">
          <p className="eyebrow">{t('visitEyebrow')}</p>
          <h2 id="visit-title" className="h2">{t('visitTitle')}</h2>
          <p className="muted">{t('rating', { rating: SHOP.rating.toFixed(1), n: SHOP.reviewCount })}</p>
          <dl className="facts">
            {rows.map(([k, v]) => (
              <div className="facts__row" key={k}>
                <dt className="eyebrow eyebrow--plain">{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <a className="btn btn--solid btn--shine visit__directions" href={MAPS_DIRECTIONS_URL} target="_blank" rel="noopener noreferrer">
            <IconPin className="btn__icon" /> {t('directions')} <IconArrow className="btn__icon" />
          </a>
        </Reveal>
        <Reveal className="visit__location" delay={120}>
          <ShopMap />
        </Reveal>
      </div>
    </section>
  );
}
