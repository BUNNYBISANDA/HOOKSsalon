# Hook Menclub — website and booking system

Website for a men's barber shop in Bang Khae, Bangkok: a scroll-driven 3D walkthrough of the shop, a price menu, online chair booking and a staff dashboard. Thai by default with an English toggle.

The demo needs no backend: data lives in the browser's localStorage behind a storage interface that can be switched to Supabase.

## Technology

- **React 19 + TypeScript**, built with **Vite**. The hosted production build uses independently loaded chunks. A portable self-contained build is also available.
- **three.js** via `@react-three/fiber` for the 3D walkthrough; **Lenis** for smooth scrolling.
- Plain CSS (no framework), Inter + Noto Sans Thai variable fonts.
- **Supabase** (Postgres + Deno Edge Functions) as the production backend (prepared, not yet connected).
- Tests run directly with **tsx** (no test framework).

## Getting started

Requirements: Node.js 20+ and npm.

```bash
npm install
cp .env.example .env.local   # optional: admin PIN settings
npm run dev                  # http://localhost:5173
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Type-check and build the hosted site in `dist/`, with lazy 3D loading |
| `npm run build:portable` | Build the double-clickable single-file variant in `dist-portable/` |
| `npm run preview` | Serve the production build locally |
| `npm run typecheck` | TypeScript only |
| `npm test` | Booking rules, reminders, phone/time helpers and 3D camera-path checks (`tests/run.ts`) |

### Environment

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_ADMIN_PIN` | `1234` | Demo PIN for `#/admin`. Not real security: it ships in the page. |
| `VITE_HIDE_PIN_HINT` | empty | Set to `1` to hide the PIN hint on the admin login. |

### Routes

- `#/` home: 3D walkthrough, then price menu, how it works, stats and visit info. Section links: `#/services`, `#/visit`.
- `#/about`, `#/book` (preselect a service with `#/book?service=cut`). **Booking needs a signed-in customer**: signed-out visitors are sent to `#/login?next=…` and come back to the same booking.
- `#/login` sign-in (Google or phone SMS code), `#/account` my bookings (cancel) and details.
- `#/admin` staff dashboard. Load demo bookings via Settings → **Load sample data**.

## Project structure

```
src/
  main.tsx                 entry: global styles, language provider, <App/>
  app/                     App shell and hash router (routes, SectionLink, PublicPage)
  features/
    website/               public pages: header, fallback hero, price menu, about, visit, footer
    booking/               booking flow, confirmation, .ics calendar export   (public API: index.ts)
    experience/            3D walkthrough                                       (public API: index.ts)
      config/              camera keys and scroll timeline  ← tune the walkthrough here
      world/               three.js scene: exterior, interior, chairs, tools, lighting
    admin/                 staff schedule, booking dialogs, settings, CSV export
  shared/
    components/            Icons, Wordmark (used by several features)
    config/shop.ts         shop facts: address, phone, LINE, hours, rating  ← edit shop data here
    i18n/                  all UI strings (Thai + English) and the language context
    lib/                   pure helpers: availability rules, Bangkok time, phone, format, motion, useNow
    types.ts               domain types
  services/
    data/                  storage interface, localStorage + Supabase backends, React data hooks
    automation/            reminder rules, message templates, notification providers (stubs)
  assets/images/           photos bundled by Vite
  styles/                  tokens, reset, shared UI + index.css (the cascade order)
tests/                     npm test
supabase/                  schema.sql + Deno Edge Functions (server-only, never imported by the app)
```

**Dependency rules.** `shared` depends on nothing app-specific. `services` depends only on `shared`. Features depend on `shared` and `services`, and use another feature only through its `index.ts`. Inside a feature imports are relative; across folders they use the `@/` alias (`@/` → `src/`, configured in `tsconfig.json` and `vite.config.ts`, also honoured by `tsx` in tests).

**Styles.** Each feature owns its stylesheet (`features/*/*.css`). `src/styles/index.css` imports the shared layers and then each feature in a fixed order. That order is the cascade, so add new feature stylesheets there rather than importing CSS from components.

### Feature responsibilities

| Feature | Owns |
| --- | --- |
| `website` | Page composition (`PublicSite`), header and language toggle, still hero for devices without WebGL, price menu card, about page, visit info, sticky mobile bar |
| `booking` | Service, barber/chair, day and time selection; validation; confirmation with booking code, message preview and calendar file |
| `experience` | The 3D walkthrough on the home page: scroll controller, camera, scene, HTML overlays, loading screen |
| `admin` | PIN gate, day schedule per chair, booking status dialogs, walk-in bookings, settings, CSV export, notification log |

## 3D experience architecture

- `BarberExperience` renders a tall scroll track with a sticky full-screen stage. Scroll position becomes **progress** (0..1) in `progress.ts`, the single source of truth; nothing in the loop triggers React renders.
- `config/cameraPath.ts` lists camera keys (position, target, fov, hold) and `config/sceneTimeline.ts` holds every timing (door, lighting blend, overlays, tools). `cameraSampler.ts` turns the keys into an arc-length sampled path; the tests check it for smoothness, wall clearance and stable holds.
- `world/` is the three.js scene, loaded lazily. `kit.ts` builds shared materials and textures once; `CameraRig` places the camera from progress each frame.
- `ExperienceOverlay` fades HTML scenes (intro, service cards, About inside the mirror, reception, visit) from the same progress value. The mirror publishes its on-screen rectangle as CSS variables so the About copy sits inside the glass.
- `capability.ts` decides whether a device gets the walkthrough. With no WebGL or with reduced motion, `website/StillHero` is shown instead, and any WebGL error at runtime falls back to it too.
- In development, press the backquote key for a camera inspector (`DevPanel`, not in production builds).

## How booking works

- The **station (chair) is the bookable resource**. Each barber is assigned to one station (Admin → Settings).
- Customers choose **By barber**, **By station** or **Any available** (free chair with the fewest bookings that day, ties → lowest number).
- A slot is available only if the chair has no overlap for the service's duration **and** the service ends by 19:30. Start times every 30 min (10:30 … 19:00). Past times are disabled today. All times are Asia/Bangkok.
- Double booking is blocked in the data layer: `createBooking` re-checks hours, past time and overlap and writes in one synchronous step. In Postgres the same rule is an exclusion constraint.
- Staff can add walk-in/phone/LINE bookings (same conflict check; staff may seat a walk-in at a time that has already started).

## Change shop data

- **Address, phone, LINE, social links, hours, rating, map coordinates:** `src/shared/config/shop.ts`. Also update the JSON-LD block and meta tags in `index.html` (static so crawlers see them).
- **Prices, durations, barber names, barber↔chair:** Admin → Settings (stored in the browser in the demo). Initial values: `src/services/data/defaults.ts`.
- **Wording:** `src/shared/i18n/strings.ts` (TypeScript fails if a key is missing in either language).

## Accounts, sign-in and booking emails

- **Customers** sign in with **Google** or a **phone number (SMS code)**, then give a name, Thai phone and email once (`#/login`). The booking uses that profile; the customer gets a confirmation email (with a calendar file) and **the barber of the chosen chair gets a "new booking" email**. Cancelling from `#/account` emails both.
- **Staff** (`#/admin`) sign in with Google or an email code and must be listed in `public.staff` (`owner` or `barber`). The owner adds staff in Admin → Settings → Staff accounts, and sets each barber's email in Settings → Barbers.
- **Demo mode** (no Supabase env vars): accounts live in the browser, any phone/email accepts code `123456`, Google signs in a sample user, the staff PIN still applies, and the emails are shown in Admin → Settings → Notification log.

### Going live (one-time setup)

1. Create a Supabase project, run `supabase/schema.sql`, put `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` in `.env.local`.
2. Auth → Providers: enable **Google** (Google Cloud OAuth client) and **Phone** (an SMS provider such as Twilio). Auth → URL Configuration: add your site URL (and `http://localhost:5173`) to the redirect allow-list. Google sign-in needs http(s), not a double-clicked `dist/index.html`.
3. Create a [Resend](https://resend.com) account, verify the shop's domain, then `supabase secrets set RESEND_API_KEY=… RESEND_FROM="Hook Menclub <booking@yourdomain>" WEBHOOK_SECRET=<random> SHOP_NOTIFY_EMAIL=<optional owner bcc>` and `supabase functions deploy booking-email --no-verify-jwt`.
4. Add the Database Webhook on `bookings` (INSERT + UPDATE) → `booking-email` with header `x-webhook-secret` (see the end of `schema.sql`).
5. Sign in once on `#/admin`, then make yourself owner: `insert into public.staff (user_id, role) select id, 'owner' from auth.users where email = 'you@example.com';`
6. After editing `src/services/automation/emailTemplates.ts` or `src/shared/config/shop.ts`, run `npm run sync:functions` (`npm test` fails if the function copies are stale).

## Supabase setup

1. Create a project. Run `supabase/schema.sql` in the SQL editor.
2. Add yourself as staff: sign up a user in Auth, then `insert into public.staff (user_id) values ('<auth uid>');`.
3. With the two env vars set, `src/services/data/index.ts` and `src/services/supabase.ts` switch the app to Supabase automatically (data, sign-in, staff dashboard).
4. Security model: the public (anon) role has **no** table access to bookings/customers. It can only call `get_busy(date)` (no customer data). `create_booking(...)` requires a signed-in customer and takes name/phone/email from their profile (validates hours, past; picks the chair; the exclusion constraint is the final guard). Customers can read only their own profile/bookings; barber emails are staff-only; only the owner edits settings and staff.

> `schema.sql` has **not been run against a real database** in this build. Run it on a scratch project first and test `create_booking` with two concurrent calls. Add rate limiting / CAPTCHA (e.g. Cloudflare Turnstile) in front of `create_booking` before going public.

**Edge Functions** (`supabase/functions/`) run on Deno and are isolated from the browser build: they have their own `deno.json`, and an editor-only `tsconfig.json` + `deno-env.d.ts` so VS Code doesn't flag Deno globals. Install the recommended Deno extension for full support (enabled for that folder only in `.vscode/settings.json`).

## Connect LINE and SMS (notifications)

Interfaces and templates are in `src/services/automation/`. In the demo, every message is only **logged** (console + Admin → Settings → Notification log).

- **LINE Messaging API:** create a Messaging API channel for the shop's LINE Official Account; implement `LineMessagingProvider.send` (`POST https://api.line.me/v2/bot/message/push`, `Authorization: Bearer <channel access token>`). A user must have added the OA as a friend and you need their LINE `userId`. The booking form does not collect LINE IDs yet, so customer messages go by SMS and the **owner alert** goes to LINE (`OWNER_LINE_ID` in `notifications.ts`).
- **SMS:** implement `SmsProvider.send` with a Thai SMS gateway.
- **Never call these from the browser** (secrets). Move sending to a Supabase Edge Function / server.
- **Reminders (24 h and 2 h before):** rule is in `src/services/automation/reminders.ts` (tested). The demo runs it every minute while `#/admin` is open. Production: deploy `supabase/functions/send-reminders` and schedule it with pg_cron (snippet at the end of `schema.sql`).
- **New-booking alert to owner:** `notifyOwnerNewBooking`. Production: a Database Webhook on `bookings` INSERT → Edge Function → LINE push.
- **Later (not built):** PromptPay QR deposit for long services (perm), loyalty stamps, waitlist when a slot opens, no-show tracking per customer (a no-show/visit count per phone number is already shown in the booking dialog).

## PLACEHOLDERS / not final — read before publishing

- **Service durations** (30 min cut … 150 min perm) are invented placeholders; the shop gave none. Edit in Admin → Settings. They drive availability.
- **Barber names:** "Barber 1–4" (ช่าง 1–4) until the owner enters them.
- **Instagram / Facebook links** (`instagram.com/hook_menclub`, `facebook.com/hook_menclub`) are guessed from the handle. **Verify with the owner**; they are intentionally left out of the JSON-LD `sameAs`.
- **No photos** yet; no `og:image` / `og:url` (add when you have photos and a domain).
- English address and English wording are translations; have the owner check them.
- The confirmation text promises nothing about cancellation policy or payment.
- In demo mode nothing is actually sent (SMS/LINE/email are previews). Real emails need the Supabase + Resend setup above. **None of the Supabase code (schema, auth, repo, email function) has been run against a real project yet**; test on a scratch project first.
- Staff PIN is a demo gate. The localStorage "database" is per browser: bookings made on a customer's phone are **not** visible to staff on another device until Supabase is connected.
- Google rating (4.7 / 27) is a static number from the brief; update it by hand.
