import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { loginHash, safeNext } from '@/app/router';
import { AuthError, DEMO_CODE, RESEND_SECONDS, draftProfile, isProfileComplete, isValidEmail, useAuth } from '@/services/auth';
import { IconArrow, IconScissors } from '@/shared/components/Icons';
import { Wordmark } from '@/shared/components/Wordmark';
import { useLang } from '@/shared/i18n/LangContext';
import type { StringKey } from '@/shared/i18n/strings';
import { isValidThaiPhone, normalizePhone } from '@/shared/lib/phone';
import type { CustomerProfile } from '@/shared/types';
import interiorImg from '@/assets/images/interior.webp';
import { OtpInput } from './OtpInput';

type Step = 'choose' | 'phone' | 'email' | 'code' | 'profile' | 'done';
type Via = 'phone' | 'email';

const ERR: Record<string, StringKey> = {
  BAD_CODE: 'authErrBadCode',
  CODE_EXPIRED: 'authErrExpired',
  RATE_LIMIT: 'authErrRate',
  INVALID_PHONE: 'errPhone',
  INVALID_EMAIL: 'authErrEmail',
  PHONE_TAKEN: 'authErrPhoneTaken',
  NOT_CONFIGURED: 'authErrConfig',
};

const GoogleG = () => (
  <svg className="btn__icon" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="currentColor" d="M21.35 11.1H12v2.98h5.35c-.23 1.4-1.6 4.1-5.35 4.1a6 6 0 0 1 0-12c1.9 0 3.17.8 3.9 1.5l2.66-2.56A9.9 9.9 0 0 0 12 2.2a9.8 9.8 0 1 0 0 19.6c5.65 0 9.4-3.97 9.4-9.57 0-.64-.07-1.13-.15-1.13z" />
  </svg>
);

/** Slides/fades its children whenever `id` changes, and animates the card height between steps. */
function Morph({ id, children }: { id: string; children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const o = outer.current, i = inner.current;
    if (!o || !i || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => { o.style.height = `${i.offsetHeight}px`; });
    ro.observe(i);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="morph" ref={outer}>
      <div ref={inner}>
        <div className="morph__inner" key={id}>{children}</div>
      </div>
    </div>
  );
}

/** A countdown that lets the visitor ask for a new code once it reaches zero. */
function useCountdown() {
  const [left, setLeft] = useState(RESEND_SECONDS);
  useEffect(() => {
    if (left <= 0) return;
    const id = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [left]);
  return { left, restart: () => setLeft(RESEND_SECONDS) };
}

function ResendRing({ left, onResend, busy }: { left: number; onResend: () => void; busy: boolean }) {
  const { t } = useLang();
  const R = 9;
  const C = 2 * Math.PI * R;
  if (left <= 0) {
    return <button type="button" className="link-btn" onClick={onResend} disabled={busy}>{t('authResend')}</button>;
  }
  return (
    <span className="resend" role="status">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <circle cx="12" cy="12" r={R} fill="none" stroke="var(--grey-line)" strokeWidth="2.5" />
        <circle cx="12" cy="12" r={R} fill="none" stroke="var(--black)" strokeWidth="2.5" strokeLinecap="butt"
          strokeDasharray={C} strokeDashoffset={C * (1 - left / RESEND_SECONDS)} transform="rotate(-90 12 12)" style={{ transition: 'stroke-dashoffset 1s linear' }} />
      </svg>
      {t('authResendIn', { n: left })}
    </span>
  );
}

/**
 * The sign-in page: Google, phone (SMS code) or email code (staff), then the profile a booking needs.
 * `staff` mode shows no phone option and doesn't ask for a customer profile.
 */
export function AuthPage({ next, staff = false, onSignedIn }: { next?: string | null; staff?: boolean; onSignedIn?: () => void }) {
  const { t, lang } = useLang();
  const auth = useAuth();
  const target = safeNext(next, '#/');
  const toBook = target.startsWith('#/book');

  const [step, setStep] = useState<Step>('choose');
  const [via, setVia] = useState<Via>('phone');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [info, setInfo] = useState<string | null>(null);
  const countdown = useCountdown();
  const ranDone = useRef(false);

  const [profile, setProfile] = useState<CustomerProfile>(() => draftProfile({ user: auth.user, profile: auth.profile, staffRole: auth.staffRole }, lang));
  const [tried, setTried] = useState(false);

  const taglines = useMemo(() => [t('authTagline1'), t('authTagline2'), t('authTagline3')], [t]);
  const [tagline, setTagline] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTagline((n) => (n + 1) % 3), 3800);
    return () => clearInterval(id);
  }, []);

  useEffect(() => { document.title = `${staff ? t('authStaffTitle') : t('authSignIn')} · Hook Menclub`; }, [staff, t]);

  const fail = useCallback((e: unknown) => {
    const code = e instanceof AuthError ? e.code : 'UNKNOWN';
    setError(t(ERR[code] ?? 'authErrGeneric'));
    if (code === 'BAD_CODE') setShake((n) => n + 1);
  }, [t]);

  const finish = useCallback(() => {
    if (ranDone.current) return;
    ranDone.current = true;
    setStep('done');
    setTimeout(() => {
      if (onSignedIn) onSignedIn();
      else window.location.hash = target;
    }, 1500);
  }, [onSignedIn, target]);

  // Already signed in (returned from Google, or opened #/login while signed in): skip ahead.
  useEffect(() => {
    if (auth.status !== 'ready' || !auth.user || ranDone.current) return;
    if (staff || isProfileComplete(auth.profile)) { if (step === 'choose' || step === 'code') finish(); return; }
    if (step === 'choose' || step === 'code') {
      setProfile(draftProfile({ user: auth.user, profile: auth.profile, staffRole: auth.staffRole }, lang));
      setTried(false);
      setStep('profile');
    }
  }, [auth.status, auth.user, auth.profile, auth.staffRole, staff, step, finish, lang]);

  const go = (s: Step) => { setError(null); setInfo(null); setStep(s); };

  const google = async () => {
    setBusy(true); setError(null);
    try { await auth.backend.signInWithGoogle(staff ? '#/admin' : loginHash(target)); }
    catch (e) { fail(e); }
    finally { setBusy(false); }
  };

  const sendCode = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    setTried(true); setError(null);
    if (via === 'phone' && !isValidThaiPhone(phone)) return setError(t('errPhone'));
    if (via === 'email' && !isValidEmail(email)) return setError(t('authErrEmail'));
    setBusy(true);
    try {
      if (via === 'phone') await auth.backend.sendPhoneCode(phone); else await auth.backend.sendEmailCode(email);
      setCode(''); countdown.restart(); go('code');
    } catch (err) { fail(err); }
    finally { setBusy(false); }
  };

  const verify = async (value: string) => {
    if (busy) return;
    setBusy(true); setError(null);
    try {
      if (via === 'phone') await auth.backend.verifyPhoneCode(phone, value); else await auth.backend.verifyEmailCode(email, value);
      // the session arrives through AuthProvider; the effect above moves us on
    } catch (err) { fail(err); setCode(''); }
    finally { setBusy(false); }
  };

  const resend = async () => {
    setBusy(true); setError(null);
    try {
      if (via === 'phone') await auth.backend.sendPhoneCode(phone); else await auth.backend.sendEmailCode(email);
      setCode(''); countdown.restart(); setInfo(t('authResent'));
    } catch (err) { fail(err); }
    finally { setBusy(false); }
  };

  const nameBad = tried && profile.name.trim().length === 0;
  const phoneBad = tried && !isValidThaiPhone(profile.phone);
  const emailBad = tried && !isValidEmail(profile.email);
  const phoneLocked = auth.user?.provider === 'phone' && !!auth.user.phone;
  const emailLocked = (auth.user?.provider === 'email' || auth.user?.provider === 'google') && !!auth.user.email;

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setTried(true); setError(null);
    if (!profile.name.trim() || !isValidThaiPhone(profile.phone) || !isValidEmail(profile.email)) return;
    setBusy(true);
    try {
      await auth.backend.saveProfile({ ...profile, phone: normalizePhone(profile.phone), lang });
      await auth.refresh();
      finish();
    } catch (err) { fail(err); }
    finally { setBusy(false); }
  };

  const stepNo = step === 'choose' ? 1 : step === 'profile' || step === 'done' ? 3 : 2;
  const total = staff ? 2 : 3;
  const sentTo = via === 'phone' ? phone : email;
  const firstName = (auth.profile?.name || profile.name).trim().split(/\s+/)[0];

  return (
    <div className={`auth ${staff ? 'auth--staff' : ''}`}>
      <aside className="auth__art" aria-hidden="true">
        <img className="auth__photo" src={interiorImg} alt="" />
        <div className="auth__veil" />
        <div className="auth__art-inner">
          <Wordmark size="md" />
          <p className="auth__tagline" key={tagline}>{taglines[tagline]}</p>
        </div>
        <span className="auth__scissors"><IconScissors /></span>
      </aside>

      <main className="auth__panel" id="main">
        <a className="auth__close" href="#/" aria-label={t('authClose')}>
          <span aria-hidden="true">×</span>
        </a>
        <div className="auth__card">
          <div className="auth__brand"><Wordmark size="sm" /></div>
          <p className="eyebrow eyebrow--plain auth__step">{t('authStep', { n: stepNo, total })}</p>
          <div className="auth__bar" aria-hidden="true"><i style={{ width: `${(stepNo / total) * 100}%` }} /></div>

          <Morph id={step}>
            {step === 'choose' && (
              <div className="auth__step-body">
                <h1 className="auth__title">{staff ? t('authStaffTitle') : t('authTitle')}</h1>
                <p className="muted">{staff ? t('authStaffLead') : t('authLead')}</p>
                <div className="auth__actions">
                  <button type="button" className="btn btn--solid btn--block btn--shine" onClick={google} disabled={busy}>
                    <GoogleG />{t('authGoogle')}
                  </button>
                  <p className="auth__or"><span>{t('authOr')}</span></p>
                  {!staff && (
                    <button type="button" className="btn btn--outline btn--block" onClick={() => { setVia('phone'); go('phone'); }} disabled={busy}>
                      {t('authPhone')}<IconArrow className="btn__icon" />
                    </button>
                  )}
                  {staff && (
                    <button type="button" className="btn btn--outline btn--block" onClick={() => { setVia('email'); go('email'); }} disabled={busy}>
                      {t('authEmail')}<IconArrow className="btn__icon" />
                    </button>
                  )}
                </div>
                {error && <p className="notice notice--error" role="alert">{error}</p>}
                <p className="muted small auth__fine">{auth.demo ? t('authDemoNote') : t('authTerms')}</p>
              </div>
            )}

            {(step === 'phone' || step === 'email') && (
              <form className="auth__step-body" onSubmit={sendCode} noValidate>
                <button type="button" className="link-btn auth__back" onClick={() => go('choose')}>← {t('authBack')}</button>
                <h1 className="auth__title">{step === 'phone' ? t('authPhoneTitle') : t('authEmailTitle')}</h1>
                <p className="muted">{step === 'phone' ? t('authPhoneLead') : t('authEmailLead')}</p>
                {step === 'phone' ? (
                  <div className="field">
                    <label htmlFor="a-phone">{t('authPhoneLabel')}</label>
                    <div className="phone-field">
                      <span className="phone-field__cc" aria-hidden="true">+66</span>
                      <input id="a-phone" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="099 059 2205" autoFocus value={phone}
                        onChange={(e) => { setPhone(e.target.value); setError(null); }} aria-invalid={!!error || undefined} aria-describedby={error ? 'a-err' : undefined} />
                    </div>
                  </div>
                ) : (
                  <div className="field">
                    <label htmlFor="a-email">{t('authEmailLabel')}</label>
                    <input id="a-email" type="email" inputMode="email" autoComplete="email" autoFocus value={email}
                      onChange={(e) => { setEmail(e.target.value); setError(null); }} aria-invalid={!!error || undefined} aria-describedby={error ? 'a-err' : undefined} />
                  </div>
                )}
                {error && <p className="field__err" id="a-err" role="alert">{error}</p>}
                <button type="submit" className="btn btn--solid btn--block btn--shine" disabled={busy}>
                  {busy ? t('authSending') : t('authSendCode')}<IconArrow className="btn__icon" />
                </button>
              </form>
            )}

            {step === 'code' && (
              <div className="auth__step-body">
                <button type="button" className="link-btn auth__back" onClick={() => go(via === 'phone' ? 'phone' : 'email')}>← {t('authBack')}</button>
                <h1 className="auth__title">{t('authCodeTitle')}</h1>
                <p className="muted">
                  {t('authCodeLead', { to: via === 'phone' ? sentTo.trim() : sentTo.trim() })}{' '}
                  <button type="button" className="link-btn" onClick={() => go(via === 'phone' ? 'phone' : 'email')}>{t('authChange')}</button>
                </p>
                <OtpInput value={code} onChange={(v) => { setCode(v); setError(null); }} onComplete={verify} invalid={!!error} disabled={busy} shakeKey={shake} />
                <div className="auth__under" aria-live="polite">
                  {error ? <p className="field__err" role="alert">{error}</p> : info ? <p className="muted small">{info}</p> : <span />}
                </div>
                <button type="button" className="btn btn--solid btn--block" onClick={() => verify(code)} disabled={busy || code.length < 6}>
                  {busy ? t('authVerifying') : t('authVerify')}
                </button>
                <div className="auth__resend"><ResendRing left={countdown.left} onResend={resend} busy={busy} /></div>
                {auth.demo && <p className="demo-hint">{t('authDemoCode', { code: DEMO_CODE })}</p>}
              </div>
            )}

            {step === 'profile' && (
              <form className="auth__step-body" onSubmit={saveProfile} noValidate>
                <h1 className="auth__title">{t('authProfileTitle')}</h1>
                <p className="muted">{t('authProfileLead')}</p>
                <div className="field">
                  <label htmlFor="p-name">{t('fName')}</label>
                  <input id="p-name" autoComplete="name" autoFocus maxLength={80} value={profile.name}
                    onChange={(e) => setProfile({ ...profile, name: e.target.value })} aria-invalid={nameBad || undefined} />
                  {nameBad && <p className="field__err" role="alert">{t('authErrName')}</p>}
                </div>
                <div className="field">
                  <label htmlFor="p-phone">{t('fPhone')}</label>
                  <input id="p-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="099 059 2205" value={profile.phone} readOnly={phoneLocked}
                    onChange={(e) => setProfile({ ...profile, phone: e.target.value })} aria-invalid={phoneBad || undefined} />
                  {phoneLocked && <p className="muted small">{t('authPhoneVerified')}</p>}
                  {phoneBad && <p className="field__err" role="alert">{t('errPhone')}</p>}
                </div>
                <div className="field">
                  <label htmlFor="p-email">{t('fEmail')}</label>
                  <input id="p-email" type="email" inputMode="email" autoComplete="email" value={profile.email} readOnly={emailLocked}
                    onChange={(e) => setProfile({ ...profile, email: e.target.value })} aria-invalid={emailBad || undefined} />
                  {emailBad && <p className="field__err" role="alert">{t('authErrEmail')}</p>}
                </div>
                {error && <p className="notice notice--error" role="alert">{error}</p>}
                <button type="submit" className="btn btn--solid btn--block btn--shine" disabled={busy}>
                  {busy ? t('authSaving') : t('authSaveContinue')}<IconArrow className="btn__icon" />
                </button>
              </form>
            )}

            {step === 'done' && (
              <div className="auth__step-body auth__done" role="status">
                <div className="done-mark" aria-hidden="true">
                  <svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24" /><path d="m15 27 8 8 15-17" /></svg>
                  <span className="done-mark__snip"><IconScissors /></span>
                </div>
                <h1 className="auth__title">{firstName ? t('authWelcomeName', { name: firstName }) : t('authWelcome')}</h1>
                <p className="muted">{toBook ? t('authDoneBook') : t('authDoneBack')}</p>
              </div>
            )}
          </Morph>
        </div>
      </main>
    </div>
  );
}
