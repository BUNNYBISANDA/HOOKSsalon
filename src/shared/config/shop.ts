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

/** Share → Embed a map from the verified Hook menclub listing, in both languages. */
const MAPS_EMBED_PLACE = 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3876.494956642894!2d100.38247439999999!3d13.6884457!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x30e2bd734e366c2b%3A0xd1c7c882ec2d4410!2sHook%20menclub!5e0';
export const MAPS_EMBED_URLS = {
  en: `${MAPS_EMBED_PLACE}!3m2!1sen!2sth!4v1797765755306!5m2!1sen!2sth`,
  th: `${MAPS_EMBED_PLACE}!3m2!1sth!2sth!4v1797765998673!5m2!1sth!2sth`,
} as const;

/** Demo staff PIN. Real auth comes from Supabase later. Override with VITE_ADMIN_PIN at build time. */
export const ADMIN_PIN: string = import.meta.env?.VITE_ADMIN_PIN ?? '1234';
export const SHOW_PIN_HINT: boolean = import.meta.env?.VITE_HIDE_PIN_HINT !== '1';
