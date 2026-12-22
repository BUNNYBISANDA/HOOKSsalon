import type { Summary } from '@/shared/lib/selection';

/** What the live summary and the review ticket both show. Empty fields are left out, never guessed. */
export interface Appointment {
  picked: Summary;
  /** Barber name, or "any available" */
  barber: string | null;
  chair: string | null;
  date: string | null;
  time: number | null;
}
