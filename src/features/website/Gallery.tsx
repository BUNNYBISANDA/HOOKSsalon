import { useCallback, useEffect, useRef, useState } from 'react';
import { useLang } from '@/shared/i18n/LangContext';
import { IconArrow } from '@/shared/components/Icons';

export interface GalleryPhoto { src: string; alt: string }

/**
 * Photo carousel: native scroll-snap (swipe / trackpad / arrow keys) plus prev/next buttons and dots.
 * Add photos by appending to the `photos` array where it is used (see About.tsx).
 */
export function Gallery({ photos, label }: { photos: GalleryPhoto[]; label: string }) {
  const { lang } = useLang();
  const track = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useState(0);

  const go = useCallback((i: number) => {
    const el = track.current;
    const slide = el?.children[Math.max(0, Math.min(photos.length - 1, i))] as HTMLElement | undefined;
    if (el && slide) el.scrollTo({ left: slide.offsetLeft - el.offsetLeft, behavior: 'smooth' });
  }, [photos.length]);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const onScroll = () => {
      const kids = Array.from(el.children) as HTMLElement[];
      const x = el.scrollLeft + el.clientWidth / 2;
      let best = 0;
      kids.forEach((k, i) => { if (Math.abs(k.offsetLeft - el.offsetLeft + k.clientWidth / 2 - x) < Math.abs(kids[best].offsetLeft - el.offsetLeft + kids[best].clientWidth / 2 - x)) best = i; });
      setIndex(best);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  const prevLabel = lang === 'th' ? 'ภาพก่อนหน้า' : 'Previous photo';
  const nextLabel = lang === 'th' ? 'ภาพถัดไป' : 'Next photo';
  return (
    <section className="container gallery" aria-roledescription="carousel" aria-label={label}>
      <ul className="gallery__track" ref={track} tabIndex={0}>
        {photos.map((p, i) => (
          <li key={p.src + i} className="gallery__slide" aria-label={`${i + 1} / ${photos.length}`}>
            <img src={p.src} alt={p.alt} loading={i === 0 ? 'eager' : 'lazy'} draggable={false} />
          </li>
        ))}
      </ul>
      {photos.length > 1 && (
        <div className="gallery__nav">
          <button type="button" className="gallery__btn gallery__btn--prev" onClick={() => go(index - 1)} disabled={index === 0} aria-label={prevLabel}><IconArrow /></button>
          <ol className="gallery__dots">
            {photos.map((_, i) => (
              <li key={i}><button type="button" className={i === index ? 'is-on' : ''} onClick={() => go(i)} aria-label={`${i + 1} / ${photos.length}`} aria-current={i === index} /></li>
            ))}
          </ol>
          <button type="button" className="gallery__btn" onClick={() => go(index + 1)} disabled={index === photos.length - 1} aria-label={nextLabel}><IconArrow /></button>
        </div>
      )}
    </section>
  );
}
