# AM BARBER · Barber Studio

A phone-first booking app (PWA) for a single barber who works in a private studio and at clients' homes. Clients book a visit, see their appointments and collect loyalty stamps; the owner runs the day from a dashboard.

- **Client side:** Home, a 5-step (studio) or 6-step (home visit) booking wizard, My bookings, Profile with loyalty card.
- **Owner dashboard** (`/admin`): live agenda, clients, services, settings.
- **Languages:** English (default), Arabic (right-to-left), Turkish, Russian.
- **Time zone:** every slot and calendar rule runs in `Asia/Famagusta`, whatever the device's zone.
- **Currency:** Turkish lira, shown as `750 ₺`.

Stack: Vite, React 18, TypeScript (strict), React Router, plain CSS with custom properties and CSS Modules, `@supabase/supabase-js`, `lucide-react`, `vitest`, `vite-plugin-pwa`. Fonts are self-hosted through Fontsource.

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

## Connect Supabase

Full steps are in [supabase/README.md](supabase/README.md). In short:

1. Create a Supabase project.
2. Run the two migrations in `supabase/migrations/` (CLI: `supabase db push`, or paste them into the SQL Editor in order).
3. Deploy the sign-up edge function: `supabase functions deploy signup`, set `ALLOWED_ORIGINS` to your site's address (required), set up the Cloudflare Turnstile human check (required: `TURNSTILE_SECRET_KEY` on the function and `VITE_TURNSTILE_SITE_KEY` on the site), turn off Supabase's own email sign-ups, and add `/reset` to the allowed redirect URLs for password resets.
4. Create `.env.local` from `.env.example`:

   ```
   VITE_SUPABASE_URL=https://<project-ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=<anon public key>
   ```

5. Restart the dev server. The app switches to the Supabase adapter (`src/data/supabaseApi.ts`) automatically.

Never commit real keys: `.env.local` is git-ignored. The anon key is safe in the browser because row-level security protects every table; the service role key is only used inside the edge function.

## Make an account the owner

Sign up in the app with the barber's email, then run in the Supabase SQL Editor:

```sql
update public.profiles
set role = 'owner'
where id = (select id from auth.users where email = 'barber@example.com');
```

Sign out and back in. Profile now shows **Open the dashboard**, and `/admin` opens. Everyone else is redirected away from `/admin`, and clients cannot change their own role.

## Deploy to Cloudflare Pages

1. Push this repository to GitHub or GitLab.
2. In Cloudflare: **Workers & Pages → Create → Pages → Connect to Git**, pick the repository.
3. Build settings:
   - Framework preset: **None** (or Vite)
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Environment variable `NODE_VERSION` = `20` (or newer)
4. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` under **Settings → Environment variables** (Production and Preview). Leave them out to deploy a mock-mode demo. Also set `VITE_SITE_URL` to the public address (no trailing slash): WhatsApp and other apps only show the share image when its URL is absolute. Also required with Supabase: `VITE_TURNSTILE_SITE_KEY` for the sign-up human check.
5. Deploy. `public/_redirects` (`/* /index.html 200`) makes deep links such as `/book` and `/admin` work.
6. Add the Pages address (and your custom domain) to the edge function's `ALLOWED_ORIGINS`.

## Replace the placeholders

- **Logo:** `public/img/logo.svg` (favicon) and the `LogoMark` component in `src/ui/Logo.tsx`. App icons in `public/icons/` are generated by `npm run assets` from the same mark; replace them with your own PNGs at the same sizes if you prefer.
- **Barber photo:** drop a portrait JPEG at `public/img/barber.jpg` (about 800×1000). `npm run assets` keeps it unless you pass `-- --force`.
- **Share image:** `public/img/og.jpg` (1200×630).
- **Prices, services, hours, travel fee, barber name and bio, address, Instagram, phone:** all editable in the dashboard.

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
docs/screens/    screenshots from `npm run screens`
```

A hidden UI kit page lives at `/kit`.

`PROGRESS.md` tracks the build phases; `DECISIONS.md` records every judgement call made along the way.
