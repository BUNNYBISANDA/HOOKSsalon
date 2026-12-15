export type Lang = 'th' | 'en';

export type BookingStatus = 'confirmed' | 'arrived' | 'done' | 'no-show' | 'cancelled';
export type BookingSource = 'web' | 'walk-in' | 'phone' | 'line';

export interface Service {
  id: string;
  nameTh: string;
  nameEn: string;
  noteTh?: string;
  noteEn?: string;
  price: number;
  /** Show the price as "350++" (final price depends on the design). */
  plus?: boolean;
  /** PLACEHOLDER until the owner enters real values in Admin → Settings. */
  durationMin: number;
  group: 'main' | 'perm';
}

export interface Barber {
  id: number;
  /** Empty string = placeholder "Barber N" is shown. */
  name: string;
  stationId: number;
}

export interface ShopConfig {
  barbers: Barber[];
  services: Service[];
}

export interface Booking {
  id: string;
  /** Customer-facing code, e.g. HK-7K3QM */
  code: string;
  serviceId: string;
  stationId: number;
  barberId: number | null;
  /** YYYY-MM-DD, Asia/Bangkok */
  date: string;
  /** Minutes after midnight (e.g. 14:30 = 870) */
  startMin: number;
  endMin: number;
  /** Price snapshot at booking time (THB) */
  price: number;
  pricePlus?: boolean;
  customerName: string;
  /** Normalised 0XXXXXXXXX, may be empty for staff-made bookings */
  phone: string;
  note: string;
  status: BookingStatus;
  source: BookingSource;
  createdAt: string;
  remindersSent: Array<'24h' | '2h'>;
}
