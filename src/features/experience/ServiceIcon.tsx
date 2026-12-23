import { COMPONENTS } from '@/shared/lib/selection';
﻿import { Fragment, type ReactNode } from 'react';

const scissors = <><circle cx="5.5" cy="6" r="3"/><circle cx="5.5" cy="18" r="3"/><path d="m8 8 13 12M8 16 21 4"/></>;
const wash = <path d="M12 2C10 6 5 11 5 15a7 7 0 0 0 14 0c0-4-5-9-7-13ZM8.5 15a3.5 3.5 0 0 0 3.5 3.5"/>;
const razor = <path d="M2 4h14v5H5L2 7Zm14 2h6M19 7 5 18q-2 3 2 3L21 8Z"/>;
const child = <><circle cx="12" cy="13" r="8.5"/><path d="M12 5c5-6-5-4-2 1 2 3 6 1 5-1M9 13h.1m5.9 0h.1M10 17q2 1.5 4 0"/></>;
const icons: Record<string, ReactNode> = {
  cut: scissors,
  wash, razor,
  'kids-1-5': child,
  'kids-6-12': <path d="M4 13V9C3 4 9 2 15 3l5-1-1 4 2 2-1 6a8 8 0 0 1-16 0Zm0-2 5-4 1 3 4-3 6 4M9 13h.1m5.9 0h.1M10 17q2 1.5 4 0"/>,
  'wash-set': <><path d="M3 6 16 3a5 5 0 1 1 0 10L3 10Zm10 7-2 8h4l2-8M3 6v4"/><circle cx="17" cy="8" r="2"/></>,
  'hair-tattoo': <path d="M3 10 16 2l-5 8 10-2L7 22l5-10-9 2z"/>,
  'gray-dye': <path d="m3 13 9 8 4-5-9-8ZM9 9l2-3 3 2 5-6 3 3-6 5 2 2-3 3M6 15l2-2m1 5 2-2"/>,
  'perm-curly': <path d="M20 18c-5 7-18 3-18-6a10 10 0 0 1 20 0c0 9-14 10-15 1-1-7 10-8 10-1 0 4-6 4-5 0"/>,
  'perm-volume': <path d="M2 17C5 5 16 2 22 10M4 20c4-10 12-12 18-6M9 21q5-8 12-3M3 8l1-5 5 1"/>,
  'perm-twist': <path d="M6 2c0 6 12 6 12 10s-12 4-12 10M18 2c0 6-12 6-12 10s12 4 12 10M8 3h8M8 21h8M7 12h10"/>,
};
const fallback = <path d="M4 3h16v18l-4-2-4 2-4-2-4 2ZM8 8h8m-8 4h6"/>;

export function ServiceIcon({ id }: { id: string }) {
  return (
    <span className="service-bundle" aria-hidden="true">
      {(COMPONENTS[id] ?? [id]).map((part, index) => (
        <Fragment key={part}>
          {index > 0 && <span>+</span>}
          <svg className="service-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{icons[part] ?? fallback}</svg>
        </Fragment>
      ))}
    </span>
  );
}

export function SelectionIcons({ items }: { items: readonly { id: string }[] }) {
  // Never split a bundle at the edge of the compact preview.
  let remaining = 3;
  const end = items.findIndex(({ id }) => {
    remaining -= COMPONENTS[id]?.length ?? 1;
    return remaining < 0;
  });
  const preview = end < 0 ? items : items.slice(0, end);
  return (
    <span className="ticket-icons" aria-hidden="true">
      {preview.map(item => <ServiceIcon key={item.id} id={item.id} />)}
      {end >= 0 && <span>+{items.length - end}</span>}
    </span>
  );
}
