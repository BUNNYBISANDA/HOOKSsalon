import { repo } from '@/services/data';
import { dueReminders } from './reminders';
import { sendReminder } from './notifications';

/** Demo scheduler: send due reminders (logged only). Returns how many were sent. */
export async function runReminderTick(nowMs: number = Date.now()): Promise<number> {
  const [all, cfg] = await Promise.all([repo.listAllBookings(), repo.getConfig()]);
  const due = dueReminders(all, nowMs);
  for (const { booking, kind } of due) {
    await sendReminder({
      booking,
      service: cfg.services.find((s) => s.id === booking.serviceId),
      barber: cfg.barbers.find((x) => x.id === booking.barberId),
    }, kind);
    await repo.markReminderSent(booking.id, kind);
    // Sending the 2h reminder also closes the 24h window
    if (kind === '2h') await repo.markReminderSent(booking.id, '24h');
  }
  return due.length;
}
