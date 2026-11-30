# Decisions

One line per judgement call made while building.

- The design reference files that were in the folder (DESIGN.md, theme.css, tokens.json, variables.css) were kept locally in `docs/reference/` (not in the repository); the brief's section 4 is the source of truth.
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
- PWA uses vite-plugin-pwa's `injectManifest` with a hand-written `src/sw.ts`: Workbox's `generateSW` bundling step hung indefinitely on this machine (Node 23 / Windows), even in a minimal standalone call. Behaviour is the same: precached shell + woff2 fonts, SPA navigation fallback.
- The worker caches only public catalogue reads (services, hours, settings) network-first; auth, bookings, profiles and functions are network-only and never written to Cache Storage, so personal data does not linger on shared devices.
- Placeholder images (barber photo, share image, app icons) are generated by `npm run assets` with the local Chrome/Edge through playwright-core, so no browser download is needed.
- `npm run size` checks first-load JavaScript against the 200 KB gzip budget (currently about 89 KB); the dashboard, the kit page and both data adapters are lazy chunks.
- Accessibility: breadcrumb chips and segmented-control options now have 44px hit areas; the barber photo uses the barber's name as alt text.
- Security review follow-ups: the signup function accepts an `ALLOWED_ORIGINS` allowlist and throttles per IP; anonymous visitors only read active services. Accounts created already confirmed and the explicit "email already used" message stay, because the brief requires them; `supabase/README.md` spells out the trade-off.
- Phase 12 walk (136 screenshots, 17 screens × 4 languages × 390/1280px): the automated checks found no horizontal overflow, page errors or wrong `lang`/`dir`. The one clipped label was the Russian dashboard tab "Расписание"; the tab now says "График" (the Agenda page heading keeps "Расписание").
- Text inputs and textareas default to `dir="auto"`, and owner-entered texts on Home (barber name, bio, address) carry `dir="auto"`, so Latin names and addresses keep their punctuation in the right place inside the Arabic UI.
- Turkish uppercase eyebrows were checked live: CSS `text-transform` with `lang="tr"` renders "EVE HİZMET" with the dotted capital İ.
- Full-page screenshots show the floating tab bar mid-page; that is how headless full-page capture treats `position: fixed`, not a layout bug.

## After the code review (REVIEW.md)

- Loyalty is now a ledger, not a timestamp watermark: stamps = paid done visits minus `reward_cost` of reward bookings that are not cancelled. A visit marked done early can no longer count twice, surplus stamps roll over, and cancelling any reward refunds exactly what it cost. This replaces the earlier "since the last redeemed reward" rule.
- A client may hold at most 3 upcoming bookings (`too_many_bookings`); the owner is exempt. Three is a guess at a sensible limit for one barber; it is the constant in `book()` and `MAX_ACTIVE_BOOKINGS` in `src/data/rules.ts`.
- Bookings must start on a whole minute on the slot grid counted from opening time; off-grid or out-of-hours starts both answer `outside_hours`.
- Opening hours, slots and the "fits before closing" check use real instants (elapsed time), so daylight-saving days in Asia/Famagusta give no duplicate, missing or over-running slots.
- `get_busy(day)` answers only days inside the booking window, and looks past midnight by the travel buffer.
- Closed days may keep any times in the database (`check (not is_open or close_time > open_time)`); the Settings form resets a closed day with unusable times to 08:00–21:00 before saving, and clamps numbers to the database's ranges.
- Sign-up function: fails closed without `ALLOWED_ORIGINS`; client address read from `cf-connecting-ip` / `x-real-ip`; throttle counted in Postgres and applied only to well-formed requests, answering `rate_limited` with `Retry-After`; optional Turnstile check. Which header carries the client address should be confirmed in the function logs after the first deploy.
- Password reset added (`/reset`): signed out it sends a link, and the link lands signed-in on the same page to choose a new password. The answer never says whether the email has an account. In mock mode no mail is sent.
- The mock adapter now mirrors the database on: who can list hidden services, booking caps, length limits, un-cancel overlap, service/hours/settings validation, and nulling `service_id` on delete.
- Not changed, by choice: cross-tab double booking in mock mode (localStorage has no lock; the review rated it acceptable for a demo); `email_taken` stays explicit because the brief requires that message; a transient profile-read failure still shows as signed out in Supabase mode.
- `Kbd` no longer forces left-to-right; only pure counters ("3 / 6") pass `dir="ltr"`, so Arabic phrases inside chips read correctly.
- Sign-up throttling no longer trusts the client address alone (a header can be forged): it also limits 3 attempts per email per hour, counted in Postgres. Site-wide, more than 100 sign-ups in an hour is refused only while Turnstile is not configured (there is no other ceiling then); once `TURNSTILE_SECRET_KEY` is set it becomes a log warning, because a hard site-wide limit would let one attacker block every real customer.
- Changing a password while signed in asks for the current password and verifies it; only a session opened by a reset link may skip that, and that state comes solely from Supabase's `PASSWORD_RECOVERY` event, never from the URL.
- Turnstile is mandatory for sign-up on the real backend (owner's decision): the function refuses everyone without `TURNSTILE_SECRET_KEY` and refuses any sign-up without a valid token. This supersedes the notes above about an optional check and a conditional site-wide ceiling; site-wide volume is now only a log warning. Mock mode has no server to verify a token, so it has no check.
- Docs reorganised for a hand-off: the README is the overview with screenshots, `docs/DEPLOY.md` is the ordered setup guide (Supabase, Cloudflare Pages and Turnstile depend on each other, so it is one guide, not two), `docs/HANDOFF.md` lists what the owner and the deployer exchange, `supabase/README.md` is the backend reference, and the build notes moved into `docs/`.
- Published as an open-source template (MIT). AM BARBER stays as the example brand; `docs/CUSTOMIZE.md` lists every placeholder, and the README credits Raycast's interface as the style inspiration. The live site deploys only from a protected `main`. Commits use the owner's GitHub no-reply address.
