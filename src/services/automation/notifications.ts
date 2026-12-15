/**
 * Notification interface + provider stubs.
 * DEMO: every provider only logs (console + localStorage outbox shown in Admin → Settings).
 * To go live, implement `send` in LineMessagingProvider / SmsProvider and call them from a SERVER
 * (Supabase Edge Function), never from the browser: the channel access token and SMS key are secrets.
 */
import { SHOP } from '@/shared/config/shop';
import type { Lang } from '@/shared/types';
import { confirmationMessage, ownerAlertMessage, reminderMessage } from './messages';
import type { MessageContext } from './messages';

export type Channel = 'line' | 'sms';

export interface OutboundMessage {
  channel: Channel;
  /** LINE userId / group id, or a phone number for SMS */
  to: string;
  text: string;
  kind: 'confirmation' | 'reminder-24h' | 'reminder-2h' | 'owner-alert';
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

const providers: Record<Channel, NotificationProvider> = {
  line: new LineMessagingProvider(),
  sms: new SmsProvider(),
};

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
