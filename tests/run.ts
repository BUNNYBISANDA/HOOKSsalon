/* Rules tests. Run: npm test  (tsx scripts/test.ts) */
import assert from 'node:assert/strict';

// In-memory localStorage so the real localStorage repo can run under Node.
const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() {
    return store.size;
  },
};

const { createLocalRepo } = await import('@/services/data/localRepo');
const { BookingError } = await import('@/services/data/repo');
const A = await import('@/shared/lib/availability');
const { bangkokNow, instantMs, addDays } = await import('@/shared/lib/time');
const { isValidThaiPhone, normalizePhone } = await import('@/shared/lib/phone');

let passed = 0;
async function test(name: string, fn: () => void | Promise<void>) {
  store.clear();
  try {
    await fn();
    passed++;
    console.log(`  ok   ${name}`);
  } catch (e) {
    console.error(`  FAIL ${name}`);
    console.error(e);
    process.exitCode = 1;
  }
}

const now = bangkokNow();
const future = addDays(now.date, 3);
const base = { date: future, customerName: 'Test', phone: '0990592205', source: 'web' as const };
const T = (h: number, m = 0) => h * 60 + m;

async function rejects(p: Promise<unknown>, code: string) {
  await assert.rejects(p, (e: unknown) => e instanceof BookingError && e.code === code);
}

console.log('Hook Menclub rules');

await test('two bookings cannot overlap on the same chair', async () => {
  const repo = createLocalRepo();
  await repo.createBooking({ ...base, serviceId: 'cut-wash', startMin: T(12), stationId: 2 }); // 12:00-13:00
  await rejects(repo.createBooking({ ...base, serviceId: 'cut', startMin: T(12, 30), stationId: 2 }), 'SLOT_TAKEN');
  await rejects(repo.createBooking({ ...base, serviceId: 'cut', startMin: T(12), stationId: 2 }), 'SLOT_TAKEN');
  await rejects(repo.createBooking({ ...base, serviceId: 'cut-wash', startMin: T(11, 30), stationId: 2 }), 'SLOT_TAKEN'); // 11:30-12:30
  // Back-to-back is fine, and other chairs are independent
  await repo.createBooking({ ...base, serviceId: 'cut', startMin: T(13), stationId: 2 });
  await repo.createBooking({ ...base, serviceId: 'cut', startMin: T(12), stationId: 3 });
  assert.equal((await repo.listBookings(future)).length, 3);
});

await test('concurrent requests for the same chair: exactly one wins', async () => {
  const repo = createLocalRepo();
  const results = await Promise.allSettled(
    [1, 2, 3, 4, 5].map(() => repo.createBooking({ ...base, serviceId: 'cut', startMin: T(15), stationId: 1 })),
  );
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
});

await test('a cancelled booking frees the chair', async () => {
  const repo = createLocalRepo();
  const b = await repo.createBooking({ ...base, serviceId: 'cut', startMin: T(11), stationId: 1 });
  await repo.setStatus(b.id, 'cancelled');
  await repo.createBooking({ ...base, serviceId: 'cut', startMin: T(11), stationId: 1 });
});

await test('"any available" assigns a free chair (fewest bookings that day)', async () => {
  const repo = createLocalRepo();
  // Chair 1 has 2 bookings, chair 2 has 1, chairs 3 and 4 have none (but 3 is busy at 14:00)
  await repo.createBooking({ ...base, serviceId: 'cut', startMin: T(10, 30), stationId: 1 });
  await repo.createBooking({ ...base, serviceId: 'cut', startMin: T(11), stationId: 1 });
  await repo.createBooking({ ...base, serviceId: 'cut', startMin: T(10, 30), stationId: 2 });
  const a = await repo.createBooking({ ...base, serviceId: 'cut', startMin: T(14), stationId: null });
  assert.equal(a.stationId, 3, 'empty day-count chair, lowest number first');
  const b = await repo.createBooking({ ...base, serviceId: 'cut', startMin: T(14), stationId: null });
  assert.equal(b.stationId, 4, 'chair 3 is busy at 14:00 so chair 4');
  // Fill every chair at 16:00, then "any" must fail instead of double-booking
  for (const s of [1, 2, 3, 4]) await repo.createBooking({ ...base, serviceId: 'cut', startMin: T(16), stationId: s });
  await rejects(repo.createBooking({ ...base, serviceId: 'cut', startMin: T(16), stationId: null }), 'SLOT_TAKEN');
  // Pure function agrees
  const busy = await repo.getBusy(future);
  assert.equal(A.pickAnyStation(busy, T(16), T(16, 30)), null);
  assert.ok([...A.freeStations(busy, T(12), T(12, 30))].length === 4);
});

await test('a perm cannot start so late that it runs past 19:30', async () => {
  const repo = createLocalRepo();
  const cfg = await repo.getConfig();
  const perm = cfg.services.find((s) => s.id === 'perm-curly')!;
  assert.equal(perm.durationMin, 150);
  const lastStart = A.CLOSE_MIN - perm.durationMin; // 17:00
  assert.equal(lastStart, T(17));
  await repo.createBooking({ ...base, serviceId: 'perm-curly', startMin: lastStart, stationId: 1 }); // ends exactly 19:30
  await rejects(repo.createBooking({ ...base, serviceId: 'perm-curly', startMin: T(17, 30), stationId: 2 }), 'AFTER_HOURS');
  await rejects(repo.createBooking({ ...base, serviceId: 'perm-curly', startMin: T(19), stationId: null }), 'AFTER_HOURS');
  const open = A.slotStarts().filter(
    (s) => A.slotState({ date: future, startMin: s, durationMin: 150, stationId: null, busy: [], now }) === 'ok',
  );
  assert.equal(open[open.length - 1], T(17));
  assert.equal(
    A.slotState({ date: future, startMin: T(17, 30), durationMin: 150, stationId: null, busy: [], now }),
    'closed',
  );
  // A 30-min cut may still start at 19:00
  assert.equal(A.slotState({ date: future, startMin: T(19), durationMin: 30, stationId: null, busy: [], now }), 'ok');
});

await test('past times are disabled today (and every earlier day)', async () => {
  const fixed = bangkokNow(instantMs('2030-06-15', T(14, 10))); // 14:10 Bangkok
  assert.equal(fixed.date, '2030-06-15');
  assert.equal(fixed.minutes, T(14, 10));
  const q = (date: string, startMin: number) =>
    A.slotState({ date, startMin, durationMin: 30, stationId: null, busy: [], now: fixed });
  assert.equal(q('2030-06-15', T(10, 30)), 'past');
  assert.equal(q('2030-06-15', T(14)), 'past');
  assert.equal(q('2030-06-15', T(14, 30)), 'ok');
  assert.equal(q('2030-06-14', T(18)), 'past');
  assert.equal(q('2030-06-16', T(10, 30)), 'ok');
  // The data layer enforces it too (re-check at confirmation time) but staff may seat a walk-in
  const repo = createLocalRepo();
  const walkIn = await repo.createBooking({
    ...base, date: '2020-01-01', serviceId: 'cut', startMin: T(11), stationId: 1, phone: '', staff: true, source: 'walk-in',
  });
  assert.equal(walkIn.date, '2020-01-01');
  await rejects(repo.createBooking({ ...base, date: '2020-01-01', serviceId: 'cut', startMin: T(12), stationId: 1 }), 'PAST');
});

await test('Bangkok timezone: 17:30 UTC is already the next day in Bangkok', () => {
  const n = bangkokNow(Date.UTC(2030, 0, 1, 17, 30));
  assert.equal(n.date, '2030-01-02');
  assert.equal(n.minutes, 0 * 60 + 30);
});

await test('Thai phone validation', () => {
  for (const ok of ['099 059 2205', '0990592205', '+66 99 059 2205', '66990592205', '02-123-4567', '081-234-5678'])
    assert.ok(isValidThaiPhone(ok), ok);
  for (const bad of ['', '12345', '0590592205', '099059220', '09905922055', 'abcdefghij', '+1 202 555 0100'])
    assert.ok(!isValidThaiPhone(bad), bad);
  assert.equal(normalizePhone('+66 99-059-2205'), '0990592205');
});

await test('slot grid is 10:30 … 19:00 every 30 minutes', () => {
  const s = A.slotStarts();
  assert.equal(s[0], T(10, 30));
  assert.equal(s[s.length - 1], T(19));
  assert.equal(s.length, 18);
});

await test('reminders: 24h and 2h windows, sent once, never after start', async () => {
  const { dueReminders } = await import('@/services/automation/reminders');
  const repo = createLocalRepo();
  const b = await repo.createBooking({ ...base, serviceId: 'cut', startMin: T(15), stationId: 1 });
  const start = instantMs(b.date, b.startMin);
  const H = 3600_000;
  assert.equal(dueReminders([b], start - 25 * H).length, 0);
  assert.equal(dueReminders([b], start - 23 * H)[0].kind, '24h');
  assert.equal(dueReminders([{ ...b, remindersSent: ['24h'] }], start - 3 * H).length, 0);
  assert.equal(dueReminders([{ ...b, remindersSent: ['24h'] }], start - 1 * H)[0].kind, '2h');
  assert.equal(dueReminders([b], start - 1 * H)[0].kind, '2h'); // booked late: only the nearest reminder
  assert.equal(dueReminders([{ ...b, remindersSent: ['24h', '2h'] }], start - 1 * H).length, 0);
  assert.equal(dueReminders([b], start + 1).length, 0);
  assert.equal(dueReminders([{ ...b, status: 'cancelled' }], start - H).length, 0);
});

// ---------- 3D walkthrough: camera motion & timeline ----------
const CP = await import('./helpers/cameraPath');
const TL = await import('@/features/experience/config/sceneTimeline');
const { catalogueLayout } = await import('@/features/experience/config/catalogueLayout');

await test('walkthrough layout: a snapped desktop window keeps the chair alongside both menu columns', () => {
  for (const width of [860, 945, 1024, 1366, 1905]) {
    const { stacked, space } = catalogueLayout(width);
    assert.equal(stacked, false);
    const menu = width * .97 - space;
    assert.ok(space >= 290 && menu >= 540 && menu <= 1120);
  }
  assert.deepEqual(catalogueLayout(390), { stacked: true, space: 390 });
});

for (const portrait of [false, true]) {
  const label = portrait ? 'portrait' : 'desktop';
  const pts = CP.samplePath(portrait);
  await test(`walkthrough camera (${label}): responds immediately and keeps moving until the chair`, () => {
    assert.ok(pts[1].distanceTo(pts[0]) > 0);
    const step = Math.round(CP.N * .02);
    for (let i = step; i < TL.MENU_VIEW * CP.N; i += step)
      assert.ok(pts[i].distanceTo(pts[i - step]) > .0001, `camera stalled at ${i / CP.N}`);
  });
  await test(`walkthrough camera (${label}): no sudden acceleration between keys`, () => {
    const j = CP.worstSpeedJump(pts);
    assert.ok(j.ratio < 1.35, `speed jumps ${j.ratio.toFixed(2)}x at p=${j.p.toFixed(3)}`);
  });
  await test(`walkthrough camera (${label}): keeps >= 0.3 m clear of walls, door and furniture`, () => {
    const c = CP.clearance(pts);
    assert.ok(c.d >= 0.3, `${c.d.toFixed(2)} m from ${c.what} at p=${c.p.toFixed(3)}`);
  });
  await test(`walkthrough camera (${label}): door is fully open before the camera reaches it`, () => {
    const d = CP.doorWhenReached(pts, 0.6);
    assert.ok(d.open >= 0.99, `door only ${(d.open * 100).toFixed(0)}% open at p=${d.p.toFixed(3)}`);
  });
  await test(`walkthrough camera (${label}): the automatic finish starts just inside the entrance`, () => {
    const z = pts[Math.round(TL.SHOP_ENTRY * CP.N)].z;
    assert.ok(z <= 0 && z > -.1, 'handoff must happen within 10 cm of the doorway');
  });
  await test(`walkthrough camera (${label}): camera stops when the menu opens`, () => {
    const a = pts[Math.round(TL.MENU_VIEW * CP.N)], b = pts[CP.N];
    assert.ok(a.distanceTo(b) < 1e-6);
  });
  await test(`walkthrough camera (${label}): stays near the first stations through the final hold`, () => {
    assert.ok(pts.every(p => p.z >= -5), 'camera travels too far down the shop');
    const service = pts[Math.round(TL.MENU_VIEW * CP.N)];
    assert.ok(pts.slice(Math.round(TL.MENU_VIEW * CP.N)).every(p => p.distanceTo(service) < 1e-6));
  });
}

await test('storefront door sweep clears blade, cactus and planter envelopes', async () => {
  const { STOREFRONT, BLADE_SIGN, ENTRANCE_CACTUS, DOOR_HINGE_Z, DOOR_ENVELOPE, TROUGH_CENTER, TROUGH_WIDTH } = await import('@/features/experience/world/storefrontLayout');
  type P = [number, number];
  const bounds = [
    { name: 'blade sign', x: [BLADE_SIGN.x - BLADE_SIGN.width / 2, BLADE_SIGN.x + BLADE_SIGN.width / 2], z: [BLADE_SIGN.z - BLADE_SIGN.depth / 2, BLADE_SIGN.z + BLADE_SIGN.depth / 2] },
    { name: 'cactus', x: [ENTRANCE_CACTUS.x - ENTRANCE_CACTUS.radius, ENTRANCE_CACTUS.x + ENTRANCE_CACTUS.radius], z: [ENTRANCE_CACTUS.z - ENTRANCE_CACTUS.radius, ENTRANCE_CACTUS.z + ENTRANCE_CACTUS.radius] },
    { name: 'planter', x: [TROUGH_CENTER - TROUGH_WIDTH / 2, TROUGH_CENTER + TROUGH_WIDTH / 2], z: [0.11, 0.53] },
  ];
  const project = (points: P[], axis: P) => points.map(p => p[0] * axis[0] + p[1] * axis[1]);
  for (let step = 0; step <= 400; step++) {
    const angle = TL.DOOR.angle * step / 400;
    const c = Math.cos(angle), s = Math.sin(angle);
    const leaf: P[] = [[0, -DOOR_ENVELOPE.halfThickness], [0, DOOR_ENVELOPE.halfThickness], [DOOR_ENVELOPE.width, -DOOR_ENVELOPE.halfThickness], [DOOR_ENVELOPE.width, DOOR_ENVELOPE.halfThickness]].map(([x, z]) => [STOREFRONT.left + c * x + s * z, DOOR_HINGE_Z - s * x + c * z]);
    for (const obstacle of bounds) {
      const rect: P[] = [[obstacle.x[0], obstacle.z[0]], [obstacle.x[0], obstacle.z[1]], [obstacle.x[1], obstacle.z[0]], [obstacle.x[1], obstacle.z[1]]];
      const axes: P[] = [[1, 0], [0, 1], [c, -s], [s, c]];
      const separated = axes.some(axis => {
        const a = project(leaf, axis), b = project(rect, axis);
        return Math.max(...a) <= Math.min(...b) || Math.max(...b) <= Math.min(...a);
      });
      assert.ok(separated, `${obstacle.name} overlaps door at ${angle.toFixed(3)} rad`);
    }
  }
});

await test('walkthrough: the doorway glide inherits speed, never overshoots and comes to rest', () => {
  for (const from of [TL.SHOP_ENTRY, .51, .64]) {
    for (const speed of [0, .07, .32, .8, 2.5]) {
      const at = (ms: number) => TL.seatLanding(ms, from, speed);
      assert.equal(at(0), from);
      assert.ok(Math.abs((at(.01) - from) * 100000 - speed) < .001);
      let prev = from;
      for (let ms = 5; ms <= 1500; ms += 5) {
        const p = at(ms);
        assert.ok(p >= prev && p <= TL.MENU_VIEW);
        if (p === TL.MENU_VIEW && prev < p) assert.ok(p - prev < .00001);
        prev = p;
      }
      assert.equal(prev, TL.MENU_VIEW);
    }
  }
});

await test('walkthrough: the tour brakes smoothly into the menu from any exterior start', () => {
  for (const from of [0, 0.25, 0.479]) {
    const duration = 5500 * (1 - from / TL.MENU_VIEW);
    const at = (ms: number) => TL.menuTourProgress(ms, from);
    const t = (duration - 320) / duration;
    assert.equal(at(duration - 320), from + (TL.MENU_VIEW - from) * t * t * (2 - t));
    let step = Infinity;
    for (let ms = -300; ms <= 320; ms += 20) {
      const delta = at(duration + ms) - at(duration + ms - 20);
      assert.ok(delta > 0 && delta < step);
      step = delta;
    }
    assert.ok(step < 0.000005);
    assert.equal(at(duration + 320), TL.MENU_VIEW);
    assert.equal(at(duration + 500), TL.MENU_VIEW);
  }
});

await test('walkthrough: the menu stays visible until the stage scrolls away', () => {
  for (const [name, range] of Object.entries(TL.OVERLAYS)) {
    if (name === 'catalogue') continue;
    assert.ok(range[3] <= TL.LIGHT_BLEND.end, `${name} must be gone before the camera is inside`);
  }
  const cat = TL.OVERLAYS.catalogue;
  assert.ok(cat[0] >= TL.LIGHT_BLEND.end, 'catalogue starts once the camera is through the door');
  const turn = (p: number) => TL.ramp(p, TL.MENU_CHAIR.start, TL.MENU_CHAIR.end);
  assert.ok(turn(TL.DOOR.end) > 0 && turn(TL.DOOR.end) < 0.1, 'chair begins gently as door opens');
  assert.ok(turn(TL.LIGHT_BLEND.end) > 0.4, 'chair is already turning on entry');
  assert.ok(TL.MENU_CHAIR.end <= cat[1], 'chair faces the visitor by the menu stop');
  assert.equal(cat[1], TL.MENU_VIEW);
  assert.equal(TL.fade(1, cat), 1);
  assert.ok(TL.SCENES.every(scene => scene.at <= TL.MENU_VIEW));
  assert.equal(TL.fade(TL.MENU_VIEW, TL.OVERLAYS.intro), 0);
});


// ───────────── sign-in, account and email ─────────────
const { safeNext, loginHash, parseHash } = await import('@/app/router');
const { cleanCode, isProfileComplete, isValidEmail, toE164, fromE164 } = await import('@/services/auth/types');
const { createDemoAuth, DEMO_CODE } = await import('@/services/auth/demoAuth');
const { AuthError } = await import('@/services/auth/types');
const E = await import('@/services/automation/emailTemplates');
const { generated } = await import('../scripts/sync-functions');
const { readFileSync } = await import('node:fs');
const { errorCode } = await import('@/services/data/supabaseRepo');

console.log('\nSign-in, account and email');

await test('login redirect only returns to safe in-site pages', () => {
  assert.equal(safeNext('/book?service=cut'), '#/book?service=cut');
  assert.equal(safeNext('#/account'), '#/account');
  assert.equal(safeNext(null), '#/');
  for (const bad of ['https://evil.example', '//evil.example', 'javascript:alert(1)', '/login?next=/book', '/<script>']) assert.equal(safeNext(bad), '#/', bad);
});

await test('loginHash round-trips the page to return to, including its query', () => {
  const h = loginHash('#/book?service=cut-wash');
  assert.equal(h, '#/login?next=%2Fbook%3Fservice%3Dcut-wash');
  const next = new URLSearchParams(h.split('?')[1]).get('next');
  assert.equal(safeNext(next), '#/book?service=cut-wash');
  assert.deepEqual(parseHash(h), { page: 'login' });
  assert.deepEqual(parseHash('#/account'), { page: 'account' });
});

await test('one-time code input: digits only, six at most, paste-friendly', () => {
  assert.equal(cleanCode('12 34-56'), '123456');
  assert.equal(cleanCode('1234567890'), '123456');
  assert.equal(cleanCode('abc'), '');
});

await test('phone numbers convert to and from the international form', () => {
  assert.equal(toE164('099 059 2205'), '+66990592205');
  assert.equal(toE164('+66990592205'), '+66990592205');
  assert.equal(fromE164('+66990592205'), '0990592205');
  assert.equal(fromE164(null), null);
});

await test('a booking needs name + valid Thai phone + valid email', () => {
  const ok = { name: 'Somchai', phone: '0990592205', email: 'a@b.co', lang: 'th' as const };
  assert.ok(isProfileComplete(ok));
  assert.ok(!isProfileComplete({ ...ok, name: ' ' }));
  assert.ok(!isProfileComplete({ ...ok, phone: '12345' }));
  assert.ok(!isProfileComplete({ ...ok, email: 'nope' }));
  assert.ok(!isProfileComplete(null));
  assert.ok(isValidEmail(' me@shop.com ') && !isValidEmail('me@shop'));
});

await test('demo sign-in: phone code, profile, one phone = one account, sign out', async () => {
  const a = createDemoAuth();
  await assert.rejects(a.verifyPhoneCode('0990592205', '000000'), (e: unknown) => e instanceof AuthError && e.code === 'BAD_CODE');
  await assert.rejects(a.sendPhoneCode('12345'), (e: unknown) => e instanceof AuthError && e.code === 'INVALID_PHONE');
  await a.verifyPhoneCode('0990592205', DEMO_CODE);
  let s = await a.load();
  assert.equal(s.user?.phone, '0990592205');
  assert.equal(s.profile, null);
  await a.saveProfile({ name: ' Somchai ', phone: '099 059 2205', email: 'a@b.co', lang: 'en' });
  s = await a.load();
  assert.equal(s.profile?.name, 'Somchai');
  assert.equal(s.profile?.phone, '0990592205');
  await a.signOut();
  assert.equal((await a.load()).user, null);
  // a different account cannot take the same phone number
  await a.signInWithGoogle('#/');
  await assert.rejects(a.saveProfile({ name: 'Other', phone: '0990592205', email: 'o@b.co', lang: 'th' }), (e: unknown) => e instanceof AuthError && e.code === 'PHONE_TAKEN');
});

await test('customers see and cancel only their own upcoming bookings', async () => {
  const repo = createLocalRepo();
  const mine = await repo.createBooking({ ...base, serviceId: 'cut', startMin: T(12), stationId: 1, email: 'me@x.co', userId: 'u1' });
  await repo.createBooking({ ...base, serviceId: 'cut', startMin: T(13), stationId: 1, email: 'you@x.co', userId: 'u2' });
  assert.deepEqual((await repo.listMyBookings('u1')).map((b) => b.id), [mine.id]);
  await rejects(repo.cancelMyBooking('u2', mine.id), 'NOT_FOUND');
  const done = await repo.cancelMyBooking('u1', mine.id);
  assert.equal(done.status, 'cancelled');
  await rejects(repo.cancelMyBooking('u1', mine.id), 'TOO_LATE'); // already cancelled
  // the freed slot can be booked again
  await repo.createBooking({ ...base, serviceId: 'cut', startMin: T(12), stationId: 1 });
});

await test('database errors map to booking error codes', () => {
  assert.equal(errorCode('slot_taken'), 'SLOT_TAKEN');
  assert.equal(errorCode('conflicting key value violates exclusion constraint "no_double_booking"'), 'SLOT_TAKEN');
  assert.equal(errorCode('not_signed_in'), 'NOT_SIGNED_IN');
  assert.equal(errorCode('profile_incomplete'), 'PROFILE_INCOMPLETE');
  assert.equal(errorCode('too_late'), 'TOO_LATE');
  assert.equal(errorCode('past'), 'PAST');
});

const shop = (await import('../supabase/functions/_shared/shop')).SHOP;
const eb = {
  code: 'HK-7K3QM', date: '2026-12-24', startMin: 14 * 60 + 30, endMin: 15 * 60 + 30, serviceTh: 'ตัด + สระ', serviceEn: 'Haircut + wash',
  stationId: 2, barberName: 'Nong', barberId: 2, price: 400, customerName: 'A <b>Bold</b> Name', phone: '0990592205', email: 'a@b.co', note: 'fade, please',
};

await test('customer confirmation email: bilingual, black & white, escapes input', () => {
  const th = E.customerConfirmationEmail(eb, shop, 'th');
  const en = E.customerConfirmationEmail(eb, shop, 'en');
  assert.match(th.subject, /HK-7K3QM/);
  assert.match(en.html, /Haircut \+ wash/);
  assert.match(th.html, /ตัด \+ สระ/);
  assert.match(en.html, /14:30–15:30/);
  assert.match(en.html, /฿400/);
  assert.ok(!en.html.includes('<b>Bold</b>'), 'customer-controlled text must be escaped');
  assert.match(en.html, /A &lt;b&gt;Bold&lt;\/b&gt; Name/);
  assert.ok(!/#[0-9a-f]{6}/i.test(en.html.replace(/#(000|fff|f2f2f2|d9d9d9|595959|262626)\b/gi, '')), 'no colours other than black/white/greys');
  assert.match(en.text, /HK-7K3QM/);
});

await test('barber email names the customer, phone, time and note', () => {
  const m = E.barberNewBookingEmail(eb, shop);
  for (const needle of ['0990592205', '14:30', 'fade, please', 'HK-7K3QM']) assert.ok(m.text.includes(needle), needle);
  assert.match(m.subject, /14:30/);
});

await test('cancellation emails and the calendar file', () => {
  assert.match(E.cancellationEmail(eb, shop, 'en', 'customer').subject, /cancelled/i);
  const ics = E.icsEvent(eb, shop, 'en', new Date('2026-12-18T00:00:00Z'));
  assert.match(ics, /DTSTART;TZID=Asia\/Bangkok:20261224T143000/);
  assert.match(ics, /DTEND;TZID=Asia\/Bangkok:20261224T153000/);
  assert.match(ics, /UID:HK-7K3QM@hook-menclub/);
  assert.ok(ics.split('\r\n').every((l) => l.length > 0));
});

await test('Edge Function copies of the email templates and shop facts are up to date', () => {
  for (const [name, text] of Object.entries(generated())) {
    const onDisk = readFileSync(new URL(`../supabase/functions/_shared/${name}`, import.meta.url), 'utf8');
    assert.equal(onDisk, text, `supabase/functions/_shared/${name} is stale: run  npm run sync:functions`);
  }
});

// ---- Environment system: solar maths, weather parsing, preset selection, fallback ----
const SOL = await import('@/features/experience/environment/solarPosition');
const W = await import('@/features/experience/environment/weatherService');
const P = await import('@/features/experience/environment/environmentPresets');
const M = await import('@/features/experience/environment/environmentModel');
const ENV = await import('@/features/experience/environment/envStore');
const { SHOP } = await import('@/shared/config/shop');

await test('solar position for Bang Khae: Dec 20 sunrise ~06:35 and sunset ~17:50 Bangkok time, noon sun ~53° high', () => {
  const t = SOL.sunTimes(new Date('2026-12-20T05:00:00Z'), SHOP.lat, SHOP.lng);
  const rise = SOL.bangkokMinutes(t.sunrise), set = SOL.bangkokMinutes(t.sunset);
  assert.ok(Math.abs(rise - (6 * 60 + 35)) < 8, `sunrise ${rise}`);
  assert.ok(Math.abs(set - (17 * 60 + 50)) < 8, `sunset ${set}`);
  const noon = SOL.solarPosition(t.noon, SHOP.lat, SHOP.lng);
  assert.ok(noon.elevation > 51 && noon.elevation < 55, `noon elevation ${noon.elevation}`);
  assert.ok(noon.azimuth > 170 && noon.azimuth < 190, `noon azimuth ${noon.azimuth}`); // due south in December
  assert.ok(SOL.solarPosition(new Date('2026-12-20T17:00:00Z'), SHOP.lat, SHOP.lng).elevation < -15); // midnight Bangkok
});

await test('Bangkok clock is independent of the visitor timezone', () => {
  const d = new Date('2026-12-20T11:30:00Z'); // 18:30 in Bangkok
  assert.equal(Math.round(SOL.bangkokMinutes(d)), 18 * 60 + 30);
  assert.equal(SOL.bangkokInstant(d, 6 * 60 + 15).toISOString(), '2026-12-20T23:15:00.000Z'.replace('20T23', '19T23'));
});

await test('weather payloads are validated; garbage becomes null (fallback)', () => {
  const ok = W.normaliseWeather({ cloud: 80, precip: 2, windMs: 4, windFrom: 90 }, 1);
  assert.ok(ok && Math.abs(ok.cloud - 0.8) < 1e-9 && ok.rainMm === 2 && ok.rain > 0.4 && ok.rain < 0.6);
  assert.equal(W.normaliseWeather(null), null);
  assert.equal(W.normaliseWeather({ error: 'x' }), null);
  assert.equal(W.normaliseWeather({ cloud: 'lots' }), null);
  assert.equal(W.rainStrength(0), 0);
  assert.equal(W.rainStrength(40), 1);
});

await test('preset selection follows the sun: noon → daylight, dusk passes golden → blue → night', () => {
  assert.deepEqual(P.timePair(50, false), { a: 'daylight', b: 'daylight', t: 0 });
  assert.equal(P.timePair(2, false).a, 'golden');
  const mid = P.timePair(-3, false);
  assert.ok(mid.a === 'blue' || mid.b === 'blue');
  assert.equal(P.timePair(-30, false).a, 'night');
  assert.equal(P.timePair(2, true).a, 'sunrise'); // morning light is a different look from evening
});

await test('environment solves without weather (time-based fallback) and rain never turns night into day', () => {
  const out = P.createState();
  const night = new Date('2026-12-20T16:00:00Z'); // 23:00 Bangkok
  const r0 = M.solveEnvironment(out, night, null, ENV.defaultOverrides());
  assert.ok(r0.elevation < -20 && out.signGlow > 0.9 && out.sunIntensity < 0.5, 'night without weather');
  const wx = W.normaliseWeather({ cloud: 100, precip: 6, windMs: 7, windFrom: 200 })!;
  const r1 = M.solveEnvironment(out, night, wx, ENV.defaultOverrides());
  assert.ok(r1.elevation < -20 && out.sunIntensity < 0.5 && out.exposure > 1.0, 'rainy night stays night');
  assert.ok(out.rain > 0.5, 'rain is reported');
  const noon = new Date('2026-12-20T05:00:00Z');
  M.solveEnvironment(out, noon, null, ENV.defaultOverrides());
  const clearDay = out.sunIntensity;
  M.solveEnvironment(out, noon, wx, ENV.defaultOverrides());
  assert.ok(out.sunIntensity < clearDay * 0.5 && out.cloudCover > 0.8, 'rainy noon is overcast and dimmer');
});

await test('dev overrides win over auto, and light direction matches the visible sun', async () => {
  const out = P.createState();
  const ov = { ...ENV.defaultOverrides(), preset: 'golden' as const, sunIntensity: 0.5 };
  const r = M.solveEnvironment(out, new Date('2026-12-20T05:00:00Z'), null, ov);
  assert.equal(r.label, 'preset: golden');
  assert.ok(out.sunIntensity < P.PRESETS.golden.sunIntensity * 0.51);
  const THREE = await import('three');
  const sun = M.sunVector(new THREE.Vector3(), 30, 90), light = M.lightVector(new THREE.Vector3(), 30, 90);
  assert.ok(sun.distanceTo(light) < 1e-6, 'by day the shadow light comes from the visible sun');
  assert.ok(sun.x > 0.8, 'phi +90° is the right-hand side of the facade');
  assert.ok(M.lightVector(new THREE.Vector3(), -20, 90).y > 0.5, 'at night the light is a high moon, never from below');
});

await test('/api/weather proxies MET Norway with an identifying User-Agent and cache headers; failures return 502', async () => {
  const { default: handler } = await import('../api/weather');
  const calls: { url: string; ua: string }[] = [];
  const realFetch = globalThis.fetch;
  const reply = (body: unknown, ok = true) => ({ ok, status: ok ? 200 : 503, json: async () => body }) as Response;
  const res = () => { const r = { code: 0, headers: {} as Record<string, string>, body: undefined as unknown,
    status(c: number) { r.code = c; return r; }, setHeader(k: string, v: string) { r.headers[k] = v; }, json(b: unknown) { r.body = b; } }; return r; };
  try {
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      calls.push({ url: String(url), ua: String((init?.headers as Record<string, string>)['User-Agent']) });
      return reply({ properties: { meta: { updated_at: 'x' }, timeseries: [{ time: '2026-12-20T12:00:00Z', data: { instant: { details: { cloud_area_fraction: 42, wind_speed: 3, wind_from_direction: 90 } }, next_1_hours: { summary: { symbol_code: 'rain' }, details: { precipitation_amount: 1.5 } } } }] } });
    }) as typeof fetch;
    const ok = res();
    await handler(undefined, ok);
    assert.equal(ok.code, 200);
    assert.match(ok.headers['Cache-Control'], /s-maxage=900/);
    assert.deepEqual({ cloud: (ok.body as Record<string, unknown>).cloud, precip: (ok.body as Record<string, unknown>).precip }, { cloud: 42, precip: 1.5 });
    assert.match(calls[0].url, /api\.met\.no.*lat=13\.6884&lon=100\.3825/);
    assert.match(calls[0].ua, /hook-menclub/);
    globalThis.fetch = (async () => reply({}, false)) as typeof fetch;
    const bad = res();
    await handler(undefined, bad);
    assert.equal(bad.code, 502);
    globalThis.fetch = (async () => { throw new Error('network down'); }) as typeof fetch;
    const down = res();
    await handler(undefined, down);
    assert.equal(down.code, 502);
  } finally { globalThis.fetch = realFetch; }
});

await test('client weather service: unreachable endpoint resolves to null instead of throwing', async () => {
  const realFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async () => { throw new TypeError('Failed to fetch'); }) as typeof fetch;
    assert.equal(await W.getWeather(), null);
    globalThis.fetch = (async () => ({ ok: true, status: 200, json: async () => ({ junk: true }) }) as Response) as typeof fetch;
    assert.equal(await W.getWeather(), null);
  } finally { globalThis.fetch = realFetch; }
});

await test('station two: spotlight fades in during the swivel and reverses with the walkthrough', () => {
  assert.equal(TL.chairFocus(0), 0);
  assert.equal(TL.chairFocus(TL.MENU_CHAIR.start), 0);
  assert.equal(TL.chairFocus(TL.MENU_CHAIR.end), 1);
  assert.equal(TL.chairFocus(TL.MENU_VIEW), 1);
  assert.ok(TL.chairFocus(.55) > 0 && TL.chairFocus(.55) < 1);
  for (let i = 70; i > 0; i--) assert.ok(TL.chairFocus(i / 100) >= TL.chairFocus((i - 1) / 100));
});

// ---- Brand intro: scissors → logo timeline (pure function of time) ----
const IT = await import('@/features/brandIntro/introTimeline');

await test('intro: starts as scissors only and settles on the exact official logo geometry', () => {
  const a = IT.scene(0);
  assert.equal(a.scissors.alpha, 0);
  assert.ok(a.hDx < -400 && a.menDx < -600 && a.clubDx > 900, 'letters start off-stage');
  const z = IT.scene(IT.T.settled);
  assert.equal(z.official, true);
  assert.ok(Math.abs(z.hDx) < 1e-9 && Math.abs(z.menDx) < 1e-9 && Math.abs(z.clubDx) < 1e-9, 'H, MEN, CLUB are home');
  // rings are exactly the official double-O (outer ellipses, counters)
  assert.ok(Math.abs(z.ringB.cx - 798.90) < 0.05 && Math.abs(z.ringA.cx - 1251.50) < 0.05, 'O centres');
  assert.ok(Math.abs(z.ringB.rx - 251.5) < 1e-6 && Math.abs(z.ringB.ry - 244.1) < 1e-6, 'outer radii');
  assert.ok(Math.abs(z.ringB.hx - 798.53) < 1e-6 && Math.abs(z.ringB.hrx - 115.88) < 1e-6 && Math.abs(z.ringA.hry - 125.65) < 1e-6, 'counters');
  // blades are exactly the two halves of the official K chevron
  const near = (p: number[], q: number[]) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6;
  const has = (pts: number[][], q: number[]) => pts.some((p) => near(p, q));
  for (const q of [[1760.5, 686.5], [1926, 686.5], [1734, 912.5], [1581, 912.5]]) assert.ok(has(z.bladeB.pts, q), `upper stroke corner ${q}`);
  for (const q of [[1581, 912.5], [1734, 912.5], [1933, 1159.5], [1763, 1159.5]]) assert.ok(has(z.bladeA.pts, q), `lower stroke corner ${q}`);
  assert.ok(z.stem.y0 <= 686.5 && z.stem.y1 >= 1159.5, 'K stem fully revealed');
  assert.ok(z.pivot.r <= 0.01 && !z.shankA.visible && !z.shankB.visible, 'no scissors parts left');
});

await test('intro: every moving point is continuous (no teleporting) and finite for the whole timeline', () => {
  let prev = IT.scene(0);
  const pts = (f: ReturnType<typeof IT.scene>) => [...f.bladeA.pts, ...f.bladeB.pts, [f.ringA.cx, f.ringA.cy], [f.ringB.cx, f.ringB.cy], [f.pivot.x, f.pivot.y]];
  let maxStep = 0;
  for (let t = 0.01; t <= IT.TOTAL + 1e-9; t += 0.01) {
    const f = IT.scene(t);
    for (const v of Object.values(f.ringA)) assert.ok(Number.isFinite(v), `ringA @${t}`);
    const a = pts(prev), b = pts(f);
    a.forEach((p, i) => { const d = Math.hypot(p[0] - b[i][0], p[1] - b[i][1]); maxStep = Math.max(maxStep, d); assert.ok(Number.isFinite(d)); });
    prev = f;
  }
  // 10 ms step; the fastest part (a blade sweeping to the K) stays under ~60 stage units (≈ 10 px at desktop scale)
  assert.ok(maxStep < 60, `largest 10ms jump was ${maxStep.toFixed(1)} units`);
});

await test('intro: the O openings stay open through the whole transformation (counter always inside the ring)', () => {
  for (let t = 0; t <= IT.TOTAL; t += 0.02) {
    const f = IT.scene(t);
    for (const r of [f.ringA, f.ringB]) {
      assert.ok(r.hrx > 10 && r.hry > 10, `counter closed @${t}`);
      assert.ok(r.hrx < r.rx && r.hry < r.ry, `counter wider than the ring @${t}`);
      assert.ok(Math.abs(r.hx - r.cx) + r.hrx < r.rx && Math.abs(r.hy - r.cy) + r.hry < r.ry, `counter leaves the ring @${t}`);
    }
  }
});

await test('intro: phases happen in story order (snip → rotate → rings → H/K → MENCLUB → hold → reveal)', () => {
  const T = IT.T;
  assert.ok(T.snip[0] >= T.arrive[1] && T.snipClosed > T.snip[0] && T.snipClosed < T.snip[1]);
  assert.ok(T.rotate[1] <= T.rings[0] + 0.1 && T.rings[1] <= T.h[1]);
  assert.ok(T.bladeB[0] >= T.pivotDrop[1] - 1e-9 && T.bladeA[0] > T.bladeB[0], 'blade B leaves first so the paths never cross');
  assert.ok(T.menClub[0] >= T.bladeA[1] - 0.2 && T.menClub[1] <= T.settled + 1e-9);
  assert.ok(T.holdEnd <= T.reveal[0] && Math.abs(IT.TOTAL - 4.3) < 1e-9);
  // the snip really closes the blades (≈ parallel) and reopens them
  const d = (t: number) => { const f = IT.scene(t); return Math.hypot(f.bladeA.pts[2][0] - f.bladeB.pts[2][0], f.bladeA.pts[2][1] - f.bladeB.pts[2][1]); };
  assert.ok(d(T.snipClosed) < d(0.5) * 0.35 && d(T.snip[1] + 0.05) > d(T.snipClosed) * 2.5);
});

await test('admin overview KPIs: only real data, no-shows and cancellations excluded from revenue, next = first unfinished', async () => {
  const { dayKpis, greetingPart } = await import('@/features/admin/kpi');
  const mk = (id: string, start: number, end: number, status: string, price: number, station = 1) =>
    ({ id, code: id, serviceId: 'cut', stationId: station, barberId: null, date: '2026-12-21', startMin: start, endMin: end, price, customerName: id, phone: '', note: '', status, source: 'walk-in', createdAt: '', remindersSent: [] }) as never;
  const list = [
    mk('a', 11 * 60, 11 * 60 + 30, 'done', 350),
    mk('b', 12 * 60, 12 * 60 + 30, 'arrived', 400),
    mk('c', 13 * 60, 13 * 60 + 30, 'confirmed', 450, 2),
    mk('d', 14 * 60, 14 * 60 + 30, 'no-show', 300),
    mk('e', 15 * 60, 15 * 60 + 30, 'cancelled', 999),
  ];
  const k = dayKpis(list, 12 * 60 + 10, true, false);
  assert.equal(k.bookings, 4);
  assert.equal(k.cancelled, 1);
  assert.equal(k.estimatedRevenue, 350 + 400 + 450);
  assert.equal(k.completed, 1);
  assert.equal(k.remaining, 2);
  assert.equal(k.next?.id, 'b');
  assert.equal(dayKpis(list, 12 * 60 + 40, true, false).next?.id, 'c');
  assert.equal(dayKpis(list, 20 * 60, true, false).next, null);
  assert.equal(dayKpis([], 600, true, false).estimatedRevenue, 0);
  assert.equal(k.perHour.reduce((n, h) => n + h.count, 0), 4);
  assert.equal(greetingPart(9 * 60), 'morning');
  assert.equal(greetingPart(12 * 60), 'afternoon');
  assert.equal(greetingPart(17 * 60), 'evening');
});


// ───────── service selection and multi-service booking ─────────
const SEL = await import('@/shared/lib/selection');
const { DEFAULT_SERVICES } = await import('@/services/data/defaults');

await test('selection: a single customer cannot book two cuts or two washes', () => {
  const cuts = DEFAULT_SERVICES.filter(s => s.id !== 'wash-set');
  for (const a of cuts) for (const b of cuts) {
    assert.ok(SEL.overlap(a.id, b.id));
  }
  assert.deepEqual(SEL.conflictsWith(['cut', 'wash-set'], 'cut-wash'), ['cut', 'wash-set']);
  assert.equal(SEL.overlap('cut-wash-shave', 'wash-set'), true);
  assert.equal(SEL.overlap('cut', 'wash-set'), false);
});

await test('perms include wash in both selection orders and saved drafts', () => {
  for (const perm of ['perm-curly', 'perm-volume', 'perm-twist']) {
    assert.ok(SEL.overlap(perm, 'wash-set'));
    for (const pair of [[perm, 'wash-set'], ['wash-set', perm]]) {
      assert.deepEqual(SEL.toggleSelection([pair[0]], pair[1], true), [perm]);
      const ids = SEL.sanitize(pair, DEFAULT_SERVICES, true);
      assert.deepEqual(ids, [perm]);
      const summary = SEL.summarize(ids, DEFAULT_SERVICES);
      assert.equal(summary.total, 1550);
      assert.equal(summary.durationMin, 150);
    }
  }
});

await test('selection: latest choice replaces only conflicts, and a second click deselects', () => {
  assert.deepEqual(SEL.toggleSelection(['cut'], 'cut-wash', true), ['cut-wash']);
  assert.deepEqual(SEL.toggleSelection(['cut-wash'], 'cut', true), ['cut']);
  assert.deepEqual(SEL.toggleSelection(['cut', 'wash-set'], 'cut-wash-shave', true), ['cut-shave', 'wash-set']);
  assert.deepEqual(SEL.toggleSelection(['cut', 'wash-set'], 'cut-shave', true), ['wash-set', 'cut-shave']);
  assert.deepEqual(SEL.toggleSelection(['cut'], 'cut', true), []);
  assert.deepEqual(SEL.toggleSelection(['cut'], 'wash-set', false), ['wash-set']);
});

await test('styling keeps the cut, optional shave and exactly one wash in either order', () => {
  for (const [pkg, baseId, price, minutes] of [['cut-wash', 'cut', 550, 60], ['cut-wash-shave', 'cut-shave', 600, 90]] as const) {
    for (const [first, second] of [[pkg, 'wash-set'], ['wash-set', pkg]]) {
      const ids = SEL.toggleSelection([first], second, true, DEFAULT_SERVICES);
      assert.deepEqual(ids, [baseId, 'wash-set']);
      assert.deepEqual(SEL.sanitize(ids, DEFAULT_SERVICES, true), ids);
      const summary = SEL.summarize(ids, DEFAULT_SERVICES);
      assert.equal(summary.total, price);
      assert.equal(summary.durationMin, minutes);
      assert.deepEqual(SEL.toggleSelection(ids, 'wash-set', true), [baseId]);
    }
    assert.deepEqual(SEL.toggleSelection([pkg], 'wash-set', false), ['wash-set']);
  }
});

await test('selection: total, estimated flag and duration come from the catalogue', () => {
  const s = SEL.summarize(['cut', 'wash-set'], DEFAULT_SERVICES);
  assert.equal(s.total, 350 + 200);
  assert.equal(s.variable, false);
  assert.equal(s.durationMin, 60);
  const v = SEL.summarize(['hair-tattoo'], DEFAULT_SERVICES);
  assert.equal(v.total, 350);
  assert.equal(v.variable, true); // "350++" stays an estimate
  assert.equal(SEL.summarize([], DEFAULT_SERVICES).count, 0);
});

await test('selection: sanitize drops unknown ids, and keeps one when multi is off', () => {
  assert.deepEqual(SEL.sanitize(['nope', 'cut', 'cut-wash', 'wash-set'], DEFAULT_SERVICES, true), ['cut', 'wash-set']);
  assert.deepEqual(SEL.sanitize(['cut', 'wash-set'], DEFAULT_SERVICES, false), ['cut']);
});

await test('multi-service booking: one booking, summed price and duration, primary service kept', async () => {
  const repo = createLocalRepo();
  const b = await repo.createBooking({ ...base, serviceId: 'cut', serviceIds: ['cut', 'wash-set'], startMin: T(12), stationId: 1 });
  assert.equal(b.price, 550);
  assert.equal(b.endMin - b.startMin, 60);
  assert.equal(b.serviceId, 'cut');
  assert.deepEqual(b.serviceIds, ['cut', 'wash-set']);
  // the whole hour is blocked on that chair
  await rejects(repo.createBooking({ ...base, serviceId: 'cut', startMin: T(12, 30), stationId: 1 }), 'SLOT_TAKEN');
});

await test('multi-service booking: duplicate or unknown services are refused', async () => {
  const repo = createLocalRepo();
  await rejects(repo.createBooking({ ...base, serviceId: 'cut', serviceIds: ['cut', 'cut'], startMin: T(12), stationId: 1 }), 'INVALID_SERVICE');
  await rejects(repo.createBooking({ ...base, serviceId: 'cut', serviceIds: ['cut', 'cut-wash'], startMin: T(12), stationId: 1 }), 'INVALID_SERVICE');
  await rejects(repo.createBooking({ ...base, serviceId: 'cut', serviceIds: ['cut', 'ghost'], startMin: T(12), stationId: 1 }), 'INVALID_SERVICE');
  assert.equal((await repo.listBookings(future)).length, 0);
});

await test('multi-service booking: a variable-price service keeps its estimate flag', async () => {
  const repo = createLocalRepo();
  const b = await repo.createBooking({ ...base, serviceId: 'hair-tattoo', serviceIds: ['hair-tattoo', 'wash-set'], startMin: T(12), stationId: 2 });
  assert.equal(b.price, 550);
  assert.equal(b.pricePlus, true);
});

await test('single-service bookings are unchanged (no serviceIds field)', async () => {
  const repo = createLocalRepo();
  const b = await repo.createBooking({ ...base, serviceId: 'cut', startMin: T(12), stationId: 1 });
  assert.equal(b.serviceIds, undefined);
  assert.equal(b.price, 350);
});

await test('booking draft: survives reads, ignores junk, clears when empty', async () => {
  const D = await import('@/features/booking/draft');
  (globalThis as unknown as { window: unknown }).window = { addEventListener() {}, removeEventListener() {} };
  assert.deepEqual(D.getDraft().serviceIds, []);
  D.setDraft({ serviceIds: ['cut', 'wash-set'], barberId: 2 });
  assert.deepEqual(D.getDraft(), { serviceIds: ['cut', 'wash-set'], barberId: 2 });
  store.set('hook.v1.draft', '{not json');
  assert.deepEqual(D.getDraft().serviceIds, []);
  D.setDraft({ serviceIds: ['cut'], barberId: null });
  D.clearDraft();
  assert.equal(store.has('hook.v1.draft'), false);
});

await test('booking wizard: opens on the first unanswered card, and resumes from the draft', async () => {
  const W = await import('@/features/booking/wizard');
  const D = await import('@/features/booking/draft');
  const none = { hasService: false, hasWho: false, hasSlot: false, chose: false };
  assert.equal(W.entryStep(none), 1);
  assert.equal(W.entryStep({ ...none, hasService: true, hasWho: true }), 2); // "any" preselected, not chosen
  assert.equal(W.entryStep({ ...none, hasService: true, hasWho: true, chose: true }), 3);
  assert.equal(W.entryStep({ hasService: true, hasWho: true, hasSlot: true, chose: true }), 4);
  assert.equal(W.maxStep({ hasService: false, hasWho: true, hasSlot: true }), 1);
  assert.equal(W.periodOf(T(11, 30)), 'morning');
  assert.equal(W.periodOf(T(12)), 'afternoon');
  assert.equal(W.periodOf(T(17)), 'evening');

  D.setDraft({ serviceIds: ['cut'], barberId: null, mode: 'station', stationId: 3, date: future, time: T(12), note: 'short' });
  // the walkthrough catalogue only knows services and barber: the rest must survive its writes
  D.setDraft({ serviceIds: ['cut', 'wash-set'], barberId: null });
  assert.deepEqual(D.getDraft(), { serviceIds: ['cut', 'wash-set'], barberId: null, mode: 'station', stationId: 3, date: future, time: T(12), note: 'short' });
  D.setDraft({ serviceIds: ['cut'], barberId: 2 }); // a barber picked there replaces the chair choice
  assert.equal(D.getDraft().mode, undefined);
  assert.equal(D.getDraft().stationId, undefined);
  D.clearDraft();
  assert.deepEqual(D.getDraft(), { serviceIds: [], barberId: null });
});

console.log(`\n${passed} passed${process.exitCode ? ', some FAILED' : ''}`);
