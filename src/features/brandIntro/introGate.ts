import { parseHash } from '@/app/router';

/** Home and booking must be usable during loading. */
export function introEligible(): boolean {
  const page = parseHash(window.location.hash).page;
  return !['home', 'admin', 'book', 'login'].includes(page);
}

// not playing → release the pre-paint black background set in index.html
if (typeof document !== 'undefined' && !introEligible()) document.documentElement.removeAttribute('data-intro-pre');
