import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { safeNext, loginHash } from '@/app/router';
import { AuthError, CODE_LENGTH, DEMO_CODE, RESEND_SECONDS, draftProfile, isProfileComplete, isValidEmail, useAuth } from '@/services/auth';
import { IconArrow } from '@/shared/components/Icons';
import { Wordmark } from '@/shared/components/Wordmark';
import { useLang } from '@/shared/i18n/LangContext';
import type { StringKey } from '@/shared/i18n/strings';
import { isValidThaiPhone, normalizePhone } from '@/shared/lib/phone';
import type { CustomerProfile } from '@/shared/types';
import { OtpInput } from './OtpInput';
import './customerLogin.css';

/**
 * Email codes need custom SMTP and a `{{ .Token }}` email template in Supabase, so a production build only offers
 * them once VITE_EMAIL_LOGIN=1 says that is done. Demo mode and local development always show them.
 */
const EMAIL_LOGIN = import.meta.env.DEV || import.meta.env.VITE_EMAIL_LOGIN === '1';

/** Read before Supabase tidies the address bar: did Google send the visitor back with an error? */
const GOOGLE_FAILED = new URLSearchParams(window.location.search).has('error');

/** Survives the phone reloading the tab while the customer is in their mail app. */
const PENDING = 'hook.v1.login.pending';
const CODE_LIFETIME_MS = 60 * 60_000;

function readPending(): { email: string; at: number } | null {
  try {
    const p = JSON.parse(sessionStorage.getItem(PENDING) ?? 'null') as { email?: unknown; at?: unknown } | null;
    return p && typeof p.email === 'string' && typeof p.at === 'number' && Date.now() - p.at < CODE_LIFETIME_MS ? { email: p.email, at: p.at } : null;
  } catch {
    return null;
  }
}
function writePending(value: { email: string; at: number } | null) {
  try {
    if (value) sessionStorage.setItem(PENDING, JSON.stringify(value));
    else sessionStorage.removeItem(PENDING);
  } catch {
    /* storage blocked: the code screen just does not survive a reload */
  }
}

type Step = 'start' | 'code' | 'profile' | 'done';
type Field = 'name' | 'phone' | 'email';
const VALID: Record<Field, (v: string) => boolean> = { name: (v) => v.trim().length > 0, phone: isValidThaiPhone, email: isValidEmail };
const FIELDS: Field[] = ['name', 'phone', 'email'];

const GoogleLogo = () => (
  <span className="cl__g" aria-hidden="true">
    <svg viewBox="0 0 48 48" width="18" height="18">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  </span>
);

/** Customer sign-in: Google or an emailed code, then only the booking details still missing. Staff use AuthPage. */
export function CustomerLogin({ next }: { next?: string | null }) {
  const { t, lang } = useLang();
  const auth = useAuth();
  const target = safeNext(next, '#/');
  const toBook = target.startsWith('#/book');
  const emailOn = EMAIL_LOGIN || auth.demo;

  const [pending] = useState(readPending);
  const [step, setStep] = useState<Step>(pending ? 'code' : 'start');
  const [email, setEmail] = useState(pending?.email ?? '');
  const [sentAt, setSentAt] = useState(pending?.at ?? 0);
  const [now, setNow] = useState(Date.now());
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(() => (GOOGLE_FAILED ? t('clGoogleFail') : null));
  const [info, setInfo] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [profile, setProfile] = useState<CustomerProfile>({ name: '', phone: '', email: '', lang });
  const [missing, setMissing] = useState<Field[]>([]);
  const [tried, setTried] = useState(false);
  const handled = useRef(false);

  const left = Math.max(0, RESEND_SECONDS - Math.floor((now - sentAt) / 1000));
  useEffect(() => {
    if (step !== 'code' || left <= 0) return;
    const id = setTimeout(() => setNow(Date.now()), 1000);
    return () => clearTimeout(id);
  }, [step, left, now]);

  useEffect(() => { document.title = `${t('authSignIn')} · Hook Menclub`; }, [t]);

  const fail = useCallback((e: unknown, fallback: StringKey = 'authErrGeneric') => {
    const kind = e instanceof AuthError ? e.code : 'UNKNOWN';
    // Supabase answers a wrong code and an old one alike, so the message covers both.
    const key: StringKey = kind === 'BAD_CODE' || kind === 'CODE_EXPIRED' ? 'clWrong'
      : kind === 'RATE_LIMIT' ? 'authErrRate'
      : kind === 'INVALID_EMAIL' ? 'authErrEmail'
      : kind === 'PHONE_TAKEN' ? 'authErrPhoneTaken'
      : fallback;
    setError(t(key));
    if (kind === 'BAD_CODE' || kind === 'CODE_EXPIRED') setShake((n) => n + 1);
  }, [t]);

  const finish = useCallback(() => {
    writePending(null);
    setStep('done');
    // long enough for the tick to draw
    setTimeout(() => window.location.replace(target), 700);
  }, [target]);

  const save = useCallback(async (value: CustomerProfile) => {
    setBusy(true); setError(null);
    try {
      await auth.backend.saveProfile({ ...value, phone: normalizePhone(value.phone), lang });
      await auth.refresh();
      finish();
    } catch (err) {
      setMissing(FIELDS); // e.g. the number belongs to someone else: let every detail be corrected
      setStep('profile');
      fail(err);
    } finally { setBusy(false); }
  }, [auth, lang, finish, fail]);

  // Signed in (by code, back from Google, or already): go on, asking only for what a booking still lacks.
  useEffect(() => {
    if (auth.status !== 'ready' || !auth.user || handled.current) return;
    handled.current = true;
    if (isProfileComplete(auth.profile)) { finish(); return; }
    const draft = draftProfile({ user: auth.user, profile: auth.profile, staffRole: auth.staffRole }, lang);
    const lacking = FIELDS.filter((f) => !VALID[f](draft[f]));
    setProfile(draft);
    setError(null);
    writePending(null);
    if (lacking.length === 0) { void save(draft); return; }
    setMissing(lacking);
    setStep('profile');
  }, [auth.status, auth.user, auth.profile, auth.staffRole, lang, finish, save]);

  const google = async () => {
    setBusy(true); setError(null);
    try { await auth.backend.signInWithGoogle(loginHash(target)); }
    catch (e) { fail(e, 'clGoogleFail'); setBusy(false); }
    // on success the page is leaving for Google: stay busy so it cannot be tapped twice
    if (auth.demo) setBusy(false);
  };

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    setError(null); setInfo(null);
    if (!isValidEmail(email)) { setError(t('authErrEmail')); return; }
    setBusy(true);
    try {
      await auth.backend.sendEmailCode(email);
      const at = Date.now();
      writePending({ email: email.trim(), at });
      setSentAt(at); setNow(at); setCode('');
      if (step === 'code') setInfo(t('authResent'));
      setStep('code');
    } catch (err) { fail(err, 'clSendFail'); }
    finally { setBusy(false); }
  };

  const verify = async (value: string) => {
    if (busy || value.length < CODE_LENGTH) return;
    setBusy(true); setError(null); setInfo(null);
    try {
      await auth.backend.verifyEmailCode(email, value);
      // the session arrives through AuthProvider; the effect above moves on
    } catch (err) { fail(err); setCode(''); }
    finally { setBusy(false); }
  };

  const changeEmail = () => { writePending(null); setError(null); setInfo(null); setCode(''); setStep('start'); };

  const submitProfile = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setTried(true);
    if (FIELDS.every((f) => VALID[f](profile[f]))) void save(profile);
  };

  const field = (f: Field) => {
    const bad = tried && !VALID[f](profile[f]);
    const meta = {
      name: { label: t('fName'), type: 'text', auto: 'name', err: t('authErrName') },
      phone: { label: t('fPhone'), type: 'tel', auto: 'tel', err: t('errPhone') },
      email: { label: t('fEmail'), type: 'email', auto: 'email', err: t('authErrEmail') },
    }[f];
    return (
      <div className="field" key={f}>
        <label htmlFor={`cl-${f}`}>{meta.label}</label>
        <input id={`cl-${f}`} type={meta.type} autoComplete={meta.auto} maxLength={f === 'name' ? 80 : undefined} autoFocus={missing[0] === f}
          value={profile[f]} onChange={(e) => { setProfile({ ...profile, [f]: e.target.value }); setError(null); }}
          aria-invalid={bad || undefined} aria-describedby={bad ? `cl-${f}-err` : undefined} />
        {bad && <p className="cl__err" id={`cl-${f}-err`} role="alert">{meta.err}</p>}
      </div>
    );
  };

  // While the session is still being read, or about to be acted on, show no form that would flash away.
  const waiting = auth.status !== 'ready' || (!!auth.user && step !== 'profile' && step !== 'done');

  return (
    <main className="cl" id="main">
      <div className="cl__card">
        <a className="cl__logo" href="#/" aria-label={t('authClose')}><Wordmark size="sm" /></a>

        {waiting ? (
          <div className="cl__step cl__wait" role="status"><i className="cl__spin" aria-hidden="true" />{t('clLoading')}</div>
        ) : (
          <div className="cl__step" key={step}>
            {step === 'start' && (
              <>
                <h1 className="cl__title">{t('clTitle')}</h1>
                <p className="cl__lead">{t('clLead')}</p>
                <button type="button" className="btn btn--solid btn--block cl__btn" onClick={google} disabled={busy}>
                  <GoogleLogo />{t('authGoogle')}
                </button>
                {emailOn && (
                  <>
                    <p className="cl__or"><span>{t('authOr')}</span></p>
                    <form onSubmit={send} noValidate>
                      <div className="field">
                        <label htmlFor="cl-signin">{t('clEmailLabel')}</label>
                        <input id="cl-signin" type="email" inputMode="email" autoComplete="email" enterKeyHint="send" placeholder={t('clEmailPh')}
                          value={email} onChange={(e) => { setEmail(e.target.value); setError(null); }}
                          aria-invalid={!!error || undefined} aria-describedby={error ? 'cl-error' : undefined} />
                      </div>
                      <button type="submit" className="btn btn--solid btn--block cl__btn" disabled={busy}>
                        {busy ? t('authSending') : t('clSend')}<IconArrow className="btn__icon" />
                      </button>
                    </form>
                  </>
                )}
                {error && <p className="cl__err" id="cl-error" role="alert">{error}</p>}
                <p className="cl__note">{t('clNew')}</p>
              </>
            )}

            {step === 'code' && (
              <>
                <h1 className="cl__title">{t('clCheck')}</h1>
                <p className="cl__lead">{t('clCheckLead')}<br /><strong>{email.trim()}</strong></p>
                <OtpInput value={code} onChange={(v) => { setCode(v); setError(null); }} onComplete={verify} invalid={!!error} disabled={busy} shakeKey={shake} />
                <div className="cl__status" aria-live="polite">
                  {error ? <p className="cl__err" role="alert">{error}</p> : info ? <p>{info}</p> : null}
                </div>
                <button type="button" className="btn btn--solid btn--block cl__btn" onClick={() => verify(code)} disabled={busy || code.length < CODE_LENGTH}>
                  {busy ? t('authVerifying') : t('clVerify')}<IconArrow className="btn__icon" />
                </button>
                <div className="cl__links">
                  {left > 0
                    ? <span className="cl__countdown">{t('authResendIn', { n: left })}</span>
                    : <button type="button" className="cl__link" onClick={() => void send()} disabled={busy}>{t('clResend')}</button>}
                  <button type="button" className="cl__link" onClick={changeEmail}>{t('clChange')}</button>
                </div>
                {auth.demo && <p className="demo-hint">{t('authDemoCode', { code: DEMO_CODE })}</p>}
              </>
            )}

            {step === 'profile' && (
              <form onSubmit={submitProfile} noValidate>
                <h1 className="cl__title">{t('clLast')}</h1>
                <p className="cl__lead">{t('clLastLead')}</p>
                {missing.map(field)}
                {error && <p className="cl__err" role="alert">{error}</p>}
                <button type="submit" className="btn btn--solid btn--block cl__btn" disabled={busy}>
                  {busy ? t('authSaving') : toBook ? t('clToBooking') : t('clContinue')}<IconArrow className="btn__icon" />
                </button>
              </form>
            )}

            {step === 'done' && (
              <div className="cl__done" role="status">
                <svg className="cl__tick" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24" /><path d="m15 27 8 8 15-17" /></svg>
                <p>{toBook ? t('authDoneBook') : t('authDoneBack')}</p>
              </div>
            )}
          </div>
        )}

        <a className="cl__back" href="#/">← {t('clBack')}</a>
      </div>
    </main>
  );
}
