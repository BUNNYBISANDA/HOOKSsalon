import { useEffect, useRef, useState } from 'react';
import { AdminApp } from '@/features/admin/AdminApp';
import { AuthPage } from '@/features/auth';
import { PublicSite } from '@/features/website/PublicSite';
import { BrandIntro, PageTransition, introEligible, setAppReady, useAppReady } from '@/features/brandIntro';
import { getHashParam, useRoute } from './router';

export function App() {
  const route = useRoute();
  const section = route.page === 'home' ? route.section : null;
  const firstRender = useRef(true);
  // The signature intro plays on every full load/refresh; it lifts once the page behind it is usable.
  const [intro, setIntro] = useState(() => introEligible());
  const appReady = useAppReady();
  useEffect(() => { if (route.page !== 'home') setAppReady(true); }, [route.page]); // the shop reports its own readiness
  useEffect(() => { if (route.page === 'admin' && intro) setIntro(false); }, [route.page, intro]);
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

  const content = route.page === 'admin' ? <AdminApp />
    : route.page === 'login' ? <AuthPage next={getHashParam('next')} />
    : <PublicSite page={route.page} />;
  return (
    <>
      {intro && <BrandIntro appReady={appReady} onDone={() => setIntro(false)} />}
      {content}
      <PageTransition />
    </>
  );
}
