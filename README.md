# Hook Menclub — website + booking system

Men's barber shop, Bang Khae, Bangkok. Public site (Thai default, English toggle) with online chair booking, and a staff admin at `#/admin`.
Vite + React + TypeScript, plain CSS, no backend needed for the demo (data lives in the browser's localStorage).

## Run

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # rules tests (overlap, "any available", perm vs closing time, past times, reminders, phone, timezone)
npm run build        # tsc --noEmit + vite build  → dist/index.html
```

`dist/index.html` is **one self-contained file** (JS, CSS and fonts inlined). Double-click it to preview, no server needed.

- Public site: `#/` (shareable section links: `#/services`, `#/book`, `#/visit`)
- Staff: `#/admin` — demo PIN **1234** (change with `VITE_ADMIN_PIN`; hide the on-screen hint with `VITE_HIDE_PIN_HINT=1`). This is a demo gate only: the PIN is in the page source. Use Supabase Auth for real.
- To see the schedule filled: Admin → Settings → **Load sample data** (fake "Sample A…" customers).

## How booking works

- The **station (chair) is the bookable resource**. Each barber is assigned to one station (Admin → Settings).
- Customers choose **By barber**, **By station** or **Any available** (free chair with the fewest bookings that day, ties → lowest number).
- A slot is available only if the chair has no overlap for the service's duration **and** the service ends by 19:30. Start times every 30 min (10:30 … 19:00). Past times are disabled today. All times are Asia/Bangkok.
- Double booking is blocked in the data layer: `createBooking` re-checks hours, past time and overlap and writes in one synchronous step. In Postgres the same rule is an exclusion constraint.
- Staff can add walk-in/phone/LINE bookings (same conflict check; staff may seat a walk-in at a time that has already started).

## Project structure

```
hook-menclub/
├─ index.html                 entry page: meta tags, JSON-LD (static, for crawlers)
├─ src/
│  ├─ main.tsx                bootstraps React, language provider, global styles
│  ├─ app/                    App shell and hash router (#/, #/about, #/book, #/admin)
│  ├─ features/
│  │  ├─ site/                public website: header, hero fallback, services, booking flow, visit…
│  │  ├─ experience/          3D walkthrough (home): scroll controller, overlays, camera path
│  │  │  ├─ config/           camera keys + scroll timeline  ← tune the walkthrough here
│  │  │  └─ world/            three.js scene: exterior, interior, chairs, tools, lighting
│  │  └─ admin/               staff schedule, bookings, settings (#/admin)
│  ├─ data/                   storage seam: repo interface, localStorage + Supabase backends
│  ├─ automation/             reminder rules, message templates, notification providers (stubs)
│  ├─ lib/                    pure helpers: availability rules, time (Asia/Bangkok), phone, csv, ics
│  ├─ i18n/                   every UI string, Thai + English
│  ├─ config/shop.ts          shop facts: address, phone, LINE, hours, rating  ← edit shop data here
│  ├─ assets/images/          photos bundled by Vite
│  ├─ styles/                 global CSS, split by area (index.css imports them in cascade order)
│  └─ types.ts                shared domain types
├─ tests/                     `npm test`: booking rules + walkthrough camera checks
├─ supabase/
│  ├─ schema.sql              tables, exclusion constraint, RLS, RPCs
│  └─ functions/              Deno Edge Functions (send-reminders); deno.json + editor shims
├─ .vscode/                   workspace settings (Deno only for supabase/functions)
└─ .env.example               environment variables (copy to .env.local)
```

Key files: `src/data/index.ts` picks the storage backend in one line; `src/lib/availability.ts` holds the pure booking rules the tests exercise.

**Editor:** install the recommended Deno extension (VS Code will prompt) for full Deno support in `supabase/functions`. Without it, the shims in that folder keep VS Code's TypeScript quiet.

## Change shop data

- **Address, phone, LINE, Instagram/Facebook, hours, rating, map coordinates:** `src/config/shop.ts`. Also update the JSON-LD block and meta tags in `index.html` (they are static text so crawlers see them).
- **Prices, durations, barber names, barber↔station:** Admin → Settings (stored in the browser in the demo). Initial values come from `src/data/defaults.ts`.
- **Wording:** `src/i18n/strings.ts`.
- Every LINE button / add-friend link uses `SHOP.lineUrl` = `https://line.me/R/ti/p/@280akvde`.

## Connect Supabase

1. Create a project. Run `supabase/schema.sql` in the SQL editor.
2. Add yourself as staff: sign up a user in Auth, then `insert into public.staff (user_id) values ('<auth uid>');`.
3. `npm i @supabase/supabase-js`, create the client with the project URL and **anon** key, and in `src/data/index.ts` export `createSupabaseRepo(client)` instead of the local repo.
4. Finish `src/data/supabaseRepo.ts`: public methods exist; staff methods (`listBookings`, `setStatus`, `saveConfig`, staff `createBooking`, realtime `subscribe`) are `not implemented` stubs. Replace the PIN gate in `AdminApp.tsx` with `supabase.auth`.
5. Security model: the public (anon) role has **no** table access to bookings/customers. It can only call `get_busy(date)` (no customer data) and `create_booking(...)` (validates hours, past, phone; picks the chair; the exclusion constraint is the final guard). Only allow-listed staff can read customer data.

> `schema.sql` has **not been run against a real database** in this build. Run it on a scratch project first and test `create_booking` with two concurrent calls. Add rate limiting / CAPTCHA (e.g. Cloudflare Turnstile) in front of `create_booking` before going public.

## Connect LINE and SMS (notifications)

Interfaces and templates are in `src/automation/`. In the demo, every message is only **logged** (console + Admin → Settings → Notification log).

- **LINE Messaging API:** create a Messaging API channel for the shop's LINE Official Account; implement `LineMessagingProvider.send` (`POST https://api.line.me/v2/bot/message/push`, `Authorization: Bearer <channel access token>`). A user must have added the OA as a friend and you need their LINE `userId`. The booking form does not collect LINE IDs yet, so customer messages go by SMS and the **owner alert** goes to LINE (`OWNER_LINE_ID` in `notifications.ts`).
- **SMS:** implement `SmsProvider.send` with a Thai SMS gateway.
- **Never call these from the browser** (secrets). Move sending to a Supabase Edge Function / server.
- **Reminders (24 h and 2 h before):** rule is in `src/automation/reminders.ts` (tested). The demo runs it every minute while `#/admin` is open. Production: deploy `supabase/functions/send-reminders` and schedule it with pg_cron (snippet at the end of `schema.sql`).
- **New-booking alert to owner:** `notifyOwnerNewBooking`. Production: a Database Webhook on `bookings` INSERT → Edge Function → LINE push.
- **Later (not built):** PromptPay QR deposit for long services (perm), loyalty stamps, waitlist when a slot opens, no-show tracking per customer (a no-show/visit count per phone number is already shown in the booking dialog).

## PLACEHOLDERS / not final — read before publishing

- **Service durations** (30 min cut … 150 min perm) are invented placeholders; the shop gave none. Edit in Admin → Settings. They drive availability.
- **Barber names:** "Barber 1–4" (ช่าง 1–4) until the owner enters them.
- **Instagram / Facebook links** (`instagram.com/hook_menclub`, `facebook.com/hook_menclub`) are guessed from the handle. **Verify with the owner**; they are intentionally left out of the JSON-LD `sameAs`.
- **No photos** yet; no `og:image` / `og:url` (add when you have photos and a domain).
- English address and English wording are translations; have the owner check them.
- The confirmation text promises nothing about cancellation policy or payment.
- Customer-facing confirmations by SMS/LINE are previews only; nothing is actually sent.
- Staff PIN is a demo gate. The localStorage "database" is per browser: bookings made on a customer's phone are **not** visible to staff on another device until Supabase is connected.
- Google rating (4.7 / 27) is a static number from the brief; update it by hand.

## Tested

`npm run build` (tsc + vite) passes; `npm test` passes; layouts checked at 390 px and 1280 px (no horizontal overflow, tap targets ≥ 44 px).
