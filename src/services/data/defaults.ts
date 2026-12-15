import type { Barber, Service, ShopConfig } from '@/shared/types';

/**
 * Prices are from the shop's printed menu (THB).
 * durationMin values are PLACEHOLDERS (not given by the shop) — edit them in Admin → Settings.
 */
export const DEFAULT_SERVICES: Service[] = [
  { id: 'cut', nameTh: 'ตัดผมชาย', nameEn: "Men's haircut", price: 350, durationMin: 30, group: 'main' },
  { id: 'cut-wash', nameTh: 'ตัด + สระ', nameEn: 'Haircut + wash', price: 400, durationMin: 60, group: 'main' },
  { id: 'cut-shave', nameTh: 'ตัด + โกนหนวด', nameEn: 'Haircut + shave', price: 400, durationMin: 60, group: 'main' },
  {
    id: 'cut-wash-shave',
    nameTh: 'ตัด + สระ + โกนหนวด',
    nameEn: 'Haircut + wash + shave',
    price: 450,
    durationMin: 90,
    group: 'main',
  },
  { id: 'kids-1-5', nameTh: 'เด็กอายุ 1-5 ปี', nameEn: 'Kids aged 1-5', price: 250, durationMin: 30, group: 'main' },
  { id: 'kids-6-12', nameTh: 'เด็กอายุ 6-12 ปี', nameEn: 'Kids aged 6-12', price: 300, durationMin: 30, group: 'main' },
  { id: 'wash-set', nameTh: 'สระ + เซ็ท', nameEn: 'Wash + set', price: 200, durationMin: 30, group: 'main' },
  {
    id: 'hair-tattoo',
    nameTh: 'ตัด + แกะลาย',
    nameEn: 'Haircut + hair tattoo',
    noteTh: 'ขึ้นอยู่กับลาย',
    noteEn: 'depends on design',
    price: 350,
    plus: true,
    durationMin: 60,
    group: 'main',
  },
  {
    id: 'gray-dye',
    nameTh: 'ตัด + ย้อมปิดผมขาว',
    nameEn: 'Haircut + gray hair dye',
    price: 700,
    durationMin: 90,
    group: 'main',
  },
  { id: 'perm-curly', nameTh: 'ดัดหยิก', nameEn: 'Curly perm', price: 1550, durationMin: 150, group: 'perm' },
  { id: 'perm-volume', nameTh: 'ดัดวอลลุ่ม', nameEn: 'Volume perm', price: 1550, durationMin: 150, group: 'perm' },
  { id: 'perm-twist', nameTh: 'ดัดฟอยล์', nameEn: 'Twist foil', price: 1550, durationMin: 150, group: 'perm' },
];

/** Real barber names are not known yet: empty name → "Barber N" placeholder. */
export const DEFAULT_BARBERS: Barber[] = [1, 2, 3, 4].map((n) => ({ id: n, name: '', stationId: n }));

export function defaultConfig(): ShopConfig {
  return {
    barbers: DEFAULT_BARBERS.map((b) => ({ ...b })),
    services: DEFAULT_SERVICES.map((s) => ({ ...s })),
  };
}
