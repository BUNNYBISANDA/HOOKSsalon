import type { CustomerProfile } from '@/shared/types';
import { isValidThaiPhone, normalizePhone } from '@/shared/lib/phone';

/** Staff role from public.staff; null = not staff (a customer). */
export type StaffRole = 'owner' | 'barber' | null;

export interface AuthUser {
  id: string;
  email: string | null;
  /** Normalised 0XXXXXXXXX when the account has a verified phone */
  phone: string | null;
  /** Display name from Google, if any */
  name: string | null;
  provider: 'google' | 'phone' | 'email';
}

export interface Session {
  user: AuthUser | null;
  profile: CustomerProfile | null;
  staffRole: StaffRole;
}

export type AuthErrorCode =
  | 'BAD_CODE'
  | 'CODE_EXPIRED'
  | 'RATE_LIMIT'
  | 'INVALID_PHONE'
  | 'INVALID_EMAIL'
  | 'PHONE_TAKEN'
  | 'NOT_CONFIGURED'
  | 'UNKNOWN';

export class AuthError extends Error {
  constructor(public code: AuthErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'AuthError';
  }
}

/** One sign-in backend: Supabase Auth in production, localStorage in demo mode. */
export interface AuthBackend {
  readonly demo: boolean;
  load(): Promise<Session>;
  onChange(cb: () => void): () => void;
  /** Redirects away to Google; comes back to `returnHash` on this page. */
  signInWithGoogle(returnHash: string): Promise<void>;
  sendPhoneCode(phone: string): Promise<void>;
  verifyPhoneCode(phone: string, code: string): Promise<void>;
  sendEmailCode(email: string): Promise<void>;
  verifyEmailCode(email: string, code: string): Promise<void>;
  saveProfile(profile: CustomerProfile): Promise<void>;
  signOut(): Promise<void>;
}

export const CODE_LENGTH = 6;
/** Seconds before "send the code again" is allowed (Supabase's default SMS/email rate limit is 60 s). */
export const RESEND_SECONDS = 60;

export const isValidEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());

/** 0812345678 → +66812345678 (what Supabase / SMS providers expect). */
export function toE164(phone: string): string {
  const p = normalizePhone(phone);
  return p.startsWith('0') ? `+66${p.slice(1)}` : p;
}

/** +66812345678 / 66812345678 → 0812345678 */
export const fromE164 = (phone: string | null | undefined): string | null => (phone ? normalizePhone(phone.startsWith('+') ? phone : `+${phone}`) : null);

/** Everything a booking needs: a name, a Thai phone the barber can call, and an email for the confirmation. */
export function isProfileComplete(p: CustomerProfile | null): p is CustomerProfile {
  return !!p && p.name.trim().length > 0 && isValidThaiPhone(p.phone) && isValidEmail(p.email);
}

/** Keep only digits, at most `CODE_LENGTH` of them (paste-friendly). */
export const cleanCode = (s: string) => s.replace(/\D/g, '').slice(0, CODE_LENGTH);
