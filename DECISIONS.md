# Decisions

One line per judgement call made while building.

- The design reference files that were in the folder (DESIGN.md, theme.css, tokens.json, variables.css) moved to `docs/reference/`; the brief's section 4 is the source of truth.
- React 18, React Router 6 (BrowserRouter), Vite 5 and vitest 2, so `vite-plugin-pwa` 0.21 is fully supported.
- Every font subset the brief asks for exists in Fontsource (Inter and Geist Mono: latin, latin-ext, cyrillic; Plex Arabic: arabic), so no system fallbacks were needed.
- lucide-react 1.x dropped brand icons, so the Instagram glyph is a small inline SVG in `src/ui/icons.tsx`.
- Locales: en-GB (24-hour clock, Cyprus convention), ar with Latin digits (`ar-u-nu-latn`) so prices and times stay readable, tr-TR, ru-RU.
- Prices and times are wrapped in Unicode left-to-right isolates so "750 ₺" and "14:30" never reorder inside Arabic text.
- The language choice defaults to English (not the browser language), per the brief; an inline script in index.html applies the saved lang/dir before first paint.
- ESLint bans `toUpperCase`/`toLowerCase` so Turkish casing always goes through `toLocale*Case(lang)` or CSS `text-transform` with a `lang` attribute.
- Bookings get an extra `block_end` column (service end, plus the travel buffer for home visits). Overlap checks and the exclusion constraint use `[starts_at, block_end)`, so the buffer survives later settings changes.
- The travel buffer is blocked after a home visit only (the brief's setting says "after").
- Every slot must start at least 30 minutes from now, in the UI and on the server alike; the booking window is today plus the next `days_ahead - 1` days.
- Loyalty stamps count done, non-reward bookings that started after the last redeemed reward was created; cancelling a reward booking gives the reward back.
- A free cut zeroes the service price only; the travel fee still applies on home visits.
- Cancelled bookings free their time; booked, done and no-show bookings hold it.
- Sign-in failures return one code for "unknown email" and "wrong password" so the form does not reveal which emails have accounts.
- Mock mode seeds an owner and two demo clients (credentials in `src/data/seed.ts` and the README) and places a few upcoming bookings relative to today so the agenda is never empty; the barber name, bio and address are placeholders.
- Deleting a service sets `service_id` to null on old bookings (they keep price and time); the UI shows a dash for the name.
- In the booking wizard a tap selects and advances after 260ms so the selection pop is visible; a "Continue" button also appears when a step already has a choice, for keyboard users and people stepping back.
- The breadcrumb chips above each step are buttons that jump back to that step.
- "I come to you" opens `/book?mode=home`, which preselects home and starts at the service step.
- The booking draft lives in sessionStorage (survives refresh and the inline sign-in); it is cleared after a successful booking, and stale parts (hidden service, past slot, day outside the window) are dropped on restore.
- The dashboard agenda strip shows the previous 3 days plus the booking window, so the owner can mark yesterday's visits done or no-show.
- Owner cancellations use the same `cancel_booking` path as clients (owner may cancel any booked visit).
- Settings `<input type="time">` follows the browser's own 12/24-hour display; the stored value is always HH:MM.
- The bio is one free-text field (as in the brief's `settings` table), so it is shown as written in every language.
- Security review follow-ups: booking draft and last-confirmed booking are wiped from sessionStorage on sign-out; `/confirmed` only renders a booking that belongs to the signed-in user and forgets it after one view; `?next=` redirects only accept same-origin paths (`src/lib/nav.ts`, tested).
- Motion: top bar and tab bar have their own `view-transition-name`, so they stay still during screen cross-fades and the tab pill's spring stays visible (the new tab bar is a live capture).
- Reduced motion keeps fades only: movement keyframes are redefined as opacity fades inside the media query, loops (atmosphere, live dot, sheen, shimmer) stop, ripples are hidden and transform transitions are dropped.
- Supabase: profile rows are created by the `signup` edge function and, as a fallback, by an `on_auth_user_created` trigger (always role `client`). Owners are promoted in the SQL editor only; clients hold column-level UPDATE on `full_name` and `phone` alone.
- Owner reads bookings directly (RLS select); every booking write, owner included, goes through a security-definer function.
- `services.sort` reordering goes through a `reorder_services(ids)` function so one tap is one atomic update.
- The migrations were checked on a local PostgreSQL 18 with stubs for `auth.users`, `auth.uid()`, the anon/authenticated roles and the realtime publication: booking rules, overlap, buffer, reward, RLS isolation and role-escalation all behaved as specified.
