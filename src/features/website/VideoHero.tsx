import { useEffect, useRef, useState } from 'react';
import { ServiceBand, ShopFront } from '@/features/experience/ExperienceOverlay';
import { solarPosition } from '@/features/experience/environment/solarPosition';
import { SHOP } from '@/shared/config/shop';
import { useLang } from '@/shared/i18n/LangContext';
import { Services } from './Services';
import posterDay from '@/assets/video/poster-day.jpg';
import posterGolden from '@/assets/video/poster-golden.jpg';
import posterNight from '@/assets/video/poster-night.jpg';
import dayTh from '@/assets/video/walkthrough-day-th.mp4';
import dayEn from '@/assets/video/walkthrough-day-en.mp4';
import goldenTh from '@/assets/video/walkthrough-golden-th.mp4';
import goldenEn from '@/assets/video/walkthrough-golden-en.mp4';
import nightTh from '@/assets/video/walkthrough-night-th.mp4';
import nightEn from '@/assets/video/walkthrough-night-en.mp4';
import endDayTh from '@/assets/video/end-day-th.jpg';
import endDayEn from '@/assets/video/end-day-en.jpg';
import endGoldenTh from '@/assets/video/end-golden-th.jpg';
import endGoldenEn from '@/assets/video/end-golden-en.jpg';
import endNightTh from '@/assets/video/end-night-th.jpg';
import endNightEn from '@/assets/video/end-night-en.jpg';

const CLIPS = {
  day: { poster: posterDay, th: { video: dayTh, end: endDayTh }, en: { video: dayEn, end: endDayEn } },
  golden: { poster: posterGolden, th: { video: goldenTh, end: endGoldenTh }, en: { video: goldenEn, end: endGoldenEn } },
  night: { poster: posterNight, th: { video: nightTh, end: endNightTh }, en: { video: nightEn, end: endNightEn } },
};

/** Which recording matches the sun over the shop right now. */
function timeOfDay(): keyof typeof CLIPS {
  // Local development only: ?time=day|golden|night previews a recording.
  const forced = import.meta.env.DEV ? new URLSearchParams(location.search).get('time') : null;
  if (forced === 'day' || forced === 'golden' || forced === 'night') return forced;
  const { elevation } = solarPosition(new Date(), SHOP.lat, SHOP.lng);
  return elevation >= 12 ? 'day' : elevation >= -4 ? 'golden' : 'night';
}

/** Seconds into the 9s clips when the camera is settling on the chair: the menu comes up here. */
const MENU_AT = 6.8;

/** Phones held upright get the recorded walkthrough instead of the live 3D scene. */
export const prefersVideoHero = () =>
  window.matchMedia('(max-width: 760px) and (orientation: portrait)').matches &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Plays the walk once, raising the menu over the floor below the chair as it arrives. After it ends, a language change swaps the final still, without replaying. */
export function VideoHero() {
  const { lang } = useLang();
  const video = useRef<HTMLVideoElement>(null);
  const [clips] = useState(() => CLIPS[timeOfDay()]);
  const [seated, setSeated] = useState(false);
  const [arrived, setArrived] = useState(false);
  const arrive = () => {
    if (arrived) return;
    setArrived(true);
    // Someone already reading further down has found the menu; do not move it under them.
    setSeated(window.scrollY < 40);
  };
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
    <div className={`shop-still video-hero${arrived ? ' is-arrived' : ''}${seated ? ' is-seated' : ''}`}>
      <div className="video-hero__stage">
        <video
          ref={video} src={clips[endedIn ?? lang].video} poster={clips.poster} muted playsInline preload="auto" aria-hidden="true"
          // Changing language mid-walk carries on from the same moment.
          onLoadedMetadata={e => { if (time.current) e.currentTarget.currentTime = time.current; }}
          onTimeUpdate={e => {
            const now = e.currentTarget.currentTime;
            if (now) time.current = now;
            if (now >= MENU_AT) arrive();
          }}
          onEnded={() => { setEndedIn(lang); arrive(); }}
        />
        {endedIn && endedIn !== lang && <img src={clips[lang].end} alt="" />}
        <ShopFront />
      </div>
      <div className="video-hero__sheet">
        <ServiceBand />
        <Services />
      </div>
    </div>
  );
}
