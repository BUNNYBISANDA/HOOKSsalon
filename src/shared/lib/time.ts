import type { Lang } from '@/shared/types';

export const TZ = 'Asia/Bangkok';
/** Bangkok is UTC+7 all year (no DST). */
const BKK_OFFSET_MS = 7 * 3600_000;

export interface Now {
  /** YYYY-MM-DD in Bangkok */
  date: string;
  /** Minutes after midnight in Bangkok */
  minutes: number;
  ms: number;
}

const dtf = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function bangkokNow(ms: number = Date.now()): Now {
  const p: Record<string, string> = {};
  for (const part of dtf.formatToParts(new Date(ms))) p[part.type] = part.value;
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    minutes: Number(p.hour) * 60 + Number(p.minute),
    ms,
  };
}

const pad = (n: number) => String(n).padStart(2, '0');

function parts(date: string): [number, number, number] {
  const [y, m, d] = date.split('-').map(Number);
  return [y, m, d];
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = parts(date);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

export function nextDays(from: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addDays(from, i));
}

export function fmtTime(min: number): string {
  return `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
}

/** Real instant (ms since epoch) of a Bangkok wall-clock date + minutes. */
export function instantMs(date: string, minutes: number): number {
  const [y, m, d] = parts(date);
  return Date.UTC(y, m - 1, d, 0, minutes) - BKK_OFFSET_MS;
}

function utcNoon(date: string): Date {
  const [y, m, d] = parts(date);
  return new Date(Date.UTC(y, m - 1, d, 12));
}

const locale = (lang: Lang) => (lang === 'th' ? 'th-TH' : 'en-GB');

export function fmtWeekdayShort(date: string, lang: Lang): string {
  return new Intl.DateTimeFormat(locale(lang), { timeZone: 'UTC', weekday: 'short' }).format(utcNoon(date));
}

export function fmtDayNum(date: string): string {
  return String(parts(date)[2]);
}

export function fmtMonthShort(date: string, lang: Lang): string {
  return new Intl.DateTimeFormat(locale(lang), { timeZone: 'UTC', month: 'short' }).format(utcNoon(date));
}

export function fmtDateLong(date: string, lang: Lang): string {
  return new Intl.DateTimeFormat(locale(lang), {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(utcNoon(date));
}

export function fmtDateShort(date: string, lang: Lang): string {
  return new Intl.DateTimeFormat(locale(lang), {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(utcNoon(date));
}
