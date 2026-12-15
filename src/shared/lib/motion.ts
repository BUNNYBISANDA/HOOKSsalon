import { useEffect } from 'react';
import Lenis from 'lenis';

let current: Lenis | null = null;
/** The active Lenis instance (null when smooth scrolling is off). */
export const getLenis = () => current;

/** Smooth (inertial) scrolling for the public site, off when the visitor prefers reduced motion. */
export function useSmoothScroll(enabled: boolean) {
  useEffect(() => {
    if (!enabled || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const lenis = new Lenis({ duration: 1.1, easing: (x) => 1 - Math.pow(1 - x, 3) });
    current = lenis;
    let raf = 0;
    const loop = (time: number) => { lenis.raf(time); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); lenis.destroy(); if (current === lenis) current = null; };
  }, [enabled]);
}

/** 3D tilt on cards: one delegated listener sets --rx/--ry on whichever `.tilt` card the pointer is over. */
export function useTilt() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !window.matchMedia('(hover: hover)').matches) return;
    let last: HTMLElement | null = null;
    const reset = (el: HTMLElement | null) => { el?.style.setProperty('--rx', '0deg'); el?.style.setProperty('--ry', '0deg'); };
    const move = (e: PointerEvent) => {
      const el = (e.target as Element).closest<HTMLElement>('.tilt');
      if (last && last !== el) reset(last);
      last = el;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      el.style.setProperty('--ry', `${(x * 12).toFixed(2)}deg`);
      el.style.setProperty('--rx', `${(-y * 12).toFixed(2)}deg`);
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, []);
}
