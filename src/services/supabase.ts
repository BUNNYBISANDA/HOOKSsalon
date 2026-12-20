/**
 * The Supabase client, or null in demo mode.
 * Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local to switch the whole app
 * (data, sign-in, staff dashboard) from the in-browser demo to the real backend.
 */
import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';

const url: string | undefined = import.meta.env?.VITE_SUPABASE_URL;
const anonKey: string | undefined = import.meta.env?.VITE_SUPABASE_ANON_KEY;

export const supabase: SupabaseClient | null =
  url && anonKey
    ? createClient(url, anonKey, {
        auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true },
      })
    : null;

/** True when no backend is configured: accounts, bookings and emails stay in this browser. */
export const IS_DEMO = supabase === null;
