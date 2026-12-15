import { addDays } from '@/shared/lib/time';
import type { Now } from '@/shared/lib/time';
import type { Booking, BookingSource, ShopConfig } from '@/shared/types';

type Row = [dayOffset: number, station: number, start: string, serviceId: string, source: BookingSource];

// Clearly fake customers (Sample A, B …) with dummy phone numbers. No overlaps per station.
const ROWS: Row[] = [
  [-1, 1, '11:00', 'cut', 'web'],
  [-1, 2, '12:00', 'cut-wash', 'phone'],
  [-1, 3, '15:00', 'cut-shave', 'line'],
  [0, 1, '11:00', 'cut', 'web'],
  [0, 1, '12:00', 'cut-wash', 'line'],
  [0, 1, '16:00', 'cut', 'web'],
  [0, 2, '10:30', 'cut-shave', 'phone'],
  [0, 2, '13:00', 'perm-curly', 'web'],
  [0, 3, '11:30', 'cut-wash-shave', 'walk-in'],
  [0, 3, '14:00', 'kids-6-12', 'web'],
  [0, 3, '17:30', 'cut-wash', 'web'],
  [0, 4, '15:00', 'gray-dye', 'phone'],
  [0, 4, '17:30', 'cut', 'web'],
  [1, 1, '10:30', 'cut', 'web'],
  [1, 1, '13:00', 'cut-wash', 'line'],
  [1, 2, '11:00', 'perm-volume', 'phone'],
  [1, 3, '14:30', 'hair-tattoo', 'web'],
  [1, 4, '16:00', 'cut-shave', 'web'],
  [2, 2, '12:30', 'cut', 'web'],
  [2, 4, '11:00', 'wash-set', 'line'],
];

const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

export function buildSample(cfg: ShopConfig, now: Now): Booking[] {
  const out: Booking[] = [];
  ROWS.forEach(([offset, station, start, serviceId, source], i) => {
    const svc = cfg.services.find((s) => s.id === serviceId);
    if (!svc) return;
    const date = addDays(now.date, offset);
    const startMin = toMin(start);
    const endMin = startMin + svc.durationMin;
    const over = offset < 0 || (offset === 0 && endMin <= now.minutes);
    const status = over ? (i % 7 === 2 ? 'no-show' : 'done') : 'confirmed';
    const barber = cfg.barbers.find((b) => b.stationId === station) ?? null;
    out.push({
      id: `sample-${i}`,
      code: `HK-S${i.toString(36).toUpperCase().padStart(4, 'X')}`,
      serviceId,
      stationId: station,
      barberId: barber?.id ?? null,
      date,
      startMin,
      endMin,
      price: svc.price,
      pricePlus: svc.plus,
      customerName: `Sample ${String.fromCharCode(65 + (i % 26))}`,
      phone: `080000${String(1000 + i)}`,
      note: '',
      status,
      source,
      createdAt: new Date(now.ms).toISOString(),
      remindersSent: [],
    });
  });
  return out;
}
