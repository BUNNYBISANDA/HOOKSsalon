import { SHOP } from '@/shared/config/shop';
import { fmtPrice } from '@/shared/lib/format';
import { fmtDateShort, fmtTime } from '@/shared/lib/time';
import type { Booking, Barber, Lang, Service } from '@/shared/types';

export interface MessageContext {
  booking: Booking;
  service: Service | undefined;
  barber: Barber | undefined;
}

const svcName = (c: MessageContext, lang: Lang) =>
  c.service ? (lang === 'th' ? c.service.nameTh : c.service.nameEn) : c.booking.serviceId;

function chair(c: MessageContext, lang: Lang): string {
  const station = lang === 'th' ? `เก้าอี้ ${c.booking.stationId}` : `Station ${c.booking.stationId}`;
  const who = c.barber ? c.barber.name.trim() || (lang === 'th' ? `ช่าง ${c.barber.id}` : `Barber ${c.barber.id}`) : '';
  return who ? `${station} (${who})` : station;
}

function when(c: MessageContext, lang: Lang): string {
  return `${fmtDateShort(c.booking.date, lang)} ${fmtTime(c.booking.startMin)}–${fmtTime(c.booking.endMin)}`;
}

export function confirmationMessage(c: MessageContext, lang: Lang): string {
  const b = c.booking;
  const price = `฿${fmtPrice(b.price, b.pricePlus)}`;
  if (lang === 'th') {
    return [
      `${SHOP.name} – ยืนยันการจอง`,
      `รหัส: ${b.code}`,
      `บริการ: ${svcName(c, lang)}`,
      `เวลา: ${when(c, lang)}`,
      `${chair(c, lang)}`,
      `ราคา: ${price}`,
      `ที่อยู่: ${SHOP.addressTh}`,
      `โทร ${SHOP.phoneDisplay} · LINE ${SHOP.lineHandle}`,
      'หากไม่สะดวกมา โปรดแจ้งร้านล่วงหน้า',
    ].join('\n');
  }
  return [
    `${SHOP.name} – booking confirmed`,
    `Code: ${b.code}`,
    `Service: ${svcName(c, lang)}`,
    `When: ${when(c, lang)}`,
    `${chair(c, lang)}`,
    `Price: ${price}`,
    `Address: ${SHOP.addressEn}`,
    `Tel ${SHOP.phoneDisplay} · LINE ${SHOP.lineHandle}`,
    "If you can't make it, please let the shop know in advance.",
  ].join('\n');
}

export function reminderMessage(c: MessageContext, kind: '24h' | '2h', lang: Lang): string {
  const b = c.booking;
  if (lang === 'th') {
    const lead = kind === '24h' ? 'พรุ่งนี้คุณมีนัดที่' : 'อีก 2 ชั่วโมงคุณมีนัดที่';
    return `${lead} ${SHOP.name}\n${svcName(c, lang)} · ${when(c, lang)} · ${chair(c, lang)}\nรหัส ${b.code} · โทร ${SHOP.phoneDisplay}`;
  }
  const lead = kind === '24h' ? 'Reminder: your appointment at' : 'Your appointment in 2 hours at';
  return `${lead} ${SHOP.name}\n${svcName(c, lang)} · ${when(c, lang)} · ${chair(c, lang)}\nCode ${b.code} · Tel ${SHOP.phoneDisplay}`;
}

/** Owner alerts are always Thai. */
export function ownerAlertMessage(c: MessageContext): string {
  const b = c.booking;
  return [
    'มีการจองใหม่',
    `${b.customerName} · ${b.phone}`,
    `${svcName(c, 'th')} · ${when(c, 'th')}`,
    `${chair(c, 'th')} · รหัส ${b.code}`,
    b.note ? `หมายเหตุ: ${b.note}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}
