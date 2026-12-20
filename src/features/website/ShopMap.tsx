import { MAPS_EMBED_URLS, SHOP } from '@/shared/config/shop';
import { useLang } from '@/shared/i18n/LangContext';

export function ShopMap() {
  const { lang, t } = useLang();

  return (
    <iframe
      id="shop-map-frame"
      className="shop-map__frame"
      src={MAPS_EMBED_URLS[lang]}
      title={t('mapTitle', { name: SHOP.name })}
      width="600"
      height="520"
      loading="lazy"
      referrerPolicy="strict-origin-when-cross-origin"
      allowFullScreen
    />
  );
}
