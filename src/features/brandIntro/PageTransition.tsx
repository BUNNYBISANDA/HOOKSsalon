import { useEffect, useRef } from 'react';
import { parseHash } from '@/app/router';
import { isAppReady, setAppReady } from './appReady';
import { CUT, gapPolygon, pivotX, snipAngle } from './pageCut';
import './pageTransition.css';

/** Scissors geometry in the transition's own small coordinate system (pivot at 0,0, blades pointing right). */
const BLADE = 150, RING = 108, RING_R = 27, HOLE_R = 18;
const D2R = Math.PI / 180;

function drawScissors(svg: SVGSVGElement, delta: number) {
  const set = (id: string, name: string, v: string) => svg.querySelector(`#${id}`)?.setAttribute(name, v);
  for (const [k, s] of [['a', 1], ['b', -1]] as const) {
    const th = s * delta * D2R;                       // blade direction
    const c = Math.cos(th), sn = Math.sin(th);
    const rot = (x: number, y: number) => `${(x * c - y * sn).toFixed(2)},${(x * sn + y * c).toFixed(2)}`;
    set(`blade-${k}`, 'points', [rot(-6, -11), rot(BLADE, -2.4), rot(BLADE, 2.4), rot(-6, 11)].join(' '));
    const rx = -RING * c, ry = -RING * sn;            // ring sits opposite the blade
    set(`ring-${k}`, 'd', ring(rx, ry, RING_R, HOLE_R));
    set(`shank-${k}`, 'points', [rot(-8, -6), rot(-RING + RING_R * 0.9, -7.5), rot(-RING + RING_R * 0.9, 7.5), rot(-8, 6)].join(' '));
  }
}
const ring = (cx: number, cy: number, r: number, h: number) =>
  `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0ZM${cx - h} ${cy}a${h} ${h} 0 1 0 ${2 * h} 0a${h} ${h} 0 1 0 ${-2 * h} 0Z`;

/**
 * Page navigation = the scissors cut into the next page. Clicking an in-site link to a DIFFERENT page runs:
 *   cut #1 (left→right, page peels open to black) → route swaps under the black → cut #2 (right→left, black
 *   peels open onto the new page). Back/forward and programmatic navigation get the second cut only.
 * Section links on the same page (e.g. #/services on the home page) are left alone.
 */
export function PageTransition() {
  const root = useRef<HTMLDivElement>(null);
  const black = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const busy = useRef(false);
  const selfNav = useRef(false);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = root.current!, blk = black.current!, sc = svg.current!;
    let raf = 0;
    let currentPage = parseHash(window.location.hash).page;

    const size = () => ({ w: document.documentElement.clientWidth, h: window.innerHeight });
    const tween = (seconds: number, frame: (p: number) => void) => new Promise<void>((resolve) => {
      const t0 = performance.now();
      const tick = (now: number) => {
        const p = Math.min(1, (now - t0) / (seconds * 1000));
        frame(p);
        if (p < 1) raf = requestAnimationFrame(tick); else resolve();
      };
      raf = requestAnimationFrame(tick);
    });

    /** One cut. mode 'cover': black appears inside the opening gap. mode 'reveal': the page appears inside it. */
    const cut = (mode: 'cover' | 'reveal') => {
      const dir = mode === 'cover' ? 1 : -1;
      return tween(mode === 'cover' ? CUT.cover : CUT.reveal, (p) => {
        const { w, h } = size();
        const xs = pivotX(p, w, h);
        const gap = gapPolygon(xs, w, h, dir);
        if (mode === 'cover') blk.style.clipPath = gap ? `path('${gap}')` : 'path(\'M0 0\')';
        else blk.style.clipPath = `path(evenodd, 'M0 0H${w}V${h}H0Z${gap}')`;
        const x = dir === 1 ? xs : w - xs;
        sc.style.transform = `translate(${x}px, ${h / 2}px) scale(${dir === 1 ? 1 : -1}, 1)`;
        sc.style.opacity = p > 0.995 ? '0' : '1';
        drawScissors(sc, snipAngle(p));
      });
    };

    const waitReady = async () => {
      const t0 = performance.now();
      await new Promise((r) => setTimeout(r, CUT.minHold * 1000));
      while (!isAppReady() && performance.now() - t0 < CUT.maxWait * 1000) await new Promise((r) => requestAnimationFrame(r));
    };

    const finish = () => {
      el.classList.remove('is-on');
      blk.style.clipPath = '';
      busy.current = false;
    };

    /** Run the full transition to `href` (a hash like #/about). */
    const go = async (href: string) => {
      busy.current = true;
      el.classList.add('is-on');
      const toHome = parseHash(href).page === 'home';
      await cut('cover');
      blk.style.clipPath = ''; // fully black
      if (toHome) setAppReady(false); // the 3D shop mounts fresh: wait for its first frame
      selfNav.current = true;
      window.location.hash = href;
      currentPage = parseHash(href).page;
      await waitReady();
      await cut('reveal');
      finish();
    };

    /** Back/forward or code-driven navigation: already swapped, so cover instantly and only cut open. */
    const onHash = async () => {
      const page = parseHash(window.location.hash).page;
      if (selfNav.current) { selfNav.current = false; return; }
      if (page === currentPage || page === 'admin' || currentPage === 'admin' || busy.current) { currentPage = page; return; }
      currentPage = page;
      busy.current = true;
      el.classList.add('is-on');
      blk.style.clipPath = '';
      if (page === 'home') setAppReady(false);
      await waitReady();
      await cut('reveal');
      finish();
    };

    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a');
      const href = a?.getAttribute('href');
      if (!a || !href || !href.startsWith('#/') || (a.target && a.target !== '_self')) return;
      if (busy.current) { e.preventDefault(); e.stopPropagation(); return; }
      const to = parseHash(href).page, from = parseHash(window.location.hash).page;
      if (to === from || to === 'admin' || from === 'admin') return; // same page (or staff area): normal behaviour
      e.preventDefault();
      e.stopPropagation(); // the link's own handler would swap the route before the cut
      void go(href);
    };

    document.addEventListener('click', onClick, true);
    window.addEventListener('hashchange', onHash);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('hashchange', onHash);
    };
  }, []);

  return (
    <div ref={root} className="pt" aria-hidden="true">
      <div ref={black} className="pt__black" />
      <svg ref={svg} className="pt__scissors" width="1" height="1" overflow="visible">
        <defs>
          <linearGradient id="pt-metal" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f7f7f7" /><stop offset="0.4" stopColor="#a8a8a8" />
            <stop offset="0.55" stopColor="#ececec" /><stop offset="1" stopColor="#8d8d8d" />
          </linearGradient>
        </defs>
        {(['b', 'a'] as const).map((k) => (
          <g key={k} fill="url(#pt-metal)" stroke="#000" strokeWidth="1.2" strokeOpacity="0.5" strokeLinejoin="round">
            <polygon id={`blade-${k}`} />
            <polygon id={`shank-${k}`} />
            <path id={`ring-${k}`} fillRule="evenodd" />
          </g>
        ))}
        <circle r="8" fill="url(#pt-metal)" stroke="#000" strokeOpacity="0.55" strokeWidth="1.2" />
      </svg>
    </div>
  );
}
