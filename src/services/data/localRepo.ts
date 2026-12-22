import { STATION_IDS, fitsInHours, isPastSlot, pickAnyStation, stationFree } from '@/shared/lib/availability';
import type { Interval } from '@/shared/lib/availability';
import { isValidThaiPhone, normalizePhone } from '@/shared/lib/phone';
import { bangkokNow } from '@/shared/lib/time';
import { overlap, summarize } from '@/shared/lib/selection';
import type { Booking, BookingStatus, ShopConfig } from '@/shared/types';
import { defaultConfig } from './defaults';
import { BookingError } from './repo';
import type { CreateBookingInput, CustomerStats, Repo } from './repo';
import { buildSample } from './sample';

const K_CONFIG = 'hook.v1.config';
const K_BOOKINGS = 'hook.v1.bookings';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
}

const isActive = (b: Booking) => b.status !== 'cancelled';

export function createLocalRepo(): Repo {
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((cb) => cb());

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('storage', (e) => {
      if (e.key === null || e.key.startsWith('hook.v1.')) emit();
    });
  }

  const config = (): ShopConfig => {
    const stored = read<ShopConfig | null>(K_CONFIG, null);
    return stored ?? defaultConfig();
  };
  const bookings = (): Booking[] => read<Booking[]>(K_BOOKINGS, []);
  const saveBookings = (list: Booking[]) => write(K_BOOKINGS, list);

  function newCode(existing: Booking[]): string {
    for (;;) {
      let s = '';
      for (let i = 0; i < 5; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
      const code = `HK-${s}`;
      if (!existing.some((b) => b.code === code)) return code;
    }
  }

  const repo: Repo = {
    capabilities: { multiService: true },

    async getConfig() {
      return config();
    },

    async getBusy(date) {
      return bookings()
        .filter((b) => b.date === date && isActive(b))
        .map<Interval>((b) => ({ stationId: b.stationId, startMin: b.startMin, endMin: b.endMin }));
    },

    async createBooking(input: CreateBookingInput) {
      // Everything below runs synchronously (no await) so the check-and-write is atomic.
      const cfg = config();
      const ids = input.serviceIds && input.serviceIds.length > 0 ? input.serviceIds : [input.serviceId];
      if (new Set(ids).size !== ids.length || !ids.includes(input.serviceId)) throw new BookingError('INVALID_SERVICE');
      if (ids.some((id) => !cfg.services.some((s) => s.id === id))) throw new BookingError('INVALID_SERVICE');
      // never charge twice for the same thing (e.g. a haircut and a haircut + wash)
      for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (overlap(ids[i], ids[j])) throw new BookingError('INVALID_SERVICE');
      const sum = summarize(ids, cfg.services);
      const svc = { id: input.serviceId, durationMin: sum.durationMin, price: sum.total, plus: sum.variable };

      const name = input.customerName.trim();
      const phone = normalizePhone(input.phone);
      if (!input.staff) {
        if (name.length < 1 || name.length > 80) throw new BookingError('INVALID_NAME');
        if (!isValidThaiPhone(phone)) throw new BookingError('INVALID_PHONE');
      } else if (phone && !isValidThaiPhone(phone)) {
        throw new BookingError('INVALID_PHONE');
      }

      const startMin = input.startMin;
      const endMin = startMin + svc.durationMin;
      if (!fitsInHours(startMin, svc.durationMin)) throw new BookingError('AFTER_HOURS');
      if (!input.staff && isPastSlot(input.date, startMin, bangkokNow())) throw new BookingError('PAST');

      const all = bookings();
      const busy = all
        .filter((b) => b.date === input.date && isActive(b))
        .map<Interval>((b) => ({ stationId: b.stationId, startMin: b.startMin, endMin: b.endMin }));

      let stationId: number;
      if (input.stationId === null) {
        const picked = pickAnyStation(busy, startMin, endMin);
        if (picked === null) throw new BookingError('SLOT_TAKEN');
        stationId = picked;
      } else {
        if (!STATION_IDS.includes(input.stationId)) throw new BookingError('INVALID_STATION');
        if (!stationFree(busy, input.stationId, startMin, endMin)) throw new BookingError('SLOT_TAKEN');
        stationId = input.stationId;
      }

      const barber = cfg.barbers.find((b) => b.stationId === stationId) ?? null;
      const booking: Booking = {
        id: crypto.randomUUID(),
        code: newCode(all),
        serviceId: svc.id,
        ...(ids.length > 1 ? { serviceIds: sum.items.map((s) => s.id) } : {}),
        stationId,
        barberId: barber ? barber.id : null,
        date: input.date,
        startMin,
        endMin,
        price: svc.price,
        pricePlus: svc.plus,
        customerName: name || 'Walk-in',
        phone,
        ...(input.email ? { email: input.email.trim() } : {}),
        ...(input.userId ? { userId: input.userId } : {}),
        note: (input.note ?? '').trim().slice(0, 200),
        status: 'confirmed',
        source: input.source,
        createdAt: new Date().toISOString(),
        remindersSent: [],
      };
      saveBookings([...all, booking]);
      emit();
      return booking;
    },

    async saveConfig(next) {
      write(K_CONFIG, next);
      emit();
    },

    async listBookings(date) {
      return bookings()
        .filter((b) => b.date === date)
        .sort((a, b) => a.startMin - b.startMin || a.stationId - b.stationId);
    },

    async listAllBookings() {
      return bookings().sort((a, b) => (a.date + a.startMin).localeCompare(b.date + b.startMin) || a.startMin - b.startMin);
    },

    async setStatus(id: string, status: BookingStatus) {
      const list = bookings();
      const i = list.findIndex((b) => b.id === id);
      if (i < 0) throw new BookingError('NOT_FOUND');
      list[i] = { ...list[i], status };
      saveBookings(list);
      emit();
    },

    async markReminderSent(id, kind) {
      const list = bookings();
      const i = list.findIndex((b) => b.id === id);
      if (i < 0) return;
      if (!list[i].remindersSent.includes(kind)) list[i] = { ...list[i], remindersSent: [...list[i].remindersSent, kind] };
      saveBookings(list);
      emit();
    },

    async customerStats(phone): Promise<CustomerStats> {
      const p = normalizePhone(phone);
      if (!p) return { visits: 0, noShows: 0 };
      const mine = bookings().filter((b) => b.phone === p);
      return {
        visits: mine.filter((b) => b.status === 'done').length,
        noShows: mine.filter((b) => b.status === 'no-show').length,
      };
    },

    async listMyBookings(userId) {
      return bookings()
        .filter((b) => b.userId === userId)
        .sort((a, b) => (b.date + String(b.startMin).padStart(4, '0')).localeCompare(a.date + String(a.startMin).padStart(4, '0')));
    },

    async cancelMyBooking(userId, bookingId) {
      const list = bookings();
      const i = list.findIndex((b) => b.id === bookingId && b.userId === userId);
      if (i < 0) throw new BookingError('NOT_FOUND');
      if (list[i].status !== 'confirmed' || isPastSlot(list[i].date, list[i].startMin, bangkokNow())) throw new BookingError('TOO_LATE');
      list[i] = { ...list[i], status: 'cancelled' };
      saveBookings(list);
      emit();
      return list[i];
    },

    async loadSample() {
      saveBookings(buildSample(config(), bangkokNow()));
      emit();
    },

    async resetAll() {
      localStorage.removeItem(K_BOOKINGS);
      localStorage.removeItem(K_CONFIG);
      localStorage.removeItem('hook.v1.outbox');
      emit();
    },

    subscribe(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
  };
  return repo;
}
