import { SHOP } from '@/shared/config/shop';
import { useLang } from '@/shared/i18n/LangContext';
import { SectionLink } from '@/app/router';

/** Mobile-only bar with the two actions most visitors want. */
export function StickyBar() {
  const { t } = useLang();
  return (
    <div className="sticky-bar">
      <SectionLink section="book" className="btn btn--solid">{t('stickyBook')}</SectionLink>
      <a className="btn btn--outline" href={`tel:${SHOP.phoneTel}`}>{t('ctaCall')} {SHOP.phoneDisplay}</a>
    </div>
  );
}
