/**
 * Demo sign-in (no backend): accounts live in this browser's localStorage.
 * Google signs in a sample account; every phone number or email accepts the code DEMO_CODE.
 */
import { isValidThaiPhone, normalizePhone } from '@/shared/lib/phone';
import type { CustomerProfile } from '@/shared/types';
import { AuthError, isValidEmail } from './types';
import type { AuthBackend, AuthUser, Session } from './types';

export const DEMO_CODE = '123456';
const K_SESSION = 'hook.v1.auth.session';
const K_PROFILES = 'hook.v1.auth.profiles';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function createDemoAuth(): AuthBackend {
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((cb) => cb());
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('storage', (e) => { if (e.key === K_SESSION || e.key === K_PROFILES) emit(); });
  }
  const setUser = (user: AuthUser | null) => {
    if (user) localStorage.setItem(K_SESSION, JSON.stringify(user));
    else localStorage.removeItem(K_SESSION);
    emit();
  };
  const checkCode = (code: string) => {
    if (code !== DEMO_CODE) throw new AuthError('BAD_CODE');
  };

  return {
    demo: true,
    async load(): Promise<Session> {
      const user = read<AuthUser | null>(K_SESSION, null);
      const profiles = read<Record<string, CustomerProfile>>(K_PROFILES, {});
      return { user, profile: user ? profiles[user.id] ?? null : null, staffRole: null };
    },
    onChange(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    async signInWithGoogle() {
      await wait(700);
      setUser({ id: 'demo-google', email: 'demo.customer@gmail.com', phone: null, name: 'Demo Customer', provider: 'google' });
    },
    async sendPhoneCode(phone) {
      if (!isValidThaiPhone(phone)) throw new AuthError('INVALID_PHONE');
      await wait(600);
    },
    async verifyPhoneCode(phone, code) {
      await wait(500);
      checkCode(code);
      const p = normalizePhone(phone);
      setUser({ id: `demo-phone-${p}`, email: null, phone: p, name: null, provider: 'phone' });
    },
    async sendEmailCode(email) {
      if (!isValidEmail(email)) throw new AuthError('INVALID_EMAIL');
      await wait(600);
    },
    async verifyEmailCode(email, code) {
      await wait(500);
      checkCode(code);
      const e = email.trim().toLowerCase();
      setUser({ id: `demo-email-${e}`, email: e, phone: null, name: null, provider: 'email' });
    },
    async saveProfile(profile) {
      const user = read<AuthUser | null>(K_SESSION, null);
      if (!user) throw new AuthError('UNKNOWN', 'not signed in');
      const profiles = read<Record<string, CustomerProfile>>(K_PROFILES, {});
      const phone = normalizePhone(profile.phone);
      if (Object.entries(profiles).some(([id, p]) => id !== user.id && p.phone === phone)) throw new AuthError('PHONE_TAKEN');
      profiles[user.id] = { ...profile, name: profile.name.trim(), email: profile.email.trim(), phone };
      localStorage.setItem(K_PROFILES, JSON.stringify(profiles));
      await wait(300);
      emit();
    },
    async signOut() {
      setUser(null);
    },
  };
}
