/**
 * Supabase repo: the real backend (supabase/schema.sql).
 * Public path (anon / any signed-in user): getConfig, getBusy.
 * Signed-in customers: createBooking (web), listMyBookings, cancelMyBooking — through RPCs that only touch the caller's rows.
 * Staff (rows in public.staff): everything else, through the "staff all …" RLS policies.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { STATION_IDS, pickAnyStation, stationFree } from '@/shared/lib/availability';
import type { Interval } from '@/shared/lib/availability';
import { isValidThaiPhone, normalizePhone } from '@/shared/lib/phone';
import type { Booking, BookingStatus, ShopConfig } from '@/shared/types';
import { BookingError } from './repo';
import type { BookingErrorCode, CreateBookingInput, CustomerStats, Repo } from './repo';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const p2 = (n: number) => String(n).padStart(2, '0');

/** Bangkok wall time → ISO instant (UTC+7, no DST). */
export const bangkokIso = (date: string, min: number) => `${date}T${p2(Math.floor(min / 60))}:${p2(min % 60)}:00+07:00`;

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const BOOKING_COLS =
  'id,code,service_id,station_id,barber_id,booking_date,start_min,end_min,price,price_plus,customer_name,phone,email,note,status,source,created_at,reminder_24h_sent_at,reminder_2h_sent_at';

export function rowToBooking(r: Row): Booking {
  const sent: Array<'24h' | '2h'> = [];
  if (r.reminder_24h_sent_at) sent.push('24h');
  if (r.reminder_2h_sent_at) sent.push('2h');
  return {
    id: r.id,
    code: r.code,
    serviceId: r.service_id,
    stationId: r.station_id,
    barberId: r.barber_id ?? null,
    date: r.booking_date,
    startMin: r.start_min,
    endMin: r.end_min,
    price: r.price,
    pricePlus: !!r.price_plus,
    customerName: r.customer_name,
    phone: r.phone ?? '',
    ...(r.email ? { email: r.email } : {}),
    note: r.note ?? '',
    status: r.status,
    source: r.source,
    createdAt: r.created_at,
    remindersSent: sent,
  };
}

/** Postgres `raise exception 'slot_taken'` etc. → BookingError code. */
export function errorCode(message: string): BookingErrorCode {
  const m = message.toLowerCase();
  if (m.includes('slot_taken') || m.includes('no_double_booking') || m.includes('exclusion')) return 'SLOT_TAKEN';
  if (m.includes('not_signed_in')) return 'NOT_SIGNED_IN';
  if (m.includes('profile_incomplete')) return 'PROFILE_INCOMPLETE';
  if (m.includes('too_late')) return 'TOO_LATE';
  if (m.includes('not_found')) return 'NOT_FOUND';
  if (m.includes('past')) return 'PAST';
  if (m.includes('after_hours') || m.includes('too_far')) return 'AFTER_HOURS';
  if (m.includes('invalid_phone')) return 'INVALID_PHONE';
  if (m.includes('invalid_name')) return 'INVALID_NAME';
  return 'INVALID_SERVICE';
}

export function createSupabaseRepo(sb: SupabaseClient): Repo {
  const listeners = new Set<() => void>();
  let channel: ReturnType<SupabaseClient['channel']> | null = null;
  const emit = () => listeners.forEach((cb) => cb());

  const fail = (error: { message: string } | null) => {
    if (error) throw new BookingError(errorCode(error.message), error.message);
  };

  const repo: Repo = {
    // One service per booking until supabase/pending/multi_service.sql is reviewed and applied.
    capabilities: { multiService: false },

    async getConfig(): Promise<ShopConfig> {
      const [barbers, services, contacts] = await Promise.all([
        sb.from('barbers').select('id,name,station_id').order('id'),
        sb.from('services').select('*').order('sort'),
        // staff only (RLS): everyone else simply gets no rows
        sb.from('barber_contacts').select('barber_id,email'),
      ]);
      if (barbers.error) throw new Error(barbers.error.message);
      if (services.error) throw new Error(services.error.message);
      const emails = new Map<number, string>((contacts.data ?? []).map((c: Row) => [c.barber_id, c.email]));
      return {
        barbers: (barbers.data ?? []).map((b: Row) => ({
          id: b.id, name: b.name, stationId: b.station_id, ...(emails.has(b.id) ? { email: emails.get(b.id) } : {}),
        })),
        services: (services.data ?? []).map((s: Row) => ({
          id: s.id, nameTh: s.name_th, nameEn: s.name_en, noteTh: s.note_th ?? undefined, noteEn: s.note_en ?? undefined,
          price: s.price, plus: s.price_plus, durationMin: s.duration_min, group: s.grp,
        })),
      };
    },

    async getBusy(date): Promise<Interval[]> {
      const { data, error } = await sb.rpc('get_busy', { p_date: date });
      if (error) throw new Error(error.message);
      return (data as Row[]).map((r) => ({ stationId: r.station_id, startMin: r.start_min, endMin: r.end_min }));
    },

    async createBooking(input: CreateBookingInput): Promise<Booking> {
      if (input.serviceIds && input.serviceIds.length > 1) throw new BookingError('INVALID_SERVICE', 'multi_service_not_enabled');
      if (input.staff) return staffCreate(input);
      // Name, phone and email come from the signed-in customer's profile on the server.
      const { data, error } = await sb.rpc('create_booking', {
        p_service_id: input.serviceId, p_date: input.date, p_start_min: input.startMin,
        p_station_id: input.stationId, p_note: input.note ?? '',
      });
      fail(error);
      const r = (data as Row[])[0];
      emit();
      return {
        id: r.id, code: r.code, serviceId: input.serviceId, stationId: r.station_id, barberId: r.barber_id, date: input.date,
        startMin: input.startMin, endMin: r.end_min, price: r.price, pricePlus: r.price_plus, customerName: input.customerName.trim(),
        phone: normalizePhone(input.phone), ...(input.email ? { email: input.email } : {}), ...(input.userId ? { userId: input.userId } : {}),
        note: input.note ?? '', status: 'confirmed', source: 'web', createdAt: new Date().toISOString(), remindersSent: [],
      };
    },

    async listMyBookings(): Promise<Booking[]> {
      const { data, error } = await sb.rpc('my_bookings');
      if (error) throw new Error(error.message);
      return (data as Row[]).map(rowToBooking);
    },

    async cancelMyBooking(_userId, bookingId) {
      const { data, error } = await sb.rpc('cancel_my_booking', { p_booking_id: bookingId });
      fail(error);
      emit();
      return rowToBooking((data as Row[])[0]);
    },

    async saveConfig(config) {
      const barbers = config.barbers.map((b) => ({ id: b.id, name: b.name, station_id: b.stationId }));
      // Swapping two barbers' stations would briefly break the unique(station_id): clear them first.
      let r = await sb.from('barbers').update({ station_id: null }).in('id', barbers.map((b) => b.id));
      if (r.error) throw new Error(r.error.message);
      r = await sb.from('barbers').upsert(barbers);
      if (r.error) throw new Error(r.error.message);
      const contacts = config.barbers.map((b) => ({ barber_id: b.id, email: (b.email ?? '').trim() }));
      const keep = contacts.filter((c) => c.email);
      const drop = contacts.filter((c) => !c.email).map((c) => c.barber_id);
      if (keep.length) {
        r = await sb.from('barber_contacts').upsert(keep);
        if (r.error) throw new Error(r.error.message);
      }
      if (drop.length) await sb.from('barber_contacts').delete().in('barber_id', drop);
      for (const s of config.services) {
        r = await sb.from('services').update({ price: s.price, duration_min: s.durationMin }).eq('id', s.id);
        if (r.error) throw new Error(r.error.message);
      }
      emit();
    },

    async listBookings(date): Promise<Booking[]> {
      const { data, error } = await sb.from('bookings').select(BOOKING_COLS).eq('booking_date', date).order('start_min').order('station_id');
      if (error) throw new Error(error.message);
      return (data ?? []).map(rowToBooking);
    },

    async listAllBookings(): Promise<Booking[]> {
      const { data, error } = await sb.from('bookings').select(BOOKING_COLS).order('booking_date').order('start_min');
      if (error) throw new Error(error.message);
      return (data ?? []).map(rowToBooking);
    },

    async setStatus(id: string, status: BookingStatus) {
      const { error } = await sb.from('bookings').update({ status }).eq('id', id);
      fail(error);
      emit();
    },

    async markReminderSent(id, kind) {
      const col = kind === '24h' ? 'reminder_24h_sent_at' : 'reminder_2h_sent_at';
      await sb.from('bookings').update({ [col]: new Date().toISOString() }).eq('id', id);
    },

    async customerStats(phone): Promise<CustomerStats> {
      const p = normalizePhone(phone);
      if (!p) return { visits: 0, noShows: 0 };
      const { data } = await sb.from('customers').select('visits,no_show_count').eq('phone', p).maybeSingle();
      return { visits: data?.visits ?? 0, noShows: data?.no_show_count ?? 0 };
    },

    async loadSample() { throw new Error('Sample data is only available in demo mode'); },
    async resetAll() { throw new Error('Reset is only available in demo mode'); },

    subscribe(cb) {
      listeners.add(cb);
      if (!channel) {
        channel = sb
          .channel('bookings-changes')
          .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, emit)
          .subscribe();
      }
      return () => {
        listeners.delete(cb);
        if (listeners.size === 0 && channel) { void sb.removeChannel(channel); channel = null; }
      };
    },
  };

  /** Staff walk-in / phone / LINE booking: direct insert (RLS: staff only). The exclusion constraint is the final guard. */
  async function staffCreate(input: CreateBookingInput): Promise<Booking> {
    const cfg = await repo.getConfig();
    const svc = cfg.services.find((s) => s.id === input.serviceId);
    if (!svc) throw new BookingError('INVALID_SERVICE');
    const phone = normalizePhone(input.phone);
    if (phone && !isValidThaiPhone(phone)) throw new BookingError('INVALID_PHONE');
    const endMin = input.startMin + svc.durationMin;
    const busy = await repo.getBusy(input.date);
    let stationId: number;
    if (input.stationId === null) {
      const picked = pickAnyStation(busy, input.startMin, endMin);
      if (picked === null) throw new BookingError('SLOT_TAKEN');
      stationId = picked;
    } else {
      if (!STATION_IDS.includes(input.stationId)) throw new BookingError('INVALID_STATION');
      if (!stationFree(busy, input.stationId, input.startMin, endMin)) throw new BookingError('SLOT_TAKEN');
      stationId = input.stationId;
    }
    let code = 'HK-';
    for (let i = 0; i < 5; i++) code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    const barber = cfg.barbers.find((b) => b.stationId === stationId);
    const { data, error } = await sb.from('bookings').insert({
      code, service_id: svc.id, station_id: stationId, barber_id: barber?.id ?? null,
      customer_name: input.customerName.trim() || 'Walk-in', phone, note: (input.note ?? '').trim().slice(0, 200),
      booking_date: input.date, start_min: input.startMin, end_min: endMin, starts_at: bangkokIso(input.date, input.startMin),
      price: svc.price, price_plus: !!svc.plus, source: input.source,
    }).select(BOOKING_COLS).single();
    fail(error);
    emit();
    return rowToBooking(data as Row);
  }

  return repo;
}
