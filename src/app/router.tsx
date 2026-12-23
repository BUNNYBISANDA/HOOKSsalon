import { useEffect, useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';

export type Route =
  | { page: 'home'; section: string | null }
  | { page: 'about' }
  | { page: 'book' }
  | { page: 'account' }
  | { page: 'login' }
  | { page: 'admin' };

/** Pages rendered by the public website (everything except the staff admin and the full-screen sign-in). */
export type PublicPage = Exclude<Route['page'], 'admin' | 'login'>;

export function parseHash(hash: string): Route {
  const path = hash.replace(/^#\/?/, '');
  if (path.startsWith('admin')) return { page: 'admin' };
  const section = path.split(/[/?]/)[0];
  if (section === 'about') return { page: 'about' };
  if (section === 'book') return { page: 'book' };
  if (section === 'account') return { page: 'account' };
  if (section === 'login') return { page: 'login' };
  if (section === 'classic') {
    // the old classic page is now the home page; keep its links working
    const sub = path.split(/[/?]/)[1] ?? '';
    return { page: 'home', section: ['services', 'visit'].includes(sub) ? sub : null };
  }
  return { page: 'home', section: ['services', 'visit'].includes(section) ? section : null };
}

export function useRoute(): Route {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return parseHash(hash);
}

/** Scroll to a home-page section. */
export function scrollToSection(id: string) {
  const target = document.getElementById(id);
  if (!target) return;
  if (id === 'services' && !target.dispatchEvent(new Event('hook:show-prices', { cancelable: true }))) return;
  target.scrollIntoView({ behavior: id === 'services' || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
}

/** Query value from the hash, e.g. `#/book?service=cut` → getHashParam('service') === 'cut'. */
export function getHashParam(name: string): string | null {
  const q = window.location.hash.split('?')[1];
  return q ? new URLSearchParams(q).get(name) : null;
}

/**
 * Where to go after signing in. Only same-page hash routes are allowed (no open redirects),
 * and never back to the sign-in page itself.
 */
export function safeNext(next: string | null | undefined, fallback = '#/'): string {
  if (!next) return fallback;
  const path = next.replace(/^#/, '');
  if (!/^\/[A-Za-z0-9_\-/?=&.%]*$/.test(path) || path.startsWith('//') || /^\/login\b/.test(path)) return fallback;
  return `#${path}`;
}

/** `#/login?next=…` that brings the visitor back to `returnTo` (a hash such as `#/book?service=cut`). */
export function loginHash(returnTo: string): string {
  return `#/login?next=${encodeURIComponent(returnTo.replace(/^#/, ''))}`;
}

/** `#/book` and `#/about` are pages; `#/services` and `#/visit` scroll to a section on the home page. */
export function SectionLink({ section, className, children, prefix = '', current = false }: { section: string; className?: string; children: ReactNode; prefix?: string; current?: boolean }) {
  const onClick = (e: MouseEvent) => {
    e.preventDefault();
    const target = `#/${prefix}${section}`;
    if (window.location.hash !== target) window.location.hash = target;
    else if (section === 'book' || section === 'about') window.scrollTo({ top: 0, behavior: 'smooth' });
    else scrollToSection(section);
  };
  return (
    <a href={`#/${prefix}${section}`} className={className} aria-current={current ? 'page' : undefined} onClick={onClick}>
      {children}
    </a>
  );
}
