import { SHOP } from '../config/shop';
import type { Booking } from '../types';
import { addDays } from './time';

const p2 = (n: number) => String(n).padStart(2, '0');
const stamp = (date: string, min: number) => {
  const d = min >= 24 * 60 ? addDays(date, 1) : date;
  const m = min % (24 * 60);
  return `${d.replace(/-/g, '')}T${p2(Math.floor(m / 60))}${p2(m % 60)}00`;
};
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\n/g, '\\n');

/** RFC 5545 event in Asia/Bangkok (UTC+7, no DST). */
export function buildIcs(b: Booking, serviceName: string, chairLabel: string): string {
  const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Hook Menclub//Booking//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Bangkok',
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0700',
    'TZOFFSETTO:+0700',
    'TZNAME:ICT',
    'END:STANDARD',
    'END:VTIMEZONE',
    'BEGIN:VEVENT',
    `UID:${b.code}@hook-menclub`,
    `DTSTAMP:${now}`,
    `DTSTART;TZID=Asia/Bangkok:${stamp(b.date, b.startMin)}`,
    `DTEND;TZID=Asia/Bangkok:${stamp(b.date, b.endMin)}`,
    `SUMMARY:${esc(`Hook Menclub – ${serviceName}`)}`,
    `DESCRIPTION:${esc(`Booking ${b.code}\n${serviceName}\n${chairLabel}\nTel ${SHOP.phoneDisplay}`)}`,
    `LOCATION:${esc(SHOP.addressTh)}`,
    `GEO:${SHOP.lat};${SHOP.lng}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT2H',
    'ACTION:DISPLAY',
    'DESCRIPTION:Hook Menclub',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

export function downloadText(filename: string, text: string, mime: string) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
