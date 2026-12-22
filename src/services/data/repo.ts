import type { Interval } from '@/shared/lib/availability';
import type { Booking, BookingSource, BookingStatus, ShopConfig } from '@/shared/types';

export type BookingErrorCode =
  | 'SLOT_TAKEN'
  | 'PAST'
  | 'AFTER_HOURS'
  | 'INVALID_SERVICE'
  | 'INVALID_NAME'
  | 'INVALID_PHONE'
  | 'INVALID_STATION'
  | 'NOT_FOUND'
  | 'NOT_SIGNED_IN'
  | 'PROFILE_INCOMPLETE'
  | 'TOO_LATE';

export class BookingError extends Error {
  constructor(public code: BookingErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'BookingError';
  }
}

export interface CreateBookingInput {
  serviceId: string;
  /** Several services in one visit (must include serviceId). Needs repo.capabilities.multiService. */
  serviceIds?: string[];
  date: string;
  startMin: number;
  /** null = "any available": the data layer assigns the free chair with the fewest bookings that day */
  stationId: number | null;
  customerName: string;
  phone: string;
  /** Web bookings: the signed-in customer's email and user id (the confirmation email goes there). */
  email?: string;
  userId?: string;
  note?: string;
  source: BookingSource;
  /** Staff only: allow a start time that has already begun (walk-ins). The public site never sets this. */
  staff?: boolean;
}

export interface CustomerStats {
  visits: number;
  noShows: number;
}

/**
 * The single storage seam. The UI only talks to this interface (see data/index.ts).
 * - localRepo.ts   : localStorage, works with no backend
 * - supabaseRepo.ts: skeleton for the real backend (supabase/schema.sql)
 *
 * Public-safe: getConfig, getBusy, createBooking (public path).
 * Staff only : everything else (needs authenticated staff on the real backend).
 */
export interface Repo {
  /** What this backend can store. The UI never offers more than this. */
  readonly capabilities: { readonly multiService: boolean };
  getConfig(): Promise<ShopConfig>;
  /** Busy intervals of non-cancelled bookings on a date. Contains NO customer data. */
  getBusy(date: string): Promise<Interval[]>;
  /** Atomic: re-checks hours, past and overlap, then writes. Throws BookingError. */
  createBooking(input: CreateBookingInput): Promise<Booking>;

  saveConfig(config: ShopConfig): Promise<void>;
  listBookings(date: string): Promise<Booking[]>;
  listAllBookings(): Promise<Booking[]>;
  setStatus(id: string, status: BookingStatus): Promise<void>;
  markReminderSent(id: string, kind: '24h' | '2h'): Promise<void>;
  customerStats(phone: string): Promise<CustomerStats>;

  /** Signed-in customer: their own bookings, newest first. */
  listMyBookings(userId: string): Promise<Booking[]>;
  /** Signed-in customer: cancel one of their own upcoming bookings. Throws BookingError('NOT_FOUND' | 'TOO_LATE'). */
  cancelMyBooking(userId: string, bookingId: string): Promise<Booking>;

  /** Demo helpers (localStorage only) */
  loadSample(): Promise<void>;
  resetAll(): Promise<void>;

  /** Called after any change (this tab or another). Returns an unsubscribe function. */
  subscribe(cb: () => void): () => void;
}
