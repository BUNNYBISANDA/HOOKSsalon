/**
 * Reminder scheduling logic (pure). In production this runs on a schedule on the server:
 * see supabase/functions/send-reminders (pg_cron every 5 minutes).
 * In the demo, the admin page calls runReminderTick() once a minute while it is open.
 */
import { instantMs } from '@/shared/lib/time';
import type { Booking } from '@/shared/types';

export type ReminderKind = '24h' | '2h';
const LEAD_MS: Record<ReminderKind, number> = { '24h': 24 * 3600_000, '2h': 2 * 3600_000 };

export interface DueReminder {
  booking: Booking;
  kind: ReminderKind;
}

/**
 * A reminder is due when we are inside its window (lead time reached, appointment not started)
 * and it has not been sent. If both windows are open at once (booked <24h ahead), only the nearest one is sent,
 * so a customer never gets two reminders in the same minute.
 */
export function dueReminders(bookings: Booking[], nowMs: number): DueReminder[] {
  const out: DueReminder[] = [];
  for (const b of bookings) {
    if (b.status !== 'confirmed' || !b.phone) continue;
    const start = instantMs(b.date, b.startMin);
    if (nowMs >= start) continue;
    const kinds: ReminderKind[] = (['2h', '24h'] as const).filter(
      (k) => nowMs >= start - LEAD_MS[k] && !b.remindersSent.includes(k),
    );
    if (kinds.length > 0) out.push({ booking: b, kind: kinds[0] });
  }
  return out;
}
