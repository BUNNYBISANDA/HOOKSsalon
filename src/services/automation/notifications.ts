/**
 * Notification interface + provider stubs.
 * DEMO: every provider only logs (console + localStorage outbox shown in Admin → Settings).
 * To go live, implement `send` in LineMessagingProvider / SmsProvider and call them from a SERVER
 * (Supabase Edge Function), never from the browser: the channel access token and SMS key are secrets.
 */
import { MAPS_DIRECTIONS_URL, SHOP } from '@/shared/config/shop';
import type { Lang } from '@/shared/types';
import { confirmationMessage, ownerAlertMessage, reminderMessage } from './messages';
import type { MessageContext } from './messages';
import { barberNewBookingEmail, cancellationEmail, customerConfirmationEmail } from './emailTemplates';
import type { EmailBooking, EmailShop } from './emailTemplates';

export type Channel = 'line' | 'sms' | 'email';

export interface OutboundMessage {
  channel: Channel;
  /** LINE userId / group id, or a phone number for SMS */
  to: string;
  text: string;
  kind: 'confirmation' | 'reminder-24h' | 'reminder-2h' | 'owner-alert' | 'email-customer' | 'email-barber' | 'email-cancelled';
  bookingCode: string;
}

export interface NotificationProvider {
  readonly channel: Channel;
  send(msg: OutboundMessage): Promise<void>;
}

export interface LogEntry extends OutboundMessage {
  at: string;
}

const KEY = 'hook.v1.outbox';

export function readOutbox(): LogEntry[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as LogEntry[];
  } catch {
    return [];
  }
}

function logMessage(msg: OutboundMessage) {
  const entry: LogEntry = { ...msg, at: new Date().toISOString() };
  console.info(`[notify:${msg.channel}] → ${msg.to}\n${msg.text}`);
  try {
    localStorage.setItem(KEY, JSON.stringify([entry, ...readOutbox()].slice(0, 30)));
  } catch {
    /* ignore */
  }
}

/** TODO(LINE): POST https://api.line.me/v2/bot/message/push
 *  headers: Authorization: Bearer <CHANNEL_ACCESS_TOKEN>; body: { to, messages: [{ type: 'text', text }] }
 *  Customers must add the shop's LINE OA as a friend before you can push to their userId. */
export class LineMessagingProvider implements NotificationProvider {
  readonly channel = 'line' as const;
  async send(msg: OutboundMessage) {
    logMessage(msg);
  }
}

/** TODO(SMS): call your Thai SMS gateway's HTTP API (e.g. Thaibulksms, SMSMKT, Twilio). */
export class SmsProvider implements NotificationProvider {
  readonly channel = 'sms' as const;
  async send(msg: OutboundMessage) {
    logMessage(msg);
  }
}

/** Demo only. Real booking emails are sent by the `booking-email` Edge Function (Resend), triggered by the database. */
export class EmailLogProvider implements NotificationProvider {
  readonly channel = 'email' as const;
  async send(msg: OutboundMessage) {
    logMessage(msg);
  }
}

const providers: Record<Channel, NotificationProvider> = {
  line: new LineMessagingProvider(),
  sms: new SmsProvider(),
  email: new EmailLogProvider(),
};

export const EMAIL_SHOP: EmailShop = {
  name: SHOP.name, addressTh: SHOP.addressTh, addressEn: SHOP.addressEn, phoneDisplay: SHOP.phoneDisplay, phoneTel: SHOP.phoneTel,
  lineHandle: SHOP.lineHandle, lineUrl: SHOP.lineUrl, mapsUrl: MAPS_DIRECTIONS_URL, lat: SHOP.lat, lng: SHOP.lng,
};

export function toEmailBooking(c: MessageContext): EmailBooking {
  const b = c.booking;
  return {
    code: b.code, date: b.date, startMin: b.startMin, endMin: b.endMin,
    serviceTh: c.service?.nameTh ?? b.serviceId, serviceEn: c.service?.nameEn ?? b.serviceId,
    stationId: b.stationId, barberName: c.barber?.name ?? null, barberId: b.barberId, price: b.price, pricePlus: b.pricePlus,
    customerName: b.customerName, phone: b.phone, email: b.email, note: b.note,
  };
}

/**
 * DEMO: log the emails the server would send (customer confirmation + the booking's barber).
 * With Supabase connected this is not called: the database webhook → `booking-email` function sends them.
 */
export async function logBookingEmails(c: MessageContext, lang: Lang) {
  const eb = toEmailBooking(c);
  if (c.booking.email) {
    const m = customerConfirmationEmail(eb, EMAIL_SHOP, lang);
    await providers.email.send({ channel: 'email', to: c.booking.email, text: `${m.subject}\n\n${m.text}`, kind: 'email-customer', bookingCode: c.booking.code });
  }
  const m = barberNewBookingEmail(eb, EMAIL_SHOP, 'th');
  const to = c.barber?.email?.trim() || `(${c.barber ? `barber ${c.barber.id}` : 'barber'}: no email set in Settings)`;
  await providers.email.send({ channel: 'email', to, text: `${m.subject}\n\n${m.text}`, kind: 'email-barber', bookingCode: c.booking.code });
}

/** DEMO: log the cancellation emails (customer + barber). */
export async function logCancellationEmails(c: MessageContext, lang: Lang) {
  const eb = toEmailBooking(c);
  if (c.booking.email) {
    const m = cancellationEmail(eb, EMAIL_SHOP, lang, 'customer');
    await providers.email.send({ channel: 'email', to: c.booking.email, text: `${m.subject}\n\n${m.text}`, kind: 'email-cancelled', bookingCode: c.booking.code });
  }
  if (c.barber?.email) {
    const m = cancellationEmail(eb, EMAIL_SHOP, 'th', 'barber');
    await providers.email.send({ channel: 'email', to: c.barber.email, text: `${m.subject}\n\n${m.text}`, kind: 'email-cancelled', bookingCode: c.booking.code });
  }
}

/** Where the owner's new-booking alert goes. TODO: set the owner's LINE userId / group id. */
const OWNER_LINE_ID = 'OWNER_LINE_USER_ID_TODO';

export async function notifyBookingConfirmed(c: MessageContext, lang: Lang) {
  if (!c.booking.phone) return;
  await providers.sms.send({
    channel: 'sms',
    to: c.booking.phone,
    text: confirmationMessage(c, lang),
    kind: 'confirmation',
    bookingCode: c.booking.code,
  });
}

export async function notifyOwnerNewBooking(c: MessageContext) {
  await providers.line.send({
    channel: 'line',
    to: OWNER_LINE_ID,
    text: ownerAlertMessage(c),
    kind: 'owner-alert',
    bookingCode: c.booking.code,
  });
}

export async function sendReminder(c: MessageContext, kind: '24h' | '2h', lang: Lang = 'th') {
  if (!c.booking.phone) return;
  await providers.sms.send({
    channel: 'sms',
    to: c.booking.phone,
    text: reminderMessage(c, kind, lang),
    kind: kind === '24h' ? 'reminder-24h' : 'reminder-2h',
    bookingCode: c.booking.code,
  });
}

export const SHOP_LINE_ADD_FRIEND_URL = SHOP.lineUrl;
