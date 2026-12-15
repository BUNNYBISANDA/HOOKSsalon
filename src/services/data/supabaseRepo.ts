/**
 * Supabase repo — UNTESTED SKELETON. Not imported anywhere yet.
 * Use: npm i @supabase/supabase-js, create the client, then in data/index.ts:
 *   export const repo = createSupabaseRepo(createClient(URL, ANON_KEY));
 * Public methods (getConfig, getBusy, createBooking for web) work with the anon key via the RPCs in schema.sql.
 * Staff methods need a signed-in staff user (replace the PIN gate with supabase.auth).
 */
import type { Interval } from '@/shared/lib/availability';
import type { Booking, BookingStatus, ShopConfig } from '@/shared/types';
import { BookingError } from './repo';
import type { CreateBookingInput, CustomerStats, Repo } from './repo';

/** Minimal structural type so this file compiles without the SDK installed. */
interface SupabaseLike {
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message: string } | null }>;
  from(table: string): any; // eslint-disable-line @typescript-eslint/no-explicit-any
}

const unsupported = (what: string) => new Error(`supabaseRepo.${what}: not implemented yet`);

export function createSupabaseRepo(sb: SupabaseLike): Repo {
  return {
    async getConfig(): Promise<ShopConfig> {
      const [barbers, services] = await Promise.all([
        sb.from('barbers').select('id,name,station_id').order('id'),
        sb.from('services').select('*').order('sort'),
      ]);
      return {
        barbers: (barbers.data ?? []).map((b: any) => ({ id: b.id, name: b.name, stationId: b.station_id })), // eslint-disable-line @typescript-eslint/no-explicit-any
        services: (services.data ?? []).map((s: any) => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
          id: s.id, nameTh: s.name_th, nameEn: s.name_en, noteTh: s.note_th ?? undefined, noteEn: s.note_en ?? undefined,
          price: s.price, plus: s.price_plus, durationMin: s.duration_min, group: s.grp,
        })),
      };
    },

    async getBusy(date): Promise<Interval[]> {
      const { data, error } = await sb.rpc('get_busy', { p_date: date });
      if (error) throw new Error(error.message);
      return (data as Array<{ station_id: number; start_min: number; end_min: number }>).map((r) => ({
        stationId: r.station_id, startMin: r.start_min, endMin: r.end_min,
      }));
    },

    async createBooking(input: CreateBookingInput): Promise<Booking> {
      if (input.staff) throw unsupported('createBooking(staff) — insert into bookings as an authenticated staff user');
      const { data, error } = await sb.rpc('create_booking', {
        p_service_id: input.serviceId, p_date: input.date, p_start_min: input.startMin, p_station_id: input.stationId,
        p_name: input.customerName, p_phone: input.phone, p_note: input.note ?? '',
      });
      if (error) {
        const m = error.message;
        const code = m.includes('slot_taken') ? 'SLOT_TAKEN' : m.includes('past') ? 'PAST' : m.includes('after_hours') ? 'AFTER_HOURS'
          : m.includes('invalid_phone') ? 'INVALID_PHONE' : m.includes('invalid_name') ? 'INVALID_NAME' : 'INVALID_SERVICE';
        throw new BookingError(code, m);
      }
      const r = (data as Array<{ code: string; station_id: number; barber_id: number | null; end_min: number; price: number }>)[0];
      return {
        id: r.code, code: r.code, serviceId: input.serviceId, stationId: r.station_id, barberId: r.barber_id, date: input.date,
        startMin: input.startMin, endMin: r.end_min, price: r.price, customerName: input.customerName.trim(),
        phone: input.phone, note: input.note ?? '', status: 'confirmed', source: 'web', createdAt: new Date().toISOString(), remindersSent: [],
      };
    },

    async saveConfig() { throw unsupported('saveConfig'); },
    async listBookings(): Promise<Booking[]> { throw unsupported('listBookings'); },
    async listAllBookings(): Promise<Booking[]> { throw unsupported('listAllBookings'); },
    async setStatus(_id: string, _s: BookingStatus) { throw unsupported('setStatus'); },
    async markReminderSent() { throw unsupported('markReminderSent'); },
    async customerStats(): Promise<CustomerStats> { throw unsupported('customerStats'); },
    async loadSample() { throw unsupported('loadSample (demo only)'); },
    async resetAll() { throw unsupported('resetAll (demo only)'); },
    subscribe() { return () => undefined; }, // TODO: supabase realtime channel on bookings
  };
}
