import { useLang } from '@/shared/i18n/LangContext';

/**
 * Strings that only the staff workspace uses. Kept out of the public dictionary so the public
 * bundle does not carry them; admin code is loaded lazily (see app/App.tsx).
 */
const en = {
  navOverview: 'Overview',
  navSchedule: 'Schedule',
  navSettings: 'Settings',
  navMain: 'Main navigation',
  workspace: 'Staff workspace',
  collapse: 'Collapse sidebar',
  expand: 'Expand sidebar',
  themeLight: 'Light theme',
  themeDark: 'Dark theme',
  themeToLight: 'Switch to light theme',
  themeToDark: 'Switch to dark theme',
  language: 'Language',
  backToSite: 'Back to website',
  lock: 'Lock',
  signOut: 'Sign out',
  openMenu: 'Open menu',
  closeMenu: 'Close menu',
  greetMorning: 'Good morning',
  greetAfternoon: 'Good afternoon',
  greetEvening: 'Good evening',
  greetSub: "Here's what's happening at HOOK today.",
  greetSubOther: "Here's the picture for the selected day.",
  kpiBookings: "Today's bookings",
  kpiBookingsSub: '{n} still to come',
  kpiBookingsCancelled: '{n} cancelled',
  kpiRevenue: 'Estimated revenue',
  kpiRevenueSub: 'Booked value · payments are not recorded',
  kpiCompleted: 'Completed services',
  kpiCompletedSub: 'of {n} bookings',
  kpiNext: 'Next appointment',
  kpiNextNone: 'None',
  kpiNextNoneSub: 'Nothing left on the schedule',
  kpiOpenSchedule: 'Open in schedule',
  perHourLabel: 'Bookings per hour',
  atChair: 'Chair {n}',
  viewSchedule: 'View schedule',
  recent: 'Up next',
  recentEmpty: 'No upcoming appointments today.',
  settingsTitle: 'Settings',
  scheduleTitle: 'Schedule',
  overviewTitle: 'Overview',
  demoBadge: 'Demo data',
  demoBadgeHelp: 'Demo mode: data is stored in this browser only.',
  compactSummary: '{n} bookings · ฿{amount}',
} as const;

const th: Record<keyof typeof en, string> = {
  navOverview: 'ภาพรวม',
  navSchedule: 'ตารางคิว',
  navSettings: 'ตั้งค่า',
  navMain: 'เมนูหลัก',
  workspace: 'พื้นที่ทำงานพนักงาน',
  collapse: 'ย่อแถบข้าง',
  expand: 'ขยายแถบข้าง',
  themeLight: 'ธีมสว่าง',
  themeDark: 'ธีมมืด',
  themeToLight: 'เปลี่ยนเป็นธีมสว่าง',
  themeToDark: 'เปลี่ยนเป็นธีมมืด',
  language: 'ภาษา',
  backToSite: 'กลับหน้าเว็บ',
  lock: 'ล็อก',
  signOut: 'ออกจากระบบ',
  openMenu: 'เปิดเมนู',
  closeMenu: 'ปิดเมนู',
  greetMorning: 'สวัสดีตอนเช้า',
  greetAfternoon: 'สวัสดีตอนบ่าย',
  greetEvening: 'สวัสดีตอนเย็น',
  greetSub: 'ภาพรวมของร้าน HOOK วันนี้',
  greetSubOther: 'ภาพรวมของวันที่เลือก',
  kpiBookings: 'คิววันนี้',
  kpiBookingsSub: 'เหลืออีก {n} คิว',
  kpiBookingsCancelled: 'ยกเลิก {n} คิว',
  kpiRevenue: 'รายได้โดยประมาณ',
  kpiRevenueSub: 'มูลค่าที่จอง · ยังไม่มีการบันทึกการชำระเงิน',
  kpiCompleted: 'บริการที่เสร็จแล้ว',
  kpiCompletedSub: 'จาก {n} คิว',
  kpiNext: 'คิวถัดไป',
  kpiNextNone: 'ไม่มี',
  kpiNextNoneSub: 'ไม่มีคิวที่เหลือ',
  kpiOpenSchedule: 'เปิดในตารางคิว',
  perHourLabel: 'จำนวนคิวต่อชั่วโมง',
  atChair: 'เก้าอี้ {n}',
  viewSchedule: 'ดูตารางคิว',
  recent: 'คิวที่กำลังจะมาถึง',
  recentEmpty: 'วันนี้ไม่มีคิวที่กำลังจะมาถึง',
  settingsTitle: 'ตั้งค่า',
  scheduleTitle: 'ตารางคิว',
  overviewTitle: 'ภาพรวม',
  demoBadge: 'ข้อมูลตัวอย่าง',
  demoBadgeHelp: 'โหมดทดลอง: ข้อมูลเก็บในเบราว์เซอร์นี้เท่านั้น',
  compactSummary: '{n} คิว · ฿{amount}',
};

export type AKey = keyof typeof en;

/** Admin-only translator: `a('kpiBookingsSub', { n: 3 })`. */
export function useA() {
  const { lang } = useLang();
  const dict = lang === 'th' ? th : en;
  return (key: AKey, vars?: Record<string, string | number>): string => {
    let s: string = dict[key];
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };
}
