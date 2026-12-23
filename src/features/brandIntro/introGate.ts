import { parseHash } from '@/app/router';

/** Play the signature intro on home loads. Deep links go straight to their destination. */
export function introEligible(): boolean {
  const route = parseHash(window.location.hash);
  const page = route.page;
  if (page === 'home') return !route.section && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  return !['admin', 'book', 'login'].includes(page);
}

// not playing → release the pre-paint black background set in index.html
if (typeof document !== 'undefined' && !introEligible()) document.documentElement.removeAttribute('data-intro-pre');
