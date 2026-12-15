/**
 * Static shop facts. Edit this file to change shop data.
 * (Service prices/durations and barber names are editable in Admin → Settings.)
 */
export const SHOP = {
  name: 'Hook Menclub',
  wordmark: 'HOOK',
  wordmarkSub: 'MENCLUB',
  addressTh: '888/88 โครงการเจ้าสัว 69 ถ.บางบอน 3, แขวงหลักสอง เขตบางแค กรุงเทพฯ 10160',
  addressEn: '888/88 Chao Sua 69 Project, Bang Bon 3 Rd., Lak Song, Bang Khae, Bangkok 10160',
  lat: 13.6884457,
  lng: 100.3824744,
  phoneDisplay: '099 059 2205',
  phoneTel: '+66990592205',
  lineHandle: '@hook_menclub',
  /** Every LINE button / add-friend link MUST use this URL. */
  lineUrl: 'https://line.me/R/ti/p/@280akvde',
  /** TODO: verify the real links with the owner before publishing. */
  instagramHandle: 'hook_menclub',
  instagramUrl: 'https://www.instagram.com/hook_menclub',
  facebookHandle: 'hook_menclub',
  facebookUrl: 'https://www.facebook.com/hook_menclub',
  openMin: 10 * 60 + 30, // 10:30
  closeMin: 19 * 60 + 30, // 19:30
  slotStepMin: 30,
  bookingWindowDays: 14,
  rating: 4.7,
  reviewCount: 27,
  stationIds: [1, 2, 3, 4] as const,
  timezone: 'Asia/Bangkok',
} as const;

export const MAPS_DIRECTIONS_URL = `https://www.google.com/maps/dir/?api=1&destination=${SHOP.lat},${SHOP.lng}`;

/** Demo staff PIN. Real auth comes from Supabase later. Override with VITE_ADMIN_PIN at build time. */
export const ADMIN_PIN: string = import.meta.env?.VITE_ADMIN_PIN ?? '1234';
export const SHOW_PIN_HINT: boolean = import.meta.env?.VITE_HIDE_PIN_HINT !== '1';
