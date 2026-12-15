/**
 * THE swap point for storage. Everything in the UI imports `repo` from here.
 * To use Supabase instead of localStorage, build a repo with createSupabaseRepo(client) and export it.
 */
import { createLocalRepo } from './localRepo';
import type { Repo } from './repo';

export const repo: Repo = createLocalRepo();
export { BookingError } from './repo';
export type { CreateBookingInput, BookingErrorCode } from './repo';
