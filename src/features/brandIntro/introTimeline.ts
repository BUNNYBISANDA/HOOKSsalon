/**
 * HOOK MENCLUB signature intro — the whole choreography as ONE pure function of time.
 *
 *   scene(t) → every shape of the scissors and of the logo at second `t`.
 *
 * Because nothing is stateful the dev panel can scrub, pause and slow it down freely, and
 * screenshots at exact timestamps are reproducible. All timings live in `T` below.
 *
 * Coordinate system: the stage viewBox is the official logo's own coordinate system
 * (HOOK-MENCLUB.svg, viewBox "105 677 1829 668") padded on every side, so the final shapes use the
 * original brand paths unchanged. SVG y points DOWN; angles are in degrees, 0° = pointing right and
 * positive = clockwise on screen.
 */

// ---------------------------------------------------------------- timings (seconds)
export const T = {
  arrive: [0, 0.6],            // A  scissors arrive and float
  snip: [0.6, 1.0],            // B  one precise snip (closes at snipClosed, then reopens)
  snipClosed: 0.78,
  rotate: [0.86, 1.3],         // B  assembly turns: rings side by side, blades pointing down
  rings: [1.2, 2.0],           // C  rings grow, separate and become the two O's
  shanks: [1.5, 2.0],          //    the connecting shanks retract
  pivotDrop: [1.25, 1.85],     //    blades + pivot make room under the growing O's
  h: [1.7, 2.4],               // D  H slides in from the left
  bladeB: [1.85, 2.5],         // D  blade → upper K stroke (leaves first)
  bladeA: [1.98, 2.68],        // D  blade → lower K stroke (follows)
  stem: [2.3, 2.75],           // D  K stem grows from the junction
  pivotMerge: [2.0, 2.7],      //    pivot travels into the K junction and disappears
  menClub: [2.55, 3.2],        // E  MEN from the left, CLUB from the right
  settled: 3.2,                //    every part is final → swap to the official paths
  holdEnd: 3.65,               // F  hold; the reveal waits here until the app is ready
  reveal: [3.65, 4.3],         // G  FLIP into the real header logo
} as const;
export const TOTAL = T.reveal[1];

// ---------------------------------------------------------------- stage + logo geometry
export const LOGO_BOX = { x: 105, y: 677, w: 1829, h: 668 };
const CX = LOGO_BOX.x + LOGO_BOX.w / 2;
const CY = LOGO_BOX.y + LOGO_BOX.h / 2;
export const STAGE = { w: 2600, h: 1500, x: CX - 1300, y: CY - 750 };

// Official double-O, split into its two rings. The path's two arcs share (1025.20,815.65)→(1025.20,1028.65).
const O_RX = 251.5, O_RY = 244.1, O_CY = (815.65 + 1028.65) / 2;
const O_DX = O_RX * Math.sqrt(1 - Math.pow(106.5 / O_RY, 2));
const RING_END = {
  B: { cx: 1025.2 - O_DX, cy: O_CY, rx: O_RX, ry: O_RY, hx: 798.53, hy: 922.94, hrx: 115.88, hry: 125.61 }, // left O
  A: { cx: 1025.2 + O_DX, cy: O_CY, rx: O_RX, ry: O_RY, hx: 1251.54, hy: 922.95, hrx: 116.06, hry: 125.65 }, // right O
};

// ---------------------------------------------------------------- scissors design (stage units)
const LR = 310;            // pivot → ring centre
const BLADE = 560;         // pivot → tip
const RING_R = 92, HOLE_R = 62;
const BLADE_LOCAL: P[] = [[-16, -34], [BLADE, -7], [BLADE, 7], [-16, 34]];
const PIVOT_R = 21;

type P = [number, number];
const D2R = Math.PI / 180;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const seg = (t: number, [a, b]: readonly [number, number] | readonly number[]) => clamp01((t - a) / ((b as number) - a));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const mix2 = (a: P, b: P, k: number): P => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
export const easeOut = (k: number) => 1 - Math.pow(1 - k, 3);
const easeOut4 = (k: number) => 1 - Math.pow(1 - k, 4);
const easeIn = (k: number) => k * k * k;
export const easeInOut = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const smooth = (k: number) => k * k * (3 - 2 * k);
const easeSine = (k: number) => 0.5 - 0.5 * Math.cos(Math.PI * k); // gentler peak speed than cubic: the long turn never whips

// ---------------------------------------------------------------- K arms (the two halves of the official chevron)
// K-chevron: "M1760.5 686.5 H1926 L1734 912.5 1933 1159.5 H1763 L1581 912.5 Z"
const ARM_UPPER = { base: [[1581, 912.5], [1734, 912.5]] as [P, P], tip: [[1760.5, 686.5], [1926, 686.5]] as [P, P] };
const ARM_LOWER = { base: [[1581, 912.5], [1734, 912.5]] as [P, P], tip: [[1763, 1159.5], [1933, 1159.5]] as [P, P] };

interface Frame2 { origin: P; ang: number; local: P[] }
function armFrame(a: { base: [P, P]; tip: [P, P] }): Frame2 {
  const bm = mix2(a.base[0], a.base[1], 0.5), tm = mix2(a.tip[0], a.tip[1], 0.5);
  const ang = Math.atan2(tm[1] - bm[1], tm[0] - bm[0]);
  const toLocal = (q: P): P => {
    const dx = q[0] - bm[0], dy = q[1] - bm[1];
    return [dx * Math.cos(-ang) - dy * Math.sin(-ang), dx * Math.sin(-ang) + dy * Math.cos(-ang)];
  };
  const [b0, b1] = [toLocal(a.base[0]), toLocal(a.base[1])].sort((p, q) => p[1] - q[1]);
  const [t0, t1] = [toLocal(a.tip[0]), toLocal(a.tip[1])].sort((p, q) => p[1] - q[1]);
  return { origin: bm, ang, local: [b0, t0, t1, b1] }; // same corner order as BLADE_LOCAL
}
const FRAME_UPPER = armFrame(ARM_UPPER);
const FRAME_LOWER = armFrame(ARM_LOWER);

const toWorld = (o: P, ang: number, p: P): P => [
  o[0] + p[0] * Math.cos(ang) - p[1] * Math.sin(ang),
  o[1] + p[0] * Math.sin(ang) + p[1] * Math.cos(ang),
];
const quad = (o: P, ang: number, local: P[]) => local.map((p) => toWorld(o, ang, p));
const bez = (a: P, q: P, b: P, k: number): P => {
  const i = 1 - k;
  return [i * i * a[0] + 2 * i * k * q[0] + k * k * b[0], i * i * a[1] + 2 * i * k * q[1] + k * k * b[1]];
};

// ---------------------------------------------------------------- the assembly (scissors body)
const PSI0 = -45, PSI1 = 90;                       // blades up-right → blades pointing down
const DELTA_OPEN = 16, DELTA_CLOSED = 2, DELTA_END = 24;
const C_VIEW: P = [CX, CY];
const P_A: P = [C_VIEW[0] - 125 * Math.cos(PSI0 * D2R), C_VIEW[1] - 125 * Math.sin(PSI0 * D2R)];
const P_2: P = [(RING_END.A.cx + RING_END.B.cx) / 2, O_CY + LR * Math.cos(DELTA_END * D2R)]; // rings land at O height
const DROP = 125;

function deltaAt(t: number) {
  if (t < T.snip[0]) return DELTA_OPEN;
  if (t < T.snipClosed) return lerp(DELTA_OPEN, DELTA_CLOSED, easeInOut(seg(t, [T.snip[0], T.snipClosed])));
  return lerp(DELTA_CLOSED, DELTA_END, easeInOut(seg(t, [T.snipClosed, T.snip[1]])));
}

function assembly(t: number) {
  const arrive = easeOut4(seg(t, T.arrive));
  const eRot = easeSine(seg(t, T.rotate));
  const psiDeg = lerp(PSI0, PSI1, eRot);
  const amp = smooth(seg(t, [0.2, 0.6])) * (1 - smooth(seg(t, [0.86, 1.3])));
  const floatY = Math.sin((t / 2.6) * Math.PI * 2) * 7 * amp;
  const floatPsi = Math.sin((t / 3.1) * Math.PI * 2) * 1.1 * amp;
  const u0: P = [Math.cos(PSI0 * D2R), Math.sin(PSI0 * D2R)];
  // arrives travelling along its own axis, from the lower left
  const start: P = [P_A[0] - u0[0] * 340 - 50, P_A[1] - u0[1] * 340 + 40];
  const base = mix2(start, P_A, arrive);
  const p0: P = mix2(base, P_2, eRot);
  p0[1] += floatY;
  const drop = DROP * easeInOut(seg(t, T.pivotDrop));
  return {
    psi: (psiDeg + floatPsi) * D2R,
    delta: deltaAt(t) * D2R,
    p0,                                  // pivot without the "make room" drop (rings are measured from this)
    pd: [p0[0], p0[1] + drop] as P,      // actual pivot
    alpha: smooth(seg(t, [0, 0.3])),
    scale: lerp(0.94, 1, easeOut(seg(t, T.arrive))),
  };
}

// ---------------------------------------------------------------- the frame
export interface RingFrame { cx: number; cy: number; rx: number; ry: number; hx: number; hy: number; hrx: number; hry: number; white: number }
export interface BladeFrame { pts: P[]; bevel: P[]; white: number; edge: number }
export interface ShankFrame { pts: P[]; visible: boolean }
export interface Frame {
  scissors: { alpha: number; scale: number; cx: number; cy: number };
  bladeA: BladeFrame; bladeB: BladeFrame;
  shankA: ShankFrame; shankB: ShankFrame;
  ringA: RingFrame; ringB: RingFrame;
  pivot: { x: number; y: number; r: number; white: number };
  sheen: number;
  hDx: number; menDx: number; clubDx: number;
  stem: { y0: number; y1: number };
  official: boolean;
  colour: number; // 0 = white logo, 1 = black logo (handover onto the white header)
}

function ringFrame(half: 'A' | 'B', t: number, a: ReturnType<typeof assembly>): RingFrame {
  const s = half === 'A' ? 1 : -1;
  const theta = a.psi + s * a.delta + Math.PI;                       // ring sits opposite its blade
  const asm: P = [a.p0[0] + LR * Math.cos(theta), a.p0[1] + LR * Math.sin(theta)];
  const end = RING_END[half];
  const eMove = easeInOut(seg(t, T.rings));
  const eSize = easeInOut(seg(t, [T.rings[0] + 0.05, T.rings[1]]));
  const c = mix2(asm, [end.cx, end.cy], eMove);
  const hole = mix2(c, [end.hx, end.hy], eSize);
  return {
    cx: c[0], cy: c[1],
    rx: lerp(RING_R, end.rx, eSize), ry: lerp(RING_R, end.ry, eSize),
    hx: hole[0], hy: hole[1],
    hrx: lerp(HOLE_R, end.hrx, eSize), hry: lerp(HOLE_R, end.hry, eSize),
    white: easeInOut(seg(t, [1.5, 2.0])),
  };
}

function shankFrame(ring: RingFrame, a: ReturnType<typeof assembly>, t: number): ShankFrame {
  // runs from the pivot to the rim of the ring facing it (never into the finger hole)
  const dx = ring.cx - a.pd[0], dy = ring.cy - a.pd[1], len0 = Math.hypot(dx, dy) || 1;
  const ux = dx / len0, uy = dy / len0;
  const end: P = [ring.cx - ux * ring.rx * 0.96, ring.cy - uy * ring.ry * 0.96];
  const k = easeIn(seg(t, T.shanks));
  const s = mix2(a.pd, end, k);
  const len = Math.hypot(end[0] - s[0], end[1] - s[1]);
  const nx = -uy, ny = ux;
  const w = 1 - seg(t, [1.55, 2.0]);
  const ws = 19 * w, wr = 26 * w;
  return {
    visible: w > 0.01 && len > 4,
    pts: [[s[0] + nx * ws, s[1] + ny * ws], [end[0] + nx * wr, end[1] + ny * wr], [end[0] - nx * wr, end[1] - ny * wr], [s[0] - nx * ws, s[1] - ny * ws]],
  };
}

interface BladeSpec { s: 1 | -1; frame: Frame2; window: readonly [number, number]; ctrl: P }
const SPEC_A: BladeSpec = { s: 1, frame: FRAME_LOWER, window: T.bladeA, ctrl: [1560, 1560] };   // → lower stroke
const SPEC_B: BladeSpec = { s: -1, frame: FRAME_UPPER, window: T.bladeB, ctrl: [1780, 1640] };  // → upper stroke

function bladeFrame(spec: BladeSpec, t: number): BladeFrame {
  const tt = Math.min(t, spec.window[0]);               // the pose it had when it let go
  const a = assembly(tt);
  const theta0 = a.psi + spec.s * a.delta;
  const k = seg(t, spec.window);
  let o: P = a.pd, ang = theta0, local = BLADE_LOCAL, white = 0;
  if (k > 0) {
    const ep = easeSine(k), er = easeSine(k), es = easeInOut(seg(k, [0.2, 1]));
    o = bez(a.pd, spec.ctrl, spec.frame.origin, ep);
    ang = lerp(theta0, spec.frame.ang, er);
    local = BLADE_LOCAL.map((p, i) => mix2(p, spec.frame.local[i], es));
    white = easeInOut(seg(k, [0.3, 1]));
  } else {
    o = [a.pd[0], a.pd[1]];
    ang = theta0;
  }
  const pts = quad(o, ang, local) as P[];
  // bevel along the cutting edge (joined to the same four corners, so it morphs with the blade)
  const bevel: P[] = [pts[0], pts[1], mix2(pts[1], pts[2], 0.45), mix2(pts[0], pts[3], 0.45)];
  return { pts, bevel, white: Math.max(white, easeInOut(seg(t, [spec.window[0], spec.window[1]]))), edge: 1 - white };
}

const JUNCTION: P = [1566, 911.5];

export function scene(tRaw: number): Frame {
  const t = Math.max(0, tRaw);
  const a = assembly(t);
  const ringA = ringFrame('A', t, a), ringB = ringFrame('B', t, a);
  const bladeA = bladeFrame(SPEC_A, t), bladeB = bladeFrame(SPEC_B, t);

  const kp = seg(t, T.pivotMerge);
  const pivotPos = kp > 0 ? bez(a.pd, [1600, 1450], JUNCTION, easeInOut(kp)) : a.pd;
  const eH = easeOut4(seg(t, T.h));
  const eMc = easeOut(seg(t, T.menClub));
  const eStem = easeInOut(seg(t, T.stem));

  return {
    scissors: { alpha: a.alpha, scale: a.scale, cx: a.p0[0], cy: a.p0[1] },
    bladeA, bladeB,
    shankA: shankFrame(ringA, a, t), shankB: shankFrame(ringB, a, t),
    ringA, ringB,
    pivot: { x: pivotPos[0], y: pivotPos[1], r: PIVOT_R * (1 - easeInOut(seg(t, [2.25, 2.72]))), white: easeInOut(seg(t, [2.2, 2.7])) },
    sheen: easeInOut(seg(t, [0.05, 0.95])) * 1.4 - 0.2,
    hDx: -470 * (1 - eH),
    menDx: -720 * (1 - eMc),
    clubDx: 960 * (1 - eMc),
    stem: { y0: JUNCTION[1] - 232 * eStem, y1: JUNCTION[1] + 252 * eStem },
    official: t >= T.settled,
    colour: easeInOut(seg(t, [T.reveal[0] + 0.3, T.reveal[0] + 0.62])),
  };
}

/** Stages used by the dev panel (and by the QA screenshots). */
export const STAGES: { label: string; t: number }[] = [
  { label: 'Floating', t: 0.4 }, { label: 'Snip', t: 0.9 }, { label: 'Vertical', t: 1.2 },
  { label: 'Rings → OO', t: 1.7 }, { label: 'Blades → K', t: 2.1 }, { label: 'HOOK', t: 2.6 },
  { label: 'MENCLUB', t: 3.1 }, { label: 'Logo', t: 3.5 }, { label: 'Handover', t: 4.3 },
];

export const pointsAttr = (pts: P[]) => pts.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(' ');

/** Two ellipses as one even-odd path (outer ring minus hole) — the shape of a finger ring and of an O. */
export function ringPath(r: RingFrame) {
  const el = (cx: number, cy: number, rx: number, ry: number) =>
    `M${(cx - rx).toFixed(2)} ${cy.toFixed(2)}a${rx.toFixed(2)} ${ry.toFixed(2)} 0 1 0 ${(2 * rx).toFixed(2)} 0a${rx.toFixed(2)} ${ry.toFixed(2)} 0 1 0 ${(-2 * rx).toFixed(2)} 0Z`;
  return el(r.cx, r.cy, r.rx, r.ry) + el(r.hx, r.hy, r.hrx, r.hry);
}
