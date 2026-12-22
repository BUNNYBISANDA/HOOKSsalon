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
  /** Where new-booking emails for this barber go. Staff-only data (never sent to the public site on Supabase). */
  email?: string;
}

export interface ShopConfig {
  barbers: Barber[];
  services: Service[];
}

export interface Booking {
  id: string;
  /** Customer-facing code, e.g. HK-7K3QM */
  code: string;
  /** The first (primary) service. */
  serviceId: string;
  /** All services of the visit when more than one was booked (includes serviceId). Absent = just serviceId. */
  serviceIds?: string[];
  stationId: number;
  barberId: number | null;
  /** YYYY-MM-DD, Asia/Bangkok */
  date: string;
  /** Minutes after midnight (e.g. 14:30 = 870) */
  startMin: number;
  endMin: number;
  /** Price snapshot at booking time (THB); the sum when several services were booked. */
  price: number;
  pricePlus?: boolean;
  customerName: string;
  /** Normalised 0XXXXXXXXX, may be empty for staff-made bookings */
  phone: string;
  /** Customer's email for the confirmation (web bookings by signed-in customers). */
  email?: string;
  /** Signed-in customer who made the booking (web bookings). */
  userId?: string;
  note: string;
  status: BookingStatus;
  source: BookingSource;
  createdAt: string;
  remindersSent: Array<'24h' | '2h'>;
}

/** A signed-in customer's details, used to fill in their bookings. */
export interface CustomerProfile {
  name: string;
  /** Normalised 0XXXXXXXXX */
  phone: string;
  email: string;
  lang: Lang;
}
