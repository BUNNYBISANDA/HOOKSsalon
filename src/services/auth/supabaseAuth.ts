/**
 * Sign-in with Supabase Auth: Google (OAuth, PKCE), phone number (SMS code) and email code (staff).
 * The customer profile is the caller's row in public.customers (RPC upsert_my_profile);
 * the staff role comes from public.staff (RPC my_staff_role).
 */
import type { AuthError as SbAuthError, SupabaseClient, User } from '@supabase/supabase-js';
import { isValidThaiPhone, normalizePhone } from '@/shared/lib/phone';
import type { CustomerProfile, Lang } from '@/shared/types';
import { AuthError, fromE164, isValidEmail, toE164 } from './types';
import type { AuthBackend, AuthUser, Session, StaffRole } from './types';

function mapError(e: SbAuthError | { message: string; status?: number } | null): never | void {
  if (!e) return;
  const m = e.message.toLowerCase();
  const status = 'status' in e ? e.status : undefined;
  if (status === 429 || m.includes('rate limit') || m.includes('security purposes')) throw new AuthError('RATE_LIMIT', e.message);
  if (m.includes('expired')) throw new AuthError('CODE_EXPIRED', e.message);
  if (m.includes('invalid') && (m.includes('token') || m.includes('otp'))) throw new AuthError('BAD_CODE', e.message);
  if (m.includes('phone_taken')) throw new AuthError('PHONE_TAKEN', e.message);
  if (m.includes('provider is not enabled') || m.includes('unsupported phone provider') || m.includes('sms provider'))
    throw new AuthError('NOT_CONFIGURED', e.message);
  throw new AuthError('UNKNOWN', e.message);
}

function toUser(u: User): AuthUser {
  const provider = u.app_metadata?.provider === 'google' ? 'google' : u.phone ? 'phone' : 'email';
  const meta = u.user_metadata ?? {};
  return {
    id: u.id,
    email: u.email || null,
    phone: fromE164(u.phone),
    name: (meta.full_name as string) || (meta.name as string) || null,
    provider,
  };
}

/** After the Google redirect, drop `?code=` from the address bar (the session is already stored). */
function cleanOAuthParams() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has('code') && !url.searchParams.has('error') && !url.searchParams.has('error_code')) return;
  if (url.searchParams.has('error_code')) console.error('[auth] Google sign-in failed:', url.searchParams.get('error_code'), url.searchParams.get('error_description'));
  url.searchParams.delete('error_code');
  url.searchParams.delete('code');
  url.searchParams.delete('error');
  url.searchParams.delete('error_description');
  window.history.replaceState(null, '', url.pathname + (url.search === '?' ? '' : url.search) + url.hash);
}

export function createSupabaseAuth(sb: SupabaseClient): AuthBackend {
  return {
    demo: false,
    async load(): Promise<Session> {
      const { data } = await sb.auth.getSession();
      cleanOAuthParams();
      const u = data.session?.user;
      if (!u) return { user: null, profile: null, staffRole: null };
      const [prof, role] = await Promise.all([
        sb.from('customers').select('name,phone,email,lang').eq('user_id', u.id).maybeSingle(),
        sb.rpc('my_staff_role'),
      ]);
      const p = prof.data;
      const profile: CustomerProfile | null = p
        ? { name: p.name ?? '', phone: p.phone ?? '', email: p.email ?? '', lang: (p.lang === 'en' ? 'en' : 'th') as Lang }
        : null;
      return { user: toUser(u), profile, staffRole: (role.data as StaffRole) ?? null };
    },
    onChange(cb) {
      const { data } = sb.auth.onAuthStateChange((event) => {
        // Defer: Supabase forbids awaiting its own calls inside this callback.
        if (event !== 'TOKEN_REFRESHED') setTimeout(cb, 0);
      });
      return () => data.subscription.unsubscribe();
    },
    async signInWithGoogle(returnHash) {
      const { error } = await sb.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}${window.location.pathname}${returnHash}` },
      });
      mapError(error);
    },
    async sendPhoneCode(phone) {
      if (!isValidThaiPhone(phone)) throw new AuthError('INVALID_PHONE');
      const { error } = await sb.auth.signInWithOtp({ phone: toE164(phone), options: { channel: 'sms' } });
      mapError(error);
    },
    async verifyPhoneCode(phone, code) {
      const { error } = await sb.auth.verifyOtp({ phone: toE164(phone), token: code, type: 'sms' });
      mapError(error);
    },
    async sendEmailCode(email) {
      if (!isValidEmail(email)) throw new AuthError('INVALID_EMAIL');
      const { error } = await sb.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } });
      mapError(error);
    },
    async verifyEmailCode(email, code) {
      const { error } = await sb.auth.verifyOtp({ email: email.trim(), token: code, type: 'email' });
      mapError(error);
    },
    async saveProfile(p) {
      const { error } = await sb.rpc('upsert_my_profile', {
        p_name: p.name.trim(), p_phone: normalizePhone(p.phone), p_email: p.email.trim(), p_lang: p.lang,
      });
      mapError(error);
    },
    async signOut() {
      await sb.auth.signOut();
    },
  };
}
