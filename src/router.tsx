import { useEffect, useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { SECTION_PROGRESS } from './experience/config/sceneTimeline';
import { jumpTo } from './experience/progress';

export type Route =
  | { page: 'home'; section: string | null }
  | { page: 'classic'; section: string | null }
  | { page: 'about' }
  | { page: 'book' }
  | { page: 'admin' };

export function parseHash(hash: string): Route {
  const path = hash.replace(/^#\/?/, '');
  if (path.startsWith('admin')) return { page: 'admin' };
  const section = path.split(/[/?]/)[0];
  if (section === 'about') return { page: 'about' };
  if (section === 'book') return { page: 'book' };
  if (section === 'classic') {
    const sub = path.split(/[/?]/)[1] ?? '';
    return { page: 'classic', section: ['services', 'visit'].includes(sub) ? sub : null };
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

/** Scroll to a home-page section; on the 3D walkthrough, fly the camera to that scene instead. */
export function scrollToSection(id: string) {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  else if (id in SECTION_PROGRESS) jumpTo(SECTION_PROGRESS[id]);
}

/** Query value from the hash, e.g. `#/book?service=cut` → getHashParam('service') === 'cut'. */
export function getHashParam(name: string): string | null {
  const q = window.location.hash.split('?')[1];
  return q ? new URLSearchParams(q).get(name) : null;
}

/** `#/book` and `#/about` are pages; `#/services` and `#/visit` scroll to a section on the home page. */
export function SectionLink({ section, className, children, prefix = '' }: { section: string; className?: string; children: ReactNode; prefix?: string }) {
  const onClick = (e: MouseEvent) => {
    e.preventDefault();
    const target = `#/${prefix}${section}`;
    if (window.location.hash !== target) window.location.hash = target;
    else if (section === 'book' || section === 'about') window.scrollTo({ top: 0, behavior: 'smooth' });
    else scrollToSection(section);
  };
  return (
    <a href={`#/${prefix}${section}`} className={className} onClick={onClick}>
      {children}
    </a>
  );
}
