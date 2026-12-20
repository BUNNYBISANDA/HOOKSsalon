// Supabase Edge Function (Deno): booking emails. Called by a Database Webhook on public.bookings (see schema.sql).
//   INSERT (confirmed, web)        → confirmation (+ .ics) to the customer, "new booking" to that chair's barber
//   UPDATE status → 'cancelled'    → cancellation notice to both
// Secrets:  supabase secrets set RESEND_API_KEY=... RESEND_FROM="Hook Menclub <booking@yourdomain.com>" \
//                                WEBHOOK_SECRET=<random string> SHOP_NOTIFY_EMAIL=owner@yourdomain.com   (last one optional: BCC on barber mails)
import { createClient } from 'npm:@supabase/supabase-js@2';
import { barberNewBookingEmail, cancellationEmail, customerConfirmationEmail, icsEvent } from '../_shared/emailTemplates.ts';
import type { EmailBooking, EmailLang, RenderedEmail } from '../_shared/emailTemplates.ts';
import { SHOP } from '../_shared/shop.ts';

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const RESEND_KEY = Deno.env.get('RESEND_API_KEY');
const FROM = Deno.env.get('RESEND_FROM') ?? '';
const SECRET = Deno.env.get('WEBHOOK_SECRET');
const NOTIFY = Deno.env.get('SHOP_NOTIFY_EMAIL');

interface Row {
  id: string; code: string; service_id: string; station_id: number; barber_id: number | null; user_id: string | null;
  customer_name: string; phone: string; email: string; note: string; booking_date: string; start_min: number; end_min: number;
  price: number; price_plus: boolean; status: string; source: string;
}

const enc = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));

async function send(opts: { to: string; mail: RenderedEmail; key: string; bcc?: string; ics?: string; code: string }) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': opts.key },
    body: JSON.stringify({
      from: FROM, to: [opts.to], subject: opts.mail.subject, html: opts.mail.html, text: opts.mail.text,
      ...(opts.bcc ? { bcc: [opts.bcc] } : {}),
      ...(opts.ics ? { attachments: [{ filename: `hook-menclub-${opts.code}.ics`, content: enc(opts.ics) }] } : {}),
    }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
}

Deno.serve(async (req) => {
  if (!SECRET || req.headers.get('x-webhook-secret') !== SECRET) return new Response('forbidden', { status: 403 });
  if (!RESEND_KEY || !FROM) return new Response('RESEND_API_KEY / RESEND_FROM not set', { status: 500 });

  const body = await req.json() as { type: 'INSERT' | 'UPDATE'; record: Row; old_record?: Row | null };
  const b = body.record;
  const cancelled = body.type === 'UPDATE' && b.status === 'cancelled' && body.old_record?.status !== 'cancelled';
  const created = body.type === 'INSERT' && b.status !== 'cancelled';
  if (!cancelled && !created) return new Response('ignored');

  const [svc, barber, contact, cust] = await Promise.all([
    supabase.from('services').select('name_th,name_en').eq('id', b.service_id).single(),
    b.barber_id ? supabase.from('barbers').select('name').eq('id', b.barber_id).maybeSingle() : Promise.resolve({ data: null }),
    b.barber_id ? supabase.from('barber_contacts').select('email').eq('barber_id', b.barber_id).maybeSingle() : Promise.resolve({ data: null }),
    b.user_id ? supabase.from('customers').select('lang').eq('user_id', b.user_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const lang: EmailLang = cust.data?.lang === 'en' ? 'en' : 'th';
  const eb: EmailBooking = {
    code: b.code, date: b.booking_date, startMin: b.start_min, endMin: b.end_min,
    serviceTh: svc.data?.name_th ?? b.service_id, serviceEn: svc.data?.name_en ?? b.service_id,
    stationId: b.station_id, barberName: barber.data?.name ?? null, barberId: b.barber_id, price: b.price, pricePlus: b.price_plus,
    customerName: b.customer_name, phone: b.phone, email: b.email || undefined, note: b.note,
  };

  const jobs: Array<Promise<void>> = [];
  const barberEmail = contact.data?.email as string | undefined;
  if (created) {
    if (b.email) jobs.push(send({ to: b.email, mail: customerConfirmationEmail(eb, SHOP, lang), ics: icsEvent(eb, SHOP, lang), key: `${b.id}-customer`, code: b.code }));
    // staff-made bookings (walk-in / phone / LINE) don't need an alert for the barber who just made them
    if (barberEmail && b.source === 'web') jobs.push(send({ to: barberEmail, mail: barberNewBookingEmail(eb, SHOP, 'th'), bcc: NOTIFY, key: `${b.id}-barber`, code: b.code }));
    else if (NOTIFY && b.source === 'web') jobs.push(send({ to: NOTIFY, mail: barberNewBookingEmail(eb, SHOP, 'th'), key: `${b.id}-owner`, code: b.code }));
  } else {
    if (b.email) jobs.push(send({ to: b.email, mail: cancellationEmail(eb, SHOP, lang, 'customer'), key: `${b.id}-cancel-customer`, code: b.code }));
    if (barberEmail) jobs.push(send({ to: barberEmail, mail: cancellationEmail(eb, SHOP, 'th', 'barber'), key: `${b.id}-cancel-barber`, code: b.code }));
  }

  const results = await Promise.allSettled(jobs);
  const failed = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
  failed.forEach((f) => console.error('[booking-email]', f.reason));
  // 500 on failure so the webhook / pg_net retries (Idempotency-Key prevents duplicate sends)
  return new Response(JSON.stringify({ sent: results.length - failed.length, failed: failed.length }), { status: failed.length ? 500 : 200 });
});
