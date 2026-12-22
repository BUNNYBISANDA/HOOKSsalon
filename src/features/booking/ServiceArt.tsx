import type { ReactNode } from 'react';

/*
 * One line drawing per service on the printed menu, on a 48-unit grid with a single stroke weight.
 * Parts with an `art-*` class move once on hover, focus or selection (see booking.css).
 * Services added later in Admin fall back to the comb-and-scissors drawing.
 */

const scissors = (
  <>
    <g className="art-snip-a"><circle cx="13" cy="35" r="5" /><path d="M16.5 31.5 37 9" /></g>
    <g className="art-snip-b"><circle cx="35" cy="35" r="5" /><path d="M31.5 31.5 11 9" /></g>
    <circle cx="24" cy="23.3" r="1.2" />
  </>
);
/** Scissors drawn smaller, to share the frame with a second tool. */
const small = (transform: string) => <g transform={transform}>{scissors}</g>;
const drop = (x: number, y: number) => <path className="art-drop" d={`M${x} ${y}c2 2.8 3.2 4.6 3.2 6.2a3.2 3.2 0 0 1-6.4 0c0-1.6 1.2-3.4 3.2-6.2z`} />;
const razor = (x: number, y: number) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M0 16 11 5" />
    <g className="art-razor"><path d="M11 5 24 0l1.5 4.5L14 9z" /></g>
    <circle cx="11.6" cy="6" r="1" />
  </g>
);

const ART: Record<string, ReactNode> = {
  cut: scissors,
  'cut-wash': <>{small('translate(-3 6) scale(.82)')}{drop(38, 6)}{drop(41, 22)}</>,
  'cut-shave': <>{small('translate(-4 -1) scale(.8)')}{razor(21, 28)}</>,
  'cut-wash-shave': <>{small('translate(-4 1) scale(.72)')}{razor(21, 29)}{drop(34, 5)}{drop(43, 13)}</>,
  'kids-1-5': (
    <>
      <path d="M15 25V12a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v13" />
      <path d="M10 22h5v11h18V22h5v15H10z" />
      <path d="M15 37v5M33 37v5M20 14h8" />
    </>
  ),
  'kids-6-12': (
    <>
      <path d="M13 22c-1-9 4-15 11-15 4 0 6 1 8 3 3 0 4 3 3 5 1 2 1 4 0 7" />
      <path d="M13 22c4 0 8-2 10-6 2 4 7 5 12 4" />
      <path d="M14 22c0 7 4 12 10 12s10-5 10-12M10 44c2-5 7-7 14-7" />
      <g transform="translate(25 27) scale(.42)">{scissors}</g>
    </>
  ),
  'wash-set': (
    <>
      <path d="M8 14h12a9 9 0 0 1 0 18H8z" />
      <circle cx="20" cy="23" r="3.5" />
      <path d="m14 32 2 11h7l-2-11" />
      <g className="art-air"><path d="M33 17h8M34 23h10M33 29h8" /></g>
    </>
  ),
  'hair-tattoo': (
    <>
      <g className="art-buzz">
        <path d="M9 19h14v19a5 5 0 0 1-5 5h-4a5 5 0 0 1-5-5z" />
        <path d="M9 19V12h14v7M11 12V8M14.5 12V8M18 12V8M21 12V8M16 26v7" />
      </g>
      <path d="m29 16 7-6 8 4M29 26l8-6 7 3M30 36l7-6 6 2" />
    </>
  ),
  'gray-dye': (
    <>
      <path d="M5 27h28c0 9-6 14-14 14S5 36 5 27z" />
      <path d="M9 32h20" />
      <g className="art-brush">
        <path d="m43 5-13 15" />
        <path d="m27 16 8 7-5 6c-3 2-6 2-9 1 0-4 1-7 3-9z" />
        <path d="m23 26 3-3M26 28l3-3" />
      </g>
    </>
  ),
  'perm-curly': (
    <>
      <g className="art-curl">
        <path d="M12 26a5 5 0 0 1-2-8 6 6 0 0 1 6-8 7 7 0 0 1 11-2 6 6 0 0 1 8 5 5 5 0 0 1 1 9" />
        <path d="M15 20a3 3 0 1 1 3 3M24 15a3 3 0 1 1 3 3M29 22a3 3 0 1 1 3 3" />
      </g>
      <rect x="10" y="33" width="28" height="9" rx="4.5" />
      <path d="M17 33v9M24 33v9M31 33v9" />
    </>
  ),
  'perm-volume': (
    <>
      <g className="art-curl"><path d="M9 27C5 14 14 5 27 6c10 1 15 8 12 18-1-4-4-7-8-7-5 5-13 7-22 10z" /><path d="M15 15c4-4 9-5 14-4" /></g>
      <path d="M13 27c0 9 4.5 15 11 15s11-6 11-15c0-3 0-5-1-7" />
    </>
  ),
  'perm-twist': (
    <>
      <g className="art-curl">
        <path d="M14 5c10 6 10 10 0 16s-10 10 0 16v6" />
        <path d="M22 5c-10 6-10 10 0 16s10 10 0 16v6" />
      </g>
      <path d="M30 12h12v30H30zM30 19h12M33 25l6 4M33 32l6 4" />
    </>
  ),
};

const GENERIC = (
  <>
    <path d="M6 30h22v6H6zM9 36v7M13 36v7M17 36v7M21 36v7M25 36v7" />
    <g transform="translate(9 -2) scale(.72)">{scissors}</g>
  </>
);

function Art({ children }: { children: ReactNode }) {
  return (
    <svg className="wz-art" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

export const ServiceArt = ({ id }: { id: string }) => <Art>{ART[id] ?? GENERIC}</Art>;
export const ScissorsArt = () => <Art>{scissors}</Art>;

/** Stand-in portrait until the shop supplies photographs. Deliberately the same for every barber. */
export const BarberArt = () => (
  <Art>
    <path d="M15 19c-1-9 4-13 10-13 7 0 10 5 9 13-3-1-5-3-6-5-3 4-8 5-13 5z" />
    <path d="M15.5 19c0 8 3.5 13 8.5 13s9-5 9-13M20.5 25.5c2 1.400 5 1.400 7 0" />
    <path d="M6 45c1-8 7-10 13-12l5 6 5-6c6 2 12 4 13 12M19 33l-3 7 8-1 8 1-3-7" />
  </Art>
);
