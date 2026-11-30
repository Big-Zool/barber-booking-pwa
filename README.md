# AM BARBER · Barber Studio

A phone-first booking app (PWA) for a single barber who works in a private studio and at clients' homes. Clients book a visit, see their appointments and collect loyalty stamps; the owner runs the day from a dashboard.

It was built for AM BARBER, a barber studio in Famagusta, and is open source so any single-chair barber can run their own. **The name, logo, photos, address and prices are AM BARBER's.** Replace them before you publish your copy: [docs/CUSTOMIZE.md](docs/CUSTOMIZE.md) lists every place.

- **Client side:** Home, a 5-step (studio) or 6-step (home visit) booking wizard, My bookings, Profile with loyalty card.
- **Owner dashboard** (`/admin`): live agenda, clients, services, settings.
- **Languages:** English (default), Arabic (right-to-left), Turkish, Russian.
- **Time zone:** every slot and calendar rule runs in `Asia/Famagusta`, whatever the device's zone.
- **Currency:** Turkish lira, shown as `750 ₺`.

<table>
  <tr>
    <td><img src="docs/readme/en-390-home.jpg" width="200" alt="Home screen"></td>
    <td><img src="docs/readme/en-390-book-4-time.jpg" width="200" alt="Booking: choose a time"></td>
    <td><img src="docs/readme/en-390-profile.jpg" width="200" alt="Profile with loyalty card"></td>
    <td><img src="docs/readme/ar-390-home.jpg" width="200" alt="Home screen in Arabic, right to left"></td>
  </tr>
  <tr>
    <td align="center">Home</td>
    <td align="center">Booking</td>
    <td align="center">Loyalty card</td>
    <td align="center">Arabic (RTL)</td>
  </tr>
</table>

<img src="docs/readme/en-1280-admin-agenda.jpg" alt="Owner dashboard: live agenda on desktop">

Every screen, in all four languages at phone and desktop width, is in [docs/screens/](docs/screens/).

Stack: Vite, React 18, TypeScript (strict), React Router, plain CSS with custom properties and CSS Modules, `@supabase/supabase-js`, `lucide-react`, `vitest`, `vite-plugin-pwa`. Fonts are self-hosted through Fontsource.

## Try it

The app has a full **demo mode** that needs no backend: accounts and bookings live in the browser. Run it locally (below), or put a demo online in a few minutes: connect a fork to Cloudflare Pages with build command `npm run build`, output folder `dist`, and **no** environment variables.

<!-- Add the public demo link here once it is deployed. -->

## Run it

Requires Node 20 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:5173. With no Supabase variables set, the app runs in **mock mode**: everything is stored in this browser's `localStorage`, with the same booking rules the server enforces.

### Demo accounts (mock mode only)

The mock seeds three local accounts (see `src/data/seed.ts`). They exist only in your browser's storage.

| Role | Email | Password |
| --- | --- | --- |
| Owner | `owner@ambarber.test` | `owner-demo` |
| Client with a free cut ready | `leyla@example.test` | `client-demo` |
| Client with history | `dmitri@example.test` | `client-demo` |

To start over, clear the site's storage in the browser (DevTools → Application → Clear storage).

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` | Production build into `dist/` (with the service worker) |
| `npm run preview` | Serve the production build |
| `npm run typecheck` | TypeScript, strict |
| `npm run lint` | ESLint |
| `npm run test` | Unit tests (slot calculation incl. daylight saving, booking rules, loyalty ledger, adapter parity, i18n, search, redirects) |
| `npm run size` | Checks first-load JavaScript against the 200 KB gzip budget (run after `build`) |
| `npm run assets` | Regenerates the placeholder share image and app icons with your local Chrome or Edge |
| `npm run screens` | With `npm run dev` running: screenshots of every screen in all languages at 390px and 1280px, into `docs/screens/` |

## Deploying

The live setup is Cloudflare Pages for the site and Supabase for accounts and bookings. Nothing secret is in the repository; every key goes into those dashboards.

- [docs/CUSTOMIZE.md](docs/CUSTOMIZE.md): replace the name, logo, colours, time zone, currency and languages. Do this first.
- [docs/DEPLOY.md](docs/DEPLOY.md): step-by-step setup, the owner account, business details, and a smoke test.
- [docs/HANDOFF.md](docs/HANDOFF.md): what the owner gives the deployer, and what comes back.
- [supabase/README.md](supabase/README.md): backend reference (functions, security, protections).

Leave the Supabase variables out of the Cloudflare build to deploy a mock-mode demo instead.

## Project map

```
src/
  styles/        tokens.css (design tokens), global.css, motion.css, fonts.css
  ui/            UI kit: Button, Card, Row, Field, Badge/Kbd, Stepper, Sheet, Toast,
                 Skeleton/EmptyState, Segmented/Toggle/Stat, TabBar, TopBar, Atmosphere, Stamps
  i18n/          en.ts (source), ar.ts, tr.ts, ru.ts — typed, so a missing key fails typecheck
  data/          api.ts (DataApi interface), mockApi.ts, supabaseApi.ts, rules.ts, seed.ts
  lib/           slots.ts (slot calculation), time.ts (Famagusta time helpers), motion, install
  screens/       client screens and the booking wizard
  admin/         owner dashboard (lazy-loaded)
  sw.ts          offline worker
supabase/
  migrations/    schema, row-level security, functions, seed
  functions/     signup edge function
docs/            DEPLOY.md, HANDOFF.md, build notes, screens/ (from `npm run screens`)
```

A hidden UI kit page lives at `/kit`.

Build notes: [docs/DECISIONS.md](docs/DECISIONS.md) records every judgement call and why, [docs/PROGRESS.md](docs/PROGRESS.md) tracks the build phases, and [docs/REVIEW.md](docs/REVIEW.md) is the code review whose fixes are in place.

## Credits and licence

- The visual style is inspired by [Raycast](https://www.raycast.com)'s dark interface. This project is not affiliated with Raycast, and no Raycast code or assets are used.
- Fonts: Inter, Geist Mono and IBM Plex Sans Arabic, self-hosted through Fontsource, under the SIL Open Font License.
- Icons: [Lucide](https://lucide.dev) (ISC).

Code released under the [MIT licence](LICENSE): use it, change it and sell it, with no warranty. The AM BARBER name and logo are not part of that licence; use your own.
