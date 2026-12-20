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

for (const portrait of [false, true]) {
  const label = portrait ? 'portrait' : 'desktop';
  const pts = CP.samplePath(portrait);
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
  await test(`walkthrough camera (${label}): final shot is stable from 98.5% to 100%`, () => {
    const a = pts[Math.round(0.986 * CP.N)], b = pts[CP.N];
    assert.ok(a.distanceTo(b) < 1e-6);
  });
}

await test('walkthrough: overlays appear in story order without overlapping', () => {
  const o = TL.OVERLAYS;
  const order = [o.intro, o.takeSeat, o.mirror, o.reception, o.final];
  for (let i = 1; i < order.length; i++) assert.ok(order[i][0] >= order[i - 1][3] - 1e-9, `overlay ${i} starts before ${i - 1} ends`);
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

console.log(`\n${passed} passed${process.exitCode ? ', some FAILED' : ''}`);
