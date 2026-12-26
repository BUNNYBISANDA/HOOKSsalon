![Hook Menclub — Engineered Chaos project 01](docs/portfolio/cover.svg)

# Hook Menclub

**Selected work / 01**

An immersive bilingual barbershop website with a chair-based booking workflow and staff operations.

[Live website](https://hook-menclub.vercel.app/) · [Backend setup](supabase/README.md)

## Problem

Customers can explore the shop and choose a service, while staff manage appointments in one interface.

## Application

![3D barbershop scene with service selector](docs/portfolio/services.png)

*Captured from the local application, showing the interactive service catalogue inside the 3D shop.*

## Key features

- Scroll-driven 3D walkthrough with still-image fallback and Thai/English UI
- Service, chair and time selection, booking confirmation and calendar export
- Customer authentication and account pages; staff schedule, walk-ins and CSV export
- Local demo storage or configured Supabase backend

## Architecture

```mermaid
flowchart LR
  U[Customer or staff] --> R[React feature modules]
  R --> G[3D scene and scroll timeline]
  R --> D[Repository interface]
  D --> L[Browser local storage]
  D --> S[Supabase and Edge Functions]
```

## Technical stack

React 19, TypeScript, Vite, Three.js, React Three Fiber, Lenis, Supabase.

## Engineering decisions

Camera sampling and scene timeline are isolated from React renders. A repository interface selects local or Supabase persistence. The booking resource is a station rather than an arbitrary time slot.

## Getting started

Node.js 20+ and npm.

```bash
npm ci
npm run dev
```

## Environment configuration

Optional .env.local; leave Supabase values unset for local demo.

```dotenv
VITE_ADMIN_PIN=<demo-pin>
VITE_HIDE_PIN_HINT=1
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_EMAIL_LOGIN=
```

## Testing and verification

Run the checks from the application directory with local development configuration.

```bash
npm test
npm run typecheck
npm run build
npm run build:portable
```

## Status and limitations

Local demo is available; hosted backend configuration and production readiness require verification. Client-side demo PIN is public and provides no real security. Notification integrations need configuration.

---

[Bisanda Jayathilaka](https://github.com/BUNNYBISANDA) · Engineered Chaos
