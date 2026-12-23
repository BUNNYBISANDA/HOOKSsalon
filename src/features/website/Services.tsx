import { useEffect, useRef } from 'react';
import { ServiceCatalogue } from '@/features/experience/ServiceCatalogue';
import { onProgress } from '@/features/experience/progress';
import { OVERLAYS, fade } from '@/features/experience/config/sceneTimeline';

export function Services({ animated = false }: { animated?: boolean }) {
  const prices = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!animated) return;
    const catalogue = prices.current!;
    return onProgress(p => {
      const show = fade(p, OVERLAYS.catalogue);
      catalogue.style.opacity = String(show);
      catalogue.inert = show < .5;
      catalogue.style.visibility = show ? 'visible' : 'hidden';
      catalogue.style.setProperty('--rise', (14 * (1 - show)) + 'px');
    });
  }, [animated]);

  return (
    <section id="services" className="shop-services" ref={prices} aria-labelledby="services-title">
      <ServiceCatalogue />
    </section>
  );
}
