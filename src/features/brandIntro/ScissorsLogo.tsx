import { forwardRef, useImperativeHandle, useMemo, useRef } from 'react';
import logoSvg from '../../../HOOK-MENCLUB.svg?raw';
import { LOGO_BOX, STAGE, T, pointsAttr, ringPath, scene } from './introTimeline';
import type { BladeFrame, Frame, RingFrame, ShankFrame } from './introTimeline';

/** The official brand paths, read straight from HOOK-MENCLUB.svg so the finished logo is the real artwork. */
function readLogoPaths(): Record<string, string> {
  const doc = new DOMParser().parseFromString(logoSvg, 'image/svg+xml');
  const out: Record<string, string> = {};
  doc.querySelectorAll('path').forEach((p) => { if (p.id) out[p.id] = p.getAttribute('d') ?? ''; });
  return out;
}

export interface ScissorsLogoHandle {
  render(frame: Frame): void;
  svg(): SVGSVGElement | null;
}

type Refs = Record<string, SVGElement | null>;

/**
 * Pure SVG, no state: the timeline calls `render(frame)` and the attributes are written straight to the
 * DOM. Layer order (back → front): K stem, H, MEN, CLUB, official chevron, blades, shanks, rings, pivot.
 */
export const ScissorsLogo = forwardRef<ScissorsLogoHandle>(function ScissorsLogo(_, ref) {
  const els = useRef<Refs>({});
  const root = useRef<SVGSVGElement>(null);
  const set = (k: string) => (el: SVGElement | null) => { els.current[k] = el; };
  const d = useMemo(readLogoPaths, []);
  const letters = (ids: string[]) => ids.map((id) => <path key={id} d={d[id]} />);

  useImperativeHandle(ref, () => ({
    svg: () => root.current,
    render(f: Frame) {
      const e = els.current;
      const a = (k: string, name: string, v: string | number) => e[k]?.setAttribute(name, String(v));
      const show = (k: string, on: boolean) => { const n = e[k]; if (n) n.style.display = on ? '' : 'none'; };

      root.current!.style.color = `rgb(${Math.round(255 * (1 - f.colour))},${Math.round(255 * (1 - f.colour))},${Math.round(255 * (1 - f.colour))})`;

      // scissors group: fade + settle scale about the pivot
      const sc = f.scissors;
      a('scis', 'transform', `translate(${sc.cx} ${sc.cy}) scale(${sc.scale}) translate(${-sc.cx} ${-sc.cy})`);
      a('scis', 'opacity', sc.alpha);
      show('scis', !f.official);

      const blade = (k: 'A' | 'B', b: BladeFrame) => {
        a(`blade${k}`, 'points', pointsAttr(b.pts));
        a(`blade${k}w`, 'points', pointsAttr(b.pts));
        a(`blade${k}w`, 'opacity', b.white);
        a(`blade${k}b`, 'points', pointsAttr(b.bevel));
        a(`blade${k}b`, 'opacity', 0.55 * b.edge);
        a(`blade${k}s`, 'points', pointsAttr(b.pts));
        a(`blade${k}`, 'stroke-opacity', 0.55 * b.edge);
      };
      blade('A', f.bladeA); blade('B', f.bladeB);

      const shank = (k: 'A' | 'B', s: ShankFrame) => {
        show(`shank${k}`, s.visible);
        if (s.visible) a(`shank${k}`, 'points', pointsAttr(s.pts));
      };
      shank('A', f.shankA); shank('B', f.shankB);

      const ring = (k: 'A' | 'B', r: RingFrame) => {
        const path = ringPath(r);
        a(`ring${k}`, 'd', path);
        a(`ring${k}w`, 'd', path);
        a(`ring${k}w`, 'opacity', r.white);
        a(`ring${k}`, 'stroke-opacity', 0.5 * (1 - r.white));
      };
      ring('A', f.ringA); ring('B', f.ringB);

      const pv = f.pivot;
      for (const k of ['pivot', 'pivotw']) { a(k, 'cx', pv.x); a(k, 'cy', pv.y); a(k, 'r', Math.max(0, pv.r)); }
      a('pivotw', 'opacity', pv.white);
      show('pivot', pv.r > 0.2);
      show('pivotw', pv.r > 0.2);
      a('pivotdot', 'cx', pv.x - pv.r * 0.28); a('pivotdot', 'cy', pv.y - pv.r * 0.3); a('pivotdot', 'r', Math.max(0, pv.r * 0.26));

      // metallic sheen sweeping across the blades
      const s = f.sheen, w = 0.16;
      const c = (v: number) => Math.min(1, Math.max(0, v));
      a('sheen0', 'offset', c(s - w)); a('sheen1', 'offset', c(s)); a('sheen2', 'offset', c(s + w));

      // the logo
      a('hg', 'transform', `translate(${f.hDx} 0)`);
      a('meng', 'transform', `translate(${f.menDx} 0)`);
      a('clubg', 'transform', `translate(${f.clubDx} 0)`);
      a('stemclip', 'y', f.stem.y0); a('stemclip', 'height', Math.max(0, f.stem.y1 - f.stem.y0));
      a('chevron', 'opacity', f.official ? 1 : 0);
      a('oo', 'opacity', f.official ? 1 : 0);
    },
  }), []);

  return (
    <svg
      ref={root}
      className="bi-svg"
      viewBox={`${STAGE.x} ${STAGE.y} ${STAGE.w} ${STAGE.h}`}
      role="img"
      aria-label="HOOK MENCLUB"
      focusable="false"
    >
      <defs>
        <linearGradient id="bi-metal" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f7f7f7" />
          <stop offset="0.34" stopColor="#a8a8a8" />
          <stop offset="0.52" stopColor="#ececec" />
          <stop offset="0.76" stopColor="#8d8d8d" />
          <stop offset="1" stopColor="#d6d6d6" />
        </linearGradient>
        <linearGradient id="bi-sheen" x1="0" y1="0" x2="1" y2="0">
          <stop ref={set('sheen0') as never} offset="0" stopColor="#fff" stopOpacity="0" />
          <stop ref={set('sheen1') as never} offset="0.1" stopColor="#fff" stopOpacity="0.85" />
          <stop ref={set('sheen2') as never} offset="0.2" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <clipPath id="bi-h"><rect x="104" y="660" width="446" height="700" /></clipPath>
        <clipPath id="bi-men"><rect x="104" y="1240" width="900" height="130" /></clipPath>
        <clipPath id="bi-club"><rect x="900" y="1240" width="1036" height="130" /></clipPath>
        <clipPath id="bi-stem"><rect ref={set('stemclip')} x="1500" y="911" width="160" height="0" /></clipPath>
      </defs>

      {/* ---- the finished logo, built from the official paths ---- */}
      <g fill="currentColor" fillRule="evenodd">
        <g clipPath="url(#bi-stem)"><path d={d['K-stem']} /></g>
        <g clipPath="url(#bi-h)"><g ref={set('hg')}>{letters(['H-left', 'H-right'])}</g></g>
        <g clipPath="url(#bi-men)"><g ref={set('meng')}>{letters(['letter-M', 'letter-E', 'letter-N'])}</g></g>
        <g clipPath="url(#bi-club)"><g ref={set('clubg')}>{letters(['letter-C', 'letter-L', 'letter-U', 'letter-B'])}</g></g>
        <path ref={set('chevron')} d={d['K-chevron']} opacity="0" />
        <path ref={set('oo')} d={d['double-O']} opacity="0" />
      </g>

      {/* ---- the scissors ---- */}
      <g ref={set('scis')} strokeLinejoin="round">
        {/* blade B (becomes the upper stroke of K) */}
        <polygon ref={set('bladeB')} fill="url(#bi-metal)" stroke="#000" strokeWidth="2.5" />
        <polygon ref={set('bladeBb')} fill="#fff" />
        <polygon ref={set('bladeBs')} fill="url(#bi-sheen)" />
        <polygon ref={set('bladeBw')} fill="currentColor" opacity="0" />
        {/* blade A (becomes the lower stroke of K) */}
        <polygon ref={set('bladeA')} fill="url(#bi-metal)" stroke="#000" strokeWidth="2.5" />
        <polygon ref={set('bladeAb')} fill="#fff" />
        <polygon ref={set('bladeAs')} fill="url(#bi-sheen)" />
        <polygon ref={set('bladeAw')} fill="currentColor" opacity="0" />
        {/* shanks */}
        <polygon ref={set('shankB')} fill="url(#bi-metal)" stroke="#000" strokeOpacity="0.4" strokeWidth="2" />
        <polygon ref={set('shankA')} fill="url(#bi-metal)" stroke="#000" strokeOpacity="0.4" strokeWidth="2" />
        {/* finger rings → the two O's */}
        <path ref={set('ringB')} fill="url(#bi-metal)" fillRule="evenodd" stroke="#000" strokeWidth="3" />
        <path ref={set('ringBw')} fill="currentColor" fillRule="evenodd" opacity="0" />
        <path ref={set('ringA')} fill="url(#bi-metal)" fillRule="evenodd" stroke="#000" strokeWidth="3" />
        <path ref={set('ringAw')} fill="currentColor" fillRule="evenodd" opacity="0" />
        {/* pivot screw */}
        <circle ref={set('pivot')} fill="url(#bi-metal)" stroke="#000" strokeOpacity="0.6" strokeWidth="3" />
        <circle ref={set('pivotw')} fill="currentColor" opacity="0" />
        <circle ref={set('pivotdot')} fill="#fff" opacity="0.7" />
      </g>
    </svg>
  );
});

/** Where the finished logo sits inside the stage, as a fraction of the stage box (for the FLIP handover). */
export const LOGO_IN_STAGE = {
  x: (LOGO_BOX.x - STAGE.x) / STAGE.w,
  y: (LOGO_BOX.y - STAGE.y) / STAGE.h,
  w: LOGO_BOX.w / STAGE.w,
  h: LOGO_BOX.h / STAGE.h,
};

/** Independent compositor layers keep cutting while WebGL compiles on the main thread.
 * Both halves use the exact pose at the beginning of the logo's final snip. */
export function LoadingScissors() {
  const pose = scene(T.snip[0]);
  const { x, y, r } = pose.pivot;
  const origin = (x - STAGE.x) / STAGE.w * 100 + '% ' + (y - STAGE.y) / STAGE.h * 100 + '%';
  return (
    <div className="bi__cut" aria-hidden="true">
      {(['B', 'A'] as const).map(side => (
        <div key={side} className="bi__half" style={{ transformOrigin: origin }}>
          <svg viewBox={[STAGE.x, STAGE.y, STAGE.w, STAGE.h].join(' ')} fill="url(#bi-metal)" strokeLinejoin="round">
            <polygon points={pointsAttr(pose[`blade${side}`].pts)} stroke="#000" strokeOpacity=".55" strokeWidth="2.5" />
            <polygon points={pointsAttr(pose[`blade${side}`].bevel)} fill="white" opacity=".55" />
            <polygon points={pointsAttr(pose[`shank${side}`].pts)} stroke="#000" strokeOpacity=".4" strokeWidth="2" />
            <path d={ringPath(pose[`ring${side}`])} fillRule="evenodd" stroke="#000" strokeOpacity=".5" strokeWidth="3" />
            {side === 'A' && <>
              <circle cx={x} cy={y} r={r} stroke="black" strokeOpacity=".6" strokeWidth="3" />
              <circle cx={x-r*.28} cy={y-r*.3} r={r*.26} fill="white" opacity=".7" />
            </>}
          </svg>
        </div>
      ))}
    </div>
  );
}
