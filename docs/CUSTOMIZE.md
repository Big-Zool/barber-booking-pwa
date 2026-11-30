# Make it your own

This repository ships as **AM BARBER**, a real barber studio in Famagusta, Cyprus. Use it as a working example: everything below is a placeholder you replace with your own business. Please do not publish a site under the AM BARBER name or logo.

Work through the list before your first deploy. After each change, run `npm run dev` and look at the result in demo mode.

## 1. Name

The name appears in a few fixed places. Search the project for `AM BARBER` to find them all:

| File | What |
| --- | --- |
| `src/ui/Logo.tsx` | `BRAND_NAME` (top bar and footer) |
| `src/i18n/en.ts`, `ar.ts`, `tr.ts`, `ru.ts` | `homeLink`, `rights` (footer), `installBody` (the "add to home screen" prompt), in every language |
| `index.html` | page title, description, share title, iPhone home-screen title |
| `vite.config.ts` | app manifest: `name`, `short_name`, `description` (the name under the icon on a phone) |
| `scripts/gen-assets.mjs` | the text drawn on the generated share image |
| `package.json` | `name` (internal only) |

## 2. Logo, icons and photos

| File | Size | Notes |
| --- | --- | --- |
| `public/img/logo.svg` | square | favicon |
| `src/ui/Logo.tsx` → `LogoMark` | | the mark in the top bar (inline SVG) |
| `public/icons/*.png` | 192, 512, maskable 512, Apple 180 | phone home-screen icons. `npm run assets` regenerates them from the mark, or replace the PNGs at the same sizes |
| `public/img/barber.jpg` | about 800×1000, portrait | photo on the home screen. `npm run assets` keeps your photo unless you pass `-- --force` |
| `public/img/og.jpg` | 1200×630 | image shown when the link is shared (WhatsApp, Instagram, …) |

`npm run assets` needs Chrome or Edge installed.

## 3. Colours

All colours are design tokens in `src/styles/tokens.css`. The accent is `--coral` (`#ff6363`) with its dark tint `--ember`. Glows and tints also use it as `rgba(255, 99, 99, …)` in a few CSS files and in the logo, so search the project for `ff6363` and `255, 99, 99` when you change it. `theme_color` and `background_color` in `vite.config.ts` colour the phone's status bar and splash screen.

## 4. Business details

The barber's name and bio, address, city, phone, Instagram, services, prices, opening hours, home visits, travel fee, booking window and loyalty target are **all editable in the owner dashboard** (`/admin`). You only need to change the files if you want different starting values:

- With Supabase: `supabase/migrations/20261126000002_seed.sql`, before running it.
- In demo mode: `src/data/seed.ts` (also the demo accounts).

## 5. Time zone

Every slot and calendar rule runs in one time zone, `Asia/Famagusta`. To change it, replace it in both places **before running the migrations**:

- `src/lib/time.ts`: `TZ`
- `supabase/migrations/20261126000001_schema.sql`: every `'Asia/Famagusta'`

Use an [IANA zone name](https://en.wikipedia.org/wiki/List_of_tz_database_time_zones) such as `Europe/London`. The app handles daylight saving itself. Then run `npm run test`: a few tests name Famagusta dates, and you may need to update their expected values.

## 6. Currency

Prices are whole numbers shown as `750 ₺` (Turkish lira).

- `src/i18n/format.ts`: `price()` formats every amount. Change the symbol, and its position if your currency goes in front.
- `src/i18n/*.ts`: the `(₺)` in the dashboard's price and travel-fee labels.
- `src/i18n/i18n.test.ts`: the price tests.

## 7. Languages

English, Arabic (right-to-left), Turkish and Russian are built in, and English is the default.

- **Change text:** edit `src/i18n/en.ts` and the same key in the other languages.
- **Add a language:** copy `en.ts` to e.g. `de.ts` and translate it, then add it to `LANGS` and `LOCALE` in `src/i18n/types.ts` and register it in `src/i18n/index.tsx`. TypeScript fails the build if a key is missing.
- **Remove a language:** take it out of the same places.

## 8. Look and feel

The visual style is inspired by Raycast's dark interface: a near-black canvas, one warm accent, hairline borders and key-cap details. The code and assets are original, but if you want your own identity, start with the colours (section 3) and the fonts in `src/styles/fonts.css`.
