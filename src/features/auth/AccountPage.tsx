import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { loginHash, parseHash } from '@/app/router';
import { logCancellationEmails } from '@/services/automation/notifications';
import { AuthError, isValidEmail, useAuth } from '@/services/auth';
import { BookingError, repo } from '@/services/data';
import { useConfig } from '@/services/data/hooks';
import { fmtPrice } from '@/shared/lib/format';
import { isValidThaiPhone, normalizePhone } from '@/shared/lib/phone';
import { bangkokNow, fmtDateLong, fmtTime } from '@/shared/lib/time';
import { isPastSlot } from '@/shared/lib/availability';
import { useLang } from '@/shared/i18n/LangContext';
import type { Booking, CustomerProfile } from '@/shared/types';
import { bookingService } from '@/shared/lib/selection';

/** #/account: my bookings (cancel an upcoming one) and my details. Requires sign-in. */
export function AccountPage() {
  const { t, lang, serviceName, barberName } = useLang();
  const auth = useAuth();
  const cfg = useConfig();
  const [list, setList] = useState<Booking[] | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [profile, setProfile] = useState<CustomerProfile | null>(auth.profile);
  const [saved, setSaved] = useState(false);
  const [tried, setTried] = useState(false);

  useEffect(() => { document.title = `${t('navAccount')} · Hook Menclub`; }, [t]);
  useEffect(() => {
    // Signing out can change the hash before React unmounts this page.
    // Only redirect if the visitor is still requesting protected content.
    if (!auth.user && auth.status === 'ready' && parseHash(window.location.hash).page === 'account') {
      window.location.hash = loginHash('#/account');
    }
  }, [auth.user, auth.status]);
  useEffect(() => { if (auth.profile) setProfile((p) => p ?? auth.profile); }, [auth.profile]);

  const userId = auth.user?.id;
  const load = useCallback(async () => {
    if (userId) setList(await repo.listMyBookings(userId));
  }, [userId]);
  useEffect(() => { void load(); return repo.subscribe(() => void load()); }, [load]);

  if (!auth.user || !profile) return <section className="section"><div className="container" /></section>;

  const now = bangkokNow();
  const upcoming = (list ?? []).filter((b) => b.status === 'confirmed' && !isPastSlot(b.date, b.startMin, now)).reverse();
  const past = (list ?? []).filter((b) => !upcoming.includes(b));

  const cancel = async (b: Booking) => {
    setMsg(null);
    try {
      const done = await repo.cancelMyBooking(auth.user!.id, b.id);
      // demo only: with Supabase the database webhook sends the cancellation emails
      if (auth.demo) {
        const service = cfg ? bookingService(done, cfg.services) : undefined;
        void logCancellationEmails({ booking: { ...done, email: done.email ?? auth.profile?.email }, service, barber: cfg?.barbers.find((x) => x.id === done.barberId) }, lang);
      }
      setConfirming(null);
      await load();
    } catch (e) {
      setMsg(e instanceof BookingError && e.code === 'TOO_LATE' ? t('accTooLate') : t('errGeneric'));
      setConfirming(null);
    }
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setTried(true); setSaved(false); setMsg(null);
    if (!profile.name.trim() || !isValidThaiPhone(profile.phone) || !isValidEmail(profile.email)) return;
    try {
      await auth.backend.saveProfile({ ...profile, phone: normalizePhone(profile.phone), lang });
      await auth.refresh();
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setMsg(err instanceof AuthError && err.code === 'PHONE_TAKEN' ? t('authErrPhoneTaken') : t('authErrGeneric'));
    }
  };

  const row = (b: Booking, canCancel: boolean) => {
    const service = cfg ? bookingService(b, cfg.services) : undefined;
    const barber = cfg?.barbers.find((x) => x.id === b.barberId);
    return (
      <li className={`acc-card ${b.status === 'cancelled' ? 'is-off' : ''}`} key={b.id}>
        <div className="acc-card__main">
          <strong>{fmtDateLong(b.date, lang)}</strong>
          <span>{fmtTime(b.startMin)}–{fmtTime(b.endMin)} · {service ? serviceName(service) : b.serviceId}</span>
          <span className="muted small">{t('station', { n: b.stationId })}{barber ? ` · ${barberName(barber)}` : ''} · ฿{fmtPrice(b.price, b.pricePlus)} · {b.code}</span>
        </div>
        {b.status !== 'confirmed' && <span className="acc-card__tag">{b.status === 'cancelled' ? t('stCancelled') : b.status === 'done' ? t('stDone') : b.status === 'no-show' ? t('stNoShow') : t('stArrived')}</span>}
        {canCancel && (confirming === b.id ? (
          <span className="acc-card__confirm">
            <button type="button" className="btn btn--solid btn--sm" onClick={() => cancel(b)}>{t('accCancelConfirm')}</button>
            <button type="button" className="btn btn--outline btn--sm" onClick={() => setConfirming(null)}>{t('accKeep')}</button>
          </span>
        ) : (
          <button type="button" className="btn btn--outline btn--sm" onClick={() => setConfirming(b.id)}>{t('accCancel')}</button>
        ))}
      </li>
    );
  };

  return (
    <section className="section account" aria-labelledby="acc-title">
      <div className="container">
        <p className="eyebrow">{t('navAccount')}</p>
        <h1 className="h2" id="acc-title">{t('accHello', { name: profile.name.trim().split(/\s+/)[0] })}</h1>
        <p className="muted">{t('accLead')}</p>
        {msg && <p className="notice notice--error" role="alert">{msg}</p>}

        <h2 className="acc-h">{t('accUpcoming')}</h2>
        {list === null ? null : upcoming.length === 0
          ? <p className="muted">{t('accNone')} <a href="#/book">{t('navBook')} →</a></p>
          : <ul className="acc-list">{upcoming.map((b) => row(b, true))}</ul>}

        {past.length > 0 && (<><h2 className="acc-h">{t('accPast')}</h2><ul className="acc-list">{past.map((b) => row(b, false))}</ul></>)}

        <h2 className="acc-h">{t('accProfile')}</h2>
        <form className="acc-form" onSubmit={save} noValidate>
          <div className="field">
            <label htmlFor="ac-name">{t('fName')}</label>
            <input id="ac-name" autoComplete="name" maxLength={80} value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} aria-invalid={(tried && !profile.name.trim()) || undefined} />
          </div>
          <div className="field">
            <label htmlFor="ac-phone">{t('fPhone')}</label>
            <input id="ac-phone" type="tel" inputMode="tel" autoComplete="tel" value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} aria-invalid={(tried && !isValidThaiPhone(profile.phone)) || undefined} />
          </div>
          <div className="field">
            <label htmlFor="ac-email">{t('fEmail')}</label>
            <input id="ac-email" type="email" inputMode="email" autoComplete="email" value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} aria-invalid={(tried && !isValidEmail(profile.email)) || undefined} />
          </div>
          <div className="row-actions">
            <button type="submit" className="btn btn--solid">{t('save')}</button>
            {saved && <span className="saved" role="status">✓ {t('saved')}</span>}
            <button type="button" className="btn btn--outline" onClick={() => { void auth.backend.signOut().then(() => { window.location.hash = '#/'; }); }}>{t('authSignOut')}</button>
          </div>
        </form>
      </div>
    </section>
  );
}
