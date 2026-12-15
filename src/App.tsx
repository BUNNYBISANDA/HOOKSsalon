import { useEffect } from 'react';
import { AdminApp } from './admin/AdminApp';
import { PublicSite } from './public/PublicSite';
import { useRoute } from './router';

export function App() {
  const route = useRoute();
  const section = route.page === 'home' || route.page === 'classic' ? route.section : null;
  useEffect(() => {
    if (section) {
      const timer = setTimeout(() => document.getElementById(section)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
      return () => clearTimeout(timer);
    }
    window.scrollTo(0, 0);
  }, [route.page, section]);

  return route.page === 'admin' ? <AdminApp /> : <PublicSite page={route.page} section={section} />;
}
