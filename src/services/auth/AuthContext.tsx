import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { supabase } from '@/services/supabase';
import type { CustomerProfile } from '@/shared/types';
import { createDemoAuth } from './demoAuth';
import { createSupabaseAuth } from './supabaseAuth';
import { isProfileComplete } from './types';
import type { AuthBackend, Session } from './types';

/** The one sign-in backend for the app (Supabase when configured, else the in-browser demo). */
export const auth: AuthBackend = supabase ? createSupabaseAuth(supabase) : createDemoAuth();

interface AuthCtx extends Session {
  /** 'loading' until the stored session has been read (avoid redirecting before that). */
  status: 'loading' | 'ready';
  demo: boolean;
  /** Signed in and has name + phone + email: can book. */
  canBook: boolean;
  /** Re-read the session and profile (after saving the profile, etc.). */
  refresh: () => Promise<void>;
  backend: AuthBackend;
}

const Ctx = createContext<AuthCtx | null>(null);
const EMPTY: Session = { user: null, profile: null, staffRole: null };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>(EMPTY);
  const [status, setStatus] = useState<'loading' | 'ready'>('loading');

  const refresh = useCallback(async () => {
    try {
      setSession(await auth.load());
    } catch (e) {
      console.error('[auth] could not load the session', e);
      setSession(EMPTY);
    } finally {
      setStatus('ready');
    }
  }, []);

  useEffect(() => {
    void refresh();
    return auth.onChange(() => void refresh());
  }, [refresh]);

  const value = useMemo<AuthCtx>(
    () => ({ ...session, status, demo: auth.demo, canBook: !!session.user && isProfileComplete(session.profile), refresh, backend: auth }),
    [session, status, refresh],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth outside AuthProvider');
  return c;
}

/** Profile to start the form from: what is saved, else what the sign-in provider told us. */
export function draftProfile(s: Session, lang: CustomerProfile['lang']): CustomerProfile {
  return {
    name: s.profile?.name || s.user?.name || '',
    phone: s.profile?.phone || s.user?.phone || '',
    email: s.profile?.email || s.user?.email || '',
    lang: s.profile?.lang ?? lang,
  };
}
