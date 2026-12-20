/**
 * THE swap point for storage. Everything in the UI imports `repo` from here.
 * With VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY set, the Supabase backend is used; otherwise localStorage (demo).
 */
import { supabase } from '@/services/supabase';
import { createLocalRepo } from './localRepo';
import type { Repo } from './repo';
import { createSupabaseRepo } from './supabaseRepo';

export const repo: Repo = supabase ? createSupabaseRepo(supabase) : createLocalRepo();
export { BookingError } from './repo';
export type { CreateBookingInput, BookingErrorCode } from './repo';
