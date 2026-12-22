import type { Booking, ShopConfig } from '@/shared/types';
import { formatPhone } from '@/shared/lib/phone';
import { fmtTime } from '@/shared/lib/time';
import { bookingService } from '@/shared/lib/selection';

const cell = (v: string | number) => {
  let s = String(v);
  // Neutralise spreadsheet formula injection
  if (/^[=+\-@]/.test(s) && !/^[+\-]?\d[\d.,]*$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function bookingsToCsv(list: Booking[], cfg: ShopConfig): string {
  const head = ['code', 'date', 'start', 'end', 'station', 'barber', 'service', 'price_thb', 'status', 'source', 'name', 'phone', 'note', 'created_at'];
  const rows = list.map((b) => {
    const svc = bookingService(b, cfg.services);
    const barber = cfg.barbers.find((x) => x.id === b.barberId);
    return [
      b.code, b.date, fmtTime(b.startMin), fmtTime(b.endMin), b.stationId,
      barber ? barber.name || `Barber ${barber.id}` : '',
      svc ? svc.nameEn : b.serviceId, b.price, b.status, b.source, b.customerName,
      formatPhone(b.phone), b.note, b.createdAt,
    ].map(cell).join(',');
  });
  return '﻿' + [head.join(','), ...rows].join('\r\n');
}
