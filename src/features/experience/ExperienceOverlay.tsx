import { useEffect, useRef } from 'react';
import { useLang } from '@/shared/i18n/LangContext';
import { IconArrow } from '@/shared/components/Icons';
import { Marquee } from '@/features/website/Decor';
import { scrollToSection } from '@/app/router';
import { onProgress } from './progress';
import { OVERLAYS, fade, ramp } from './config/sceneTimeline';

export function ServiceBand() {
  const { t } = useLang();
  return (
    <div className="xp-road">
      <Marquee />
      <button type="button" aria-label={t('servicesTitle')} onClick={() => scrollToSection('services')} />
    </div>
  );
}

export function ShopFront({ enter }: { enter?: () => void }) {
  const { t } = useLang();
  const caption = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!enter) return;
    const el = caption.current!;
    const cue = el.querySelector<HTMLButtonElement>('.shop-cue')!;
    return onProgress(p => {
      const intro = fade(p, OVERLAYS.intro);
      el.style.opacity = String(intro);
      el.inert = intro < .5;
      const hint = 1 - ramp(p, 0, .05);
      cue.inert = hint < .25;
      cue.style.opacity = String(hint);
    });
  }, [enter]);

  return (
    <div className="shop-caption" ref={caption}>
      <div className="shop-caption__copy">
        <h1>{t('shopHeadline')}<br />{t('shopHeadlineEnd')}</h1>
        <p>{t('shopSubhead')}</p>
        <a className="shop-action" href="#/book">{t('shopChair')} <IconArrow /></a>
      </div>
      <button type="button" className="shop-cue" onClick={enter ?? (() => scrollToSection('services'))}>
        <svg viewBox="0 0 20 12" width="20" height="12" aria-hidden="true"><path d="M2 2l8 8 8-8" fill="none" stroke="currentColor" strokeWidth="2.2" /></svg>
        {t('enterShop')}
      </button>
    </div>
  );
}
