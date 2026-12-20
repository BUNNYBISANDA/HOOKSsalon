import { parseHash } from '@/app/router';

/** The intro plays on EVERY full load / refresh of the website (staff admin excepted). */
export function introEligible(): boolean {
  return parseHash(window.location.hash).page !== 'admin';
}

// not playing → release the pre-paint black background set in index.html
if (typeof document !== 'undefined' && !introEligible()) document.documentElement.removeAttribute('data-intro-pre');
