import { Services } from '@/features/website/Services';
import { ServiceBand, ShopFront } from '@/features/experience/ExperienceOverlay';

export function StillHero() {
  return (
    <div className="shop-still">
      <ShopFront />
      <ServiceBand />
      <Services />
    </div>
  );
}
