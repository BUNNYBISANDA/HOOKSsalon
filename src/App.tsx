import { useEffect, useRef } from 'react';
import { AdminApp } from './admin/AdminApp';
import { PublicSite } from './public/PublicSite';
import { useRoute } from './router';

export function App() {
  const route = useRoute();
  const section = route.page === 'home' || route.page === 'classic' ? route.section : null;
  const firstRender = useRef(true);
  useEffect(() => {
    // On the very first render let the browser restore the scroll position (refreshing midway
    // through the walkthrough keeps your place); afterwards, page changes start at the top.
    const initial = firstRender.current;
    firstRender.current = false;
    if (section) {
      const timer = setTimeout(() => document.getElementById(section)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
      return () => clearTimeout(timer);
    }
    if (!initial) window.scrollTo(0, 0);
  }, [route.page, section]);

  return route.page === 'admin' ? <AdminApp /> : <PublicSite page={route.page} section={section} />;
}
