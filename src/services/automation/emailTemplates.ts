/**
 * Booking emails (customer confirmation, barber alert, cancellations) and the .ics attachment.
 *
 * ZERO IMPORTS on purpose: the same file runs in the browser (demo log), in Node (tests) and in the
 * Supabase Edge Function (Deno). `npm run sync:functions` copies it to supabase/functions/_shared/,
 * and `npm test` fails if the two copies differ. Edit this one, then run the sync.
 *
 * Style matches the site: pure black & white, no images (so nothing is blocked by mail clients).
 */

export type EmailLang = 'th' | 'en';

export interface EmailShop {
  name: string;
  addressTh: string;
  addressEn: string;
  phoneDisplay: string;
  phoneTel: string;
  lineHandle: string;
  lineUrl: string;
  mapsUrl: string;
  lat: number;
  lng: number;
}

export interface EmailBooking {
  code: string;
  /** YYYY-MM-DD, Bangkok */
  date: string;
  startMin: number;
  endMin: number;
  serviceTh: string;
  serviceEn: string;
  stationId: number;
  /** Display name, or null for "Barber N" */
  barberName: string | null;
  barberId: number | null;
  price: number;
  pricePlus?: boolean;
  customerName: string;
  phone: string;
  email?: string;
  note: string;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

const p2 = (n: number) => String(n).padStart(2, '0');
export const emailTime = (min: number) => `${p2(Math.floor(min / 60))}:${p2(min % 60)}`;

export function emailDate(date: string, lang: EmailLang): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Intl.DateTimeFormat(lang === 'th' ? 'th-TH' : 'en-GB', {
    timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const price = (b: EmailBooking) => `฿${b.price.toLocaleString('en-US')}${b.pricePlus ? '++' : ''}`;
const service = (b: EmailBooking, lang: EmailLang) => (lang === 'th' ? b.serviceTh : b.serviceEn);
function chair(b: EmailBooking, lang: EmailLang): string {
  const who = b.barberName?.trim() || (b.barberId ? (lang === 'th' ? `ช่าง ${b.barberId}` : `Barber ${b.barberId}`) : '');
  const st = lang === 'th' ? `เก้าอี้ ${b.stationId}` : `Station ${b.stationId}`;
  return who ? `${st} · ${who}` : st;
}
const when = (b: EmailBooking, lang: EmailLang) => `${emailDate(b.date, lang)}, ${emailTime(b.startMin)}–${emailTime(b.endMin)}`;

const FONT = "'Inter','Noto Sans Thai','Helvetica Neue',Arial,sans-serif";

/** The black & white frame every email shares. */
function frame(opts: { lang: EmailLang; preheader: string; eyebrow: string; title: string; body: string; shop: EmailShop }): string {
  const { lang, shop } = opts;
  const address = lang === 'th' ? shop.addressTh : shop.addressEn;
  return `<!DOCTYPE html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><title>${esc(opts.title)}</title></head>
<body style="margin:0;padding:0;background:#f2f2f2;color:#000;font-family:${FONT};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(opts.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f2f2;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid #000;">
<tr><td style="background:#000;color:#fff;padding:28px 32px 24px;">
  <div style="font-family:${FONT};font-weight:900;font-size:40px;letter-spacing:-2px;line-height:1;">HOOK</div>
  <div style="font-family:${FONT};font-weight:600;font-size:10px;letter-spacing:6px;margin-top:4px;">MENCLUB</div>
</td></tr>
<tr><td style="height:6px;background:#fff;border-bottom:1px solid #000;font-size:0;line-height:0;">&nbsp;</td></tr>
<tr><td style="padding:32px 32px 8px;">
  <div style="font-size:11px;font-weight:700;letter-spacing:3px;text-transform:uppercase;color:#595959;">${esc(opts.eyebrow)}</div>
  <h1 style="margin:8px 0 0;font-size:30px;line-height:1.15;font-weight:800;letter-spacing:-0.5px;">${esc(opts.title)}</h1>
</td></tr>
${opts.body}
<tr><td style="padding:24px 32px 32px;border-top:1px solid #d9d9d9;font-size:13px;line-height:1.6;color:#595959;">
  <strong style="color:#000;">${esc(shop.name)}</strong><br>${esc(address)}<br>
  <a href="tel:${esc(shop.phoneTel)}" style="color:#000;">${esc(shop.phoneDisplay)}</a> · <a href="${esc(shop.lineUrl)}" style="color:#000;">LINE ${esc(shop.lineHandle)}</a>
</td></tr>
</table></td></tr></table></body></html>`;
}

function detailsTable(rows: Array<[string, string]>): string {
  return `<tr><td style="padding:16px 32px 8px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #000;">${rows
    .map(([k, v]) => `<tr><td style="padding:12px 0;border-bottom:1px solid #d9d9d9;font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#595959;width:38%;vertical-align:top;">${esc(k)}</td><td style="padding:12px 0;border-bottom:1px solid #d9d9d9;font-size:15px;font-weight:600;vertical-align:top;">${esc(v)}</td></tr>`)
    .join('')}</table></td></tr>`;
}

function codeBox(label: string, code: string): string {
  return `<tr><td style="padding:24px 32px 8px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:2px solid #000;"><tr><td align="center" style="padding:18px;">
  <div style="font-size:11px;font-weight:700;letter-spacing:3px;text-transform:uppercase;color:#595959;">${esc(label)}</div>
  <div style="font-family:'SFMono-Regular',Consolas,monospace;font-size:32px;font-weight:800;letter-spacing:4px;margin-top:6px;">${esc(code)}</div>
</td></tr></table></td></tr>`;
}

function button(href: string, label: string): string {
  return `<tr><td style="padding:16px 32px 8px;"><a href="${esc(href)}" style="display:inline-block;background:#000;color:#fff;text-decoration:none;font-weight:700;font-size:13px;letter-spacing:2px;text-transform:uppercase;padding:14px 26px;border:1px solid #000;">${esc(label)}</a></td></tr>`;
}

const para = (html: string) => `<tr><td style="padding:16px 32px 0;font-size:15px;line-height:1.6;">${html}</td></tr>`;

export function customerConfirmationEmail(b: EmailBooking, shop: EmailShop, lang: EmailLang): RenderedEmail {
  const th = lang === 'th';
  const L = th
    ? { eyebrow: 'ยืนยันการจอง', title: 'จองคิวเรียบร้อยแล้ว', hi: `สวัสดี คุณ${b.customerName}`, lead: 'เก้าอี้ของคุณรออยู่ แสดงรหัสนี้ที่ร้าน หรือแจ้งรหัสเมื่อโทรหาร้าน', code: 'รหัสการจอง', service: 'บริการ', when: 'วันเวลา', chair: 'เก้าอี้', price: 'ราคา', note: 'หมายเหตุ', dir: 'เส้นทางไปร้าน', cal: 'ไฟล์ปฏิทินแนบมากับอีเมลนี้ เปิดเพื่อเพิ่มนัดลงปฏิทิน', change: 'หากต้องการเลื่อนหรือยกเลิก ทำได้ที่ “บัญชีของฉัน” บนเว็บไซต์ หรือโทรหาร้าน' }
    : { eyebrow: 'Booking confirmed', title: 'Your chair is booked', hi: `Hi ${b.customerName},`, lead: 'Your chair is waiting. Show this code at the shop, or quote it if you call us.', code: 'Booking code', service: 'Service', when: 'When', chair: 'Chair', price: 'Price', note: 'Note', dir: 'Get directions', cal: 'A calendar file is attached: open it to add the appointment to your calendar.', change: 'Need to change or cancel? Use "My account" on the website, or call the shop.' };
  const rows: Array<[string, string]> = [[L.service, service(b, lang)], [L.when, when(b, lang)], [L.chair, chair(b, lang)], [L.price, price(b)]];
  if (b.note) rows.push([L.note, b.note]);
  const subject = th ? `ยืนยันการจอง ${b.code} · ${shop.name}` : `Booking confirmed ${b.code} · ${shop.name}`;
  const html = frame({
    lang, shop, preheader: `${service(b, lang)} · ${when(b, lang)}`, eyebrow: L.eyebrow, title: L.title,
    body: para(`${esc(L.hi)}<br>${esc(L.lead)}`) + codeBox(L.code, b.code) + detailsTable(rows) + button(shop.mapsUrl, L.dir)
      + para(`<span style="font-size:13px;color:#595959;">${esc(L.cal)}<br>${esc(L.change)}</span>`),
  });
  const text = [L.title, '', L.hi, L.lead, '', `${L.code}: ${b.code}`, ...rows.map(([k, v]) => `${k}: ${v}`), '', `${L.dir}: ${shop.mapsUrl}`,
    th ? shop.addressTh : shop.addressEn, `${shop.phoneDisplay} · LINE ${shop.lineHandle}`, '', L.change].join('\n');
  return { subject, html, text };
}

export function barberNewBookingEmail(b: EmailBooking, shop: EmailShop, lang: EmailLang = 'th'): RenderedEmail {
  const th = lang === 'th';
  const L = th
    ? { eyebrow: 'การจองใหม่', title: `${b.customerName} · ${emailTime(b.startMin)}`, service: 'บริการ', when: 'วันเวลา', chair: 'เก้าอี้', customer: 'ลูกค้า', phone: 'โทร', email: 'อีเมล', note: 'หมายเหตุ', code: 'รหัส' }
    : { eyebrow: 'New booking', title: `${b.customerName} · ${emailTime(b.startMin)}`, service: 'Service', when: 'When', chair: 'Chair', customer: 'Customer', phone: 'Phone', email: 'Email', note: 'Note', code: 'Code' };
  const rows: Array<[string, string]> = [[L.when, when(b, lang)], [L.service, service(b, lang)], [L.chair, chair(b, lang)], [L.customer, b.customerName], [L.phone, b.phone]];
  if (b.email) rows.push([L.email, b.email]);
  if (b.note) rows.push([L.note, b.note]);
  rows.push([L.code, b.code]);
  const subject = th ? `จองใหม่: ${b.customerName} ${emailDate(b.date, lang)} ${emailTime(b.startMin)}` : `New booking: ${b.customerName}, ${emailDate(b.date, lang)} ${emailTime(b.startMin)}`;
  const html = frame({ lang, shop, preheader: `${service(b, lang)} · ${when(b, lang)}`, eyebrow: L.eyebrow, title: L.title, body: detailsTable(rows) + button(`tel:${b.phone}`, `${L.phone} ${b.phone}`) });
  const text = [L.eyebrow, '', ...rows.map(([k, v]) => `${k}: ${v}`)].join('\n');
  return { subject, html, text };
}

export function cancellationEmail(b: EmailBooking, shop: EmailShop, lang: EmailLang, to: 'customer' | 'barber'): RenderedEmail {
  const th = lang === 'th';
  const title = to === 'customer'
    ? (th ? 'ยกเลิกนัดแล้ว' : 'Your booking is cancelled')
    : (th ? `ยกเลิก: ${b.customerName} · ${emailTime(b.startMin)}` : `Cancelled: ${b.customerName} · ${emailTime(b.startMin)}`);
  const lead = to === 'customer'
    ? (th ? 'เราได้ยกเลิกนัดนี้แล้ว หวังว่าจะได้พบคุณเร็ว ๆ นี้' : "We've cancelled this appointment. We hope to see you soon.")
    : (th ? 'ช่วงเวลานี้ว่างแล้ว' : 'This time slot is free again.');
  const rows: Array<[string, string]> = [
    [th ? 'บริการ' : 'Service', service(b, lang)], [th ? 'วันเวลา' : 'When', when(b, lang)], [th ? 'เก้าอี้' : 'Chair', chair(b, lang)], [th ? 'รหัส' : 'Code', b.code],
  ];
  const subject = th ? `ยกเลิกการจอง ${b.code} · ${shop.name}` : `Booking cancelled ${b.code} · ${shop.name}`;
  const html = frame({ lang, shop, preheader: lead, eyebrow: th ? 'ยกเลิกการจอง' : 'Cancelled', title, body: para(esc(lead)) + detailsTable(rows) });
  return { subject, html, text: [title, '', lead, '', ...rows.map(([k, v]) => `${k}: ${v}`)].join('\n') };
}

/** RFC 5545 event in Asia/Bangkok (UTC+7, no DST). `now` is injectable for tests. */
export function icsEvent(b: EmailBooking, shop: EmailShop, lang: EmailLang, now: Date = new Date()): string {
  const stamp = (min: number) => `${b.date.replace(/-/g, '')}T${p2(Math.floor(min / 60))}${p2(min % 60)}00`;
  const e = (s: string) => s.replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\n/g, '\\n');
  const dtstamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Hook Menclub//Booking//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VTIMEZONE', 'TZID:Asia/Bangkok', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0700', 'TZOFFSETTO:+0700', 'TZNAME:ICT', 'END:STANDARD', 'END:VTIMEZONE',
    'BEGIN:VEVENT',
    `UID:${b.code}@hook-menclub`,
    `DTSTAMP:${dtstamp}`,
    `DTSTART;TZID=Asia/Bangkok:${stamp(b.startMin)}`,
    `DTEND;TZID=Asia/Bangkok:${stamp(b.endMin)}`,
    `SUMMARY:${e(`${shop.name} – ${service(b, lang)}`)}`,
    `DESCRIPTION:${e(`${b.code}\n${service(b, lang)}\n${chair(b, lang)}\nTel ${shop.phoneDisplay}`)}`,
    `LOCATION:${e(lang === 'th' ? shop.addressTh : shop.addressEn)}`,
    `GEO:${shop.lat};${shop.lng}`,
    'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', `DESCRIPTION:${e(shop.name)}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
}
