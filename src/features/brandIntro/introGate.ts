import { parseHash } from '@/app/router';

/** Booking, login and staff must be usable during loading; home plays the intro. */
export function introEligible(): boolean {
  const page = parseHash(window.location.hash).page;
  return !['admin', 'book', 'login'].includes(page);
}

// not playing → release the pre-paint black background set in index.html
if (typeof document !== 'undefined' && !introEligible()) document.documentElement.removeAttribute('data-intro-pre');
