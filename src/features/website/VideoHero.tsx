import { useEffect, useRef, useState } from 'react';
import { ServiceBand, ShopFront } from '@/features/experience/ExperienceOverlay';
import { useLang } from '@/shared/i18n/LangContext';
import { Services } from './Services';
import poster from '@/assets/video/poster.jpg';
import videoTh from '@/assets/video/walkthrough-th.mp4';
import videoEn from '@/assets/video/walkthrough-en.mp4';
import endTh from '@/assets/video/end-th.jpg';
import endEn from '@/assets/video/end-en.jpg';

const CLIPS = { th: { video: videoTh, end: endTh }, en: { video: videoEn, end: endEn } };

/** Phones held upright get the recorded walkthrough instead of the live 3D scene. */
export const prefersVideoHero = () =>
  window.matchMedia('(max-width: 760px) and (orientation: portrait)').matches &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Plays the walk once. After it ends, a language change swaps the final still, without replaying. */
export function VideoHero() {
  const { lang } = useLang();
  const video = useRef<HTMLVideoElement>(null);
  const time = useRef(0);
  const [started, setStarted] = useState(false);
  const [endedIn, setEndedIn] = useState<typeof lang | null>(null);

  // Wait for the brand intro to clear so the walk is not spent behind it.
  useEffect(() => {
    const html = document.documentElement;
    if (!html.hasAttribute('data-intro') && !html.hasAttribute('data-intro-pre')) { setStarted(true); return; }
    const start = () => setStarted(true);
    window.addEventListener('hook:logo-settled', start, { once: true });
    return () => window.removeEventListener('hook:logo-settled', start);
  }, []);

  useEffect(() => {
    const el = video.current!;
    if (!started || endedIn) return;
    el.muted = true;
    // Blocked autoplay (e.g. low power mode) leaves the shopfront poster in place.
    el.play().catch(() => {});
  }, [started, lang, endedIn]);

  return (
    <div className="shop-still video-hero">
      <div className="video-hero__stage">
        <video
          ref={video} src={CLIPS[endedIn ?? lang].video} poster={poster} muted playsInline preload="auto" aria-hidden="true"
          // Changing language mid-walk carries on from the same moment.
          onLoadedMetadata={e => { if (time.current) e.currentTarget.currentTime = time.current; }}
          onTimeUpdate={e => { if (e.currentTarget.currentTime) time.current = e.currentTarget.currentTime; }}
          onEnded={() => setEndedIn(lang)}
        />
        {endedIn && endedIn !== lang && <img src={CLIPS[lang].end} alt="" />}
        <ShopFront />
      </div>
      <ServiceBand />
      <Services />
    </div>
  );
}
