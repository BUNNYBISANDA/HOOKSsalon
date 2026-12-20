import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement>;
const base = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: false } as const;

export const IconScissors = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="6" cy="6" r="2.6" /><circle cx="6" cy="18" r="2.6" />
    <path d="M8 7.6 20 17M8 16.4 20 7" />
  </svg>
);
export const IconRazor = (p: P) => (
  <svg {...base} {...p}>
    <path d="M3 9h13l2 2-2 2H3z" /><path d="M6 13v3.5a1.5 1.5 0 0 0 1.5 1.5h3A1.5 1.5 0 0 0 12 16.5V13" /><path d="M18 11h3" />
  </svg>
);
export const IconComb = (p: P) => (
  <svg {...base} {...p}>
    <rect x="3" y="5" width="18" height="6" rx="1.5" /><path d="M6 11v7M9.5 11v7M13 11v7M16.5 11v7" />
  </svg>
);
export const IconChair = (p: P) => (
  <svg {...base} {...p}>
    <path d="M7 3h10v8H7z" /><path d="M5 11h14v3H5zM12 14v5M8 21h8" />
  </svg>
);
export const IconClock = (p: P) => (
  <svg {...base} {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
);
export const IconPin = (p: P) => (
  <svg {...base} {...p}><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>
);
export const IconStar = (p: P) => (
  <svg {...base} {...p} fill="currentColor"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" /></svg>
);
export const IconCalendar = (p: P) => (
  <svg {...base} {...p}><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>
);
export const IconCheck = (p: P) => (
  <svg {...base} {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
);
export const IconArrow = (p: P) => (
  <svg {...base} {...p}><path d="M5 12h14M13 6l6 6-6 6" /></svg>
);
export const IconUser = (p: P) => (
  <svg {...base} {...p}><circle cx="12" cy="8.5" r="3.6" /><path d="M4.5 20c.9-3.6 3.9-5.5 7.5-5.5s6.6 1.9 7.5 5.5" /></svg>
);
export const IconAppointments = (p: P) => (
  <svg {...base} {...p}><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>
);
export const IconProfile = (p: P) => (
  <svg {...base} {...p}><circle cx="12" cy="8.5" r="3.6" /><path d="M4.5 20c.9-3.6 3.9-5.5 7.5-5.5s6.6 1.9 7.5 5.5" /></svg>
);
export const IconSignOut = (p: P) => (
  <svg {...base} {...p}><path d="M10 3H4v18h6M15 7l5 5-5 5M9 12h11" /></svg>
);
export const IconChevron = (p: P) => (
  <svg {...base} {...p}><path d="m6 9 6 6 6-6" /></svg>
);
