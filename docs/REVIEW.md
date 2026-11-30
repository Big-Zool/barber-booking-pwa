# Codebase Review — AM BARBER

Reviewed against `README.md`, `DECISIONS.md`, and `supabase/README.md` (`BUILD_PROMPT.md` is not present in the repository). All findings are ordered by the seven requested review areas. Every finding includes severity, file and line, a concrete failure example, and a suggested fix.

---

## 1. Booking Correctness

**Summary:** In Supabase, two clients **cannot** double-book an overlapping `[starts_at, block_end)` range — `book()` acquires a transaction-level advisory lock (`pg_advisory_xact_lock(hashtext('amb.book'))`) before checking overlaps, and the `bookings_no_overlap` GiST exclusion constraint (`where (status <> 'cancelled')`) enforces non-overlap atomically at the storage layer (including concurrent `set_booking_status()` calls). However, there are bugs in near-midnight buffer queries, DST handling in `Asia/Famagusta`, timestamp/step validation, and mock-mode status transitions.

### 1.1 Ghost slots near midnight when a home-visit buffer crosses into the next day
- **Severity:** Medium
- **Location:** `supabase/migrations/20261126000001_schema.sql:169-182`, `src/data/mockApi.ts:278-287`, `src/screens/Book.tsx:90-102`
- **What goes wrong:** `get_busy(day)` only returns bookings with `starts_at < (day + 1) 00:00` in `Asia/Famagusta`. If the shop stays open late (e.g., Day 1 closes at `23:55`, Day 2 opens at `00:00`) and Day 2 already has a booking at `00:05–00:35`, `get_busy(Day 1)` omits that booking. A client booking a 30-minute home visit with a 30-minute travel buffer on Day 1 sees `23:20` as available (`block_end` = `00:20` on Day 2). Clicking Confirm fails in `book()` with `slot_taken`, bounces back to the time step, reloads `get_busy(Day 1)`, and shows `23:20` as available again in a loop.
- **Suggested fix:** Extend the upper bound of `get_busy(day)` by `settings.home_buffer_min`:
  ```sql
  and b.starts_at < (((day + 1)::timestamp at time zone 'Asia/Famagusta') + make_interval(mins => (select home_buffer_min from public.settings limit 1)))
  ```
  Mirror the same `+ db.settings.home_buffer_min * MIN` extension to `to` in `src/data/mockApi.ts:282`.

### 1.2 Spring-forward DST in `Asia/Famagusta` emits duplicate slots and out-of-hours slots; fall-back skips an hour
- **Severity:** Medium
- **Location:** `src/lib/time.ts:57-65`, `src/lib/slots.ts:35-41`, `supabase/migrations/20261126000001_schema.sql:228-236`, `src/data/rules.ts:62-68`
- **What goes wrong:** `Asia/Famagusta` observes DST (EET `+02:00` ↔ EEST `+03:00`).
  1. **Spring forward** (e.g., Sunday `2026-03-29`, clocks jump `03:00 → 04:00` at `01:00Z`): if the owner opens Sunday before `04:00`, `zonedToUtc('2026-03-29', 180)` (`03:00`) computes `off1 = +3h`, lands on `00:00Z` (`02:00+02`), recomputes `off2 = +2h`, and returns `01:00Z` (`04:00+03`) — the exact same UTC instant as `zonedToUtc('2026-03-29', 240)` (`04:00`). `computeSlots` emits `04:00, 04:15, 04:30, 04:45` **twice**, causing duplicate React keys (`key={ms}` in `Book.tsx:315`) and duplicate buttons. Worse, if `close_time` is `04:00`, `t = 03:30` with a 30-min cut passes `t + 30 <= 240` in `computeSlots`, converts to `04:30+03` (past closing), and fails with `outside_hours` on confirm.
  2. **Wall-clock vs elapsed end time:** Both `schema.sql:231` and `rules.ts:65` check `v_start_min + duration_min <= close_min` in wall-clock minutes rather than checking `v_end`'s actual local time. Across spring forward (`02:30+02` + 45 min = `04:15+03`), `150 + 45 = 195 <= 240` (`04:00`) passes even though the appointment ends at `04:15` local time.
  3. **Fall back** (e.g., `2026-10-25`, `03:00–03:59` occurs twice): `zonedToUtc` always resolves `03:00..03:45` to the second occurrence (`+02:00`), skipping the first `03:00–03:59+03:00` hour.
- **Suggested fix:** Generate slots in real UTC milliseconds between `zonedToUtc(day, open)` and `zonedToUtc(day, close)` stepping by `stepMin * 60_000` (eliminating non-existent times, covering both occurrences on fall-back, and ensuring monotonic unique `ms` keys). In `book()` and `planBooking()`, compare `p_starts_at >= open_ts` and `v_end <= close_ts` using actual zoned `timestamptz` bounds (`(v_day + v_h.open_time) at time zone 'Asia/Famagusta'` and `(v_day + v_h.close_time) at time zone 'Asia/Famagusta'`).

### 1.3 `book()` and `planBooking()` truncate seconds and do not enforce `slot_step_min` alignment
- **Severity:** Medium
- **Location:** `supabase/migrations/20261126000001_schema.sql:205,230-233`, `src/data/rules.ts:63-65`
- **What goes wrong:** `v_start_min` (`extract(hour)*60 + extract(minute)`) and `localMinutes(start)` discard seconds and milliseconds, and neither function checks alignment to `settings.slot_step_min`.
  - **Example 1 (closing-time overrun):** With `close_time = '21:00'` and a 30-min service, calling `rpc('book', { p_starts_at: '2026-12-01T20:30:59+02:00', ... })` computes `v_start_min = 1230`, passes `1230 + 30 <= 1260`, and creates a booking ending at `21:00:59`.
  - **Example 2 (calendar fragmentation):** A client calling `rpc('book')` directly with `10:07:00` for a 30-min service blocks `[10:07, 10:37)`, knocking out four 15-min slots (`09:45`, `10:00`, `10:15`, `10:30`) instead of two.
- **Suggested fix:** Reject non-zero seconds/subseconds (`date_trunc('minute', p_starts_at) <> p_starts_at`) and require `((v_start_min - open_min) % v_set.slot_step_min) = 0` in both `book()` and `planBooking()`.

### 1.4 Un-cancelling a booking in mock mode skips overlap validation
- **Severity:** Medium
- **Location:** `src/data/mockApi.ts:366-374`
- **What goes wrong:** `mockApi.setBookingStatus(id, status)` directly sets `b.status = status` without checking whether another active booking now occupies `[starts_at, block_end)`. Example: Client A books `14:00–14:30` and cancels; Client B books `14:00–14:30`; calling `setBookingStatus(bookingA.id, 'booked')` succeeds in mock mode and creates two overlapping active bookings (whereas Supabase raises `slot_taken` via `bookings_no_overlap`).
- **Suggested fix:** Before setting `status !== 'cancelled'` in `mockApi.setBookingStatus`, check `db.bookings.some((x) => x.id !== b.id && holdsTime(x) && overlaps(...))` and throw `new ApiError('slot_taken')`.

### 1.5 Stale "today" and 30-minute lead cutoff in `/book` across midnight or idle tabs
- **Severity:** Low
- **Location:** `src/screens/Book.tsx:45,66,100`
- **What goes wrong:**
  1. `days` (`Book.tsx:45`) is memoized with `[settings]` only. If a client leaves `/book` open across `00:00` `Asia/Famagusta`, "Today" remains yesterday; selecting it submits an expired date that fails with `outside_window`.
  2. `slots` (`Book.tsx:100`) evaluates `now: Date.now()` once when `busyQ.data` loads. Leaving step 4 open for 20 minutes leaves slots inside the 30-minute lead cutoff clickable, causing `in_past` errors on confirm.
  3. Draft restoration (`Book.tsx:66`) only drops slots with `Date.parse(n.slot) < Date.now()`, not `< Date.now() + MIN_LEAD_MIN * 60_000`, so a draft 10 minutes from now survives to Confirm before failing.
- **Suggested fix:** Use `MIN_LEAD_MIN * 60_000` in line 66, and refresh a minute-aligned clock tick (or `visibilitychange` listener) in `Book.tsx` so `days` and `computeSlots` stay current across midnight and idle periods.

---

## 2. Access Rules (RLS Policies & `SECURITY DEFINER` Functions)

**Summary:** Table isolation is solid: a signed-in client **cannot** read or modify another client's bookings or profile, cannot change their own `role` (column-level `grant update (full_name, phone)` plus `revoke insert, update, delete`), and **cannot** reach owner-only RPCs (`customers_overview`, `set_booking_status`, `reorder_services`) or mutate `services`/`hours`/`settings`. Every table has RLS enabled, every `SECURITY DEFINER` function sets `search_path = public`, and `_loyalty` / `handle_new_user` have `EXECUTE` revoked from `public, anon, authenticated`. Several gaps remain:

### 2.1 `loyalty_for(p_user)` guard bypasses `not_allowed` when `p_user` is `NULL`
- **Severity:** Low
- **Location:** `supabase/migrations/20261126000001_schema.sql:314`
- **What goes wrong:**
  ```sql
  if p_user <> auth.uid() and not public.is_owner() then raise exception 'not_allowed'; end if;
  ```
  In SQL three-valued logic, calling `rpc('loyalty_for', { p_user: null })` as a signed-in client evaluates `NULL <> auth.uid()` to `NULL`, bypassing the `if` guard and executing `_loyalty(NULL)`. Because `bookings.customer_id` is `NOT NULL`, this returns `(0, target, false)` rather than leaking another user's data, so impact is low, but the authorization predicate is logically broken.
- **Suggested fix:** Change `p_user <> auth.uid()` to `p_user is distinct from auth.uid()` (and reject `p_user is null`).

### 2.2 `bookings` and `profiles` have no server-side text length limits or active-booking caps
- **Severity:** High
- **Location:** `supabase/migrations/20261126000001_schema.sql:16-17,73-74,184-268`
- **What goes wrong:** `profiles` allows direct authenticated `UPDATE (full_name, phone)` with only `length(btrim(...)) > 0`, and `book()` accepts unbounded `p_address` and `p_note` with no limit on how many concurrent active bookings a single client may hold.
  - **Example:** A signed-in client can call `PATCH /rest/v1/profiles` with a multi-megabyte `full_name`/`phone` or call `rpc('book')` with a huge `p_address`, degrading or breaking the owner's `/admin/clients` and `/admin` agenda loads. Even more critically, a single signed-in client can call `rpc('book')` repeatedly and reserve every open slot for the next 30 days (`days_ahead`), completely blocking all real customers from booking.
- **Suggested fix:** Add `check` constraints (`length(full_name) <= 120`, `length(phone) <= 40`, `length(coalesce(address, '')) <= 500`, `length(coalesce(note, '')) <= 500`) and enforce a per-client cap on future `booked` appointments inside `book()` (e.g., max 3 active upcoming bookings per client, raising a new error code such as `too_many_bookings`).

### 2.3 Direct Supabase Auth signup bypasses `signup` edge function if default project setting is not disabled
- **Severity:** Medium
- **Location:** `supabase/migrations/20261126000001_schema.sql:354-375`, `supabase/README.md:50`
- **What goes wrong:** New Supabase projects enable Email sign-ups by default. If a deployer misses the single sentence in `supabase/README.md:50` to turn off "Allow new users to sign up", any user can register directly via Supabase's `/auth/v1/signup` endpoint with the public `anon` key, bypassing the `signup` edge function's validation, origin allowlist, and rate limit. The fallback trigger `handle_new_user()` then creates a `profiles` row with `phone = '-'` (`schema.sql:365`), allowing bookings with no reachable phone number.
- **Suggested fix:** Enforce a real phone check on `profiles` (`length(regexp_replace(phone, '\D', '', 'g')) >= 6`) or document turning off public Auth sign-ups as a mandatory numbered deployment step (not a "Recommended" note) and verify it with a smoke check.

### 2.4 `get_busy(day)` allows unauthenticated scraping of arbitrary historical dates
- **Severity:** Low
- **Location:** `supabase/migrations/20261126000001_schema.sql:169-182`
- **What goes wrong:** `get_busy(day)` is granted to `anon` with no bounds on `day`. Anyone can query every past date for the lifetime of the business to reconstruct daily appointment counts, busy hours, and infer home visits (whose `end_at - start_at` includes `home_buffer_min`).
- **Suggested fix:** Restrict `get_busy(day)` to the active booking window (`day between (now() at time zone 'Asia/Famagusta')::date and ((now() at time zone 'Asia/Famagusta')::date + (select greatest(days_ahead, 1) - 1 from public.settings limit 1))`), returning empty outside that window.

### 2.5 `is_owner()` is not revoked from `public` / `anon`
- **Severity:** Low
- **Location:** `supabase/migrations/20261126000001_schema.sql:380-390`
- **What goes wrong:** PostgreSQL grants `EXECUTE` on new functions to `PUBLIC` by default. Unlike the other functions on lines 380–387, `is_owner()` is only `grant execute ... to authenticated` without `revoke execute ... from public, anon`, so `anon` can invoke it via RPC. It returns `false` for `anon` (since `auth.uid()` is `NULL`), so there is no data leak, only defense-in-depth inconsistency.
- **Suggested fix:** Add `revoke execute on function public.is_owner() from public, anon;`.

### 2.6 `agenda()` in `supabaseApi` does not fail for non-owners (RLS filters silently)
- **Severity:** Low
- **Location:** `src/data/supabaseApi.ts:173-183`
- **What goes wrong:** Unlike `customers_overview()`, `agenda()` queries `bookings` directly via PostgREST. RLS prevents clients from seeing anyone else's bookings (`customer_id = auth.uid() or public.is_owner()`), so dashboard data of other clients is **not** leaked, but calling `api.agenda()` as a client silently returns the client's own bookings instead of rejecting with `not_allowed`.
- **Suggested fix:** Either wrap `agenda()` in an owner-only RPC or keep direct RLS reads and document/align `mockApi.agenda()` if intended (see Section 4).

---

## 3. Signup Edge Function (`supabase/functions/signup/index.ts`)

**Summary:** Neither the origin allowlist nor the rate limiter is sound for production.

### 3.1 `X-Forwarded-For` rightmost IP extraction targets the proxy IP, causing global lockout or easy bypass
- **Severity:** Critical
- **Location:** `supabase/functions/signup/index.ts:50-52`
- **What goes wrong:**
  ```ts
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',').at(-1)?.trim() || 'unknown';
  ```
  Supabase Edge Functions sit behind Cloudflare and Supabase's edge gateway. The rightmost entry in `X-Forwarded-For` is typically an **edge/proxy hop IP** (or `'unknown'` if absent), not the end user's IP.
  - **Concrete failure (DoS on all legitimate users):** All users routed through the same Cloudflare/Supabase PoP share a single `5 requests / 10 minutes` bucket. Five sign-up attempts (including failed validation attempts) from anyone lock out every new legitimate customer for 10 minutes with a generic `"Something went wrong"` error (`code: 'unknown'`).
- **Suggested fix:** Read the edge-overwritten client IP header (`req.headers.get('cf-connecting-ip') ?? req.headers.get('x-real-ip')`, verifying in Supabase logs which header the deployed project sets) and move rate limiting to durable shared storage (e.g., Postgres table / Upstash Redis / Cloudflare Rate Limiting rule) rather than an in-memory `Map`.

### 3.2 In-memory per-isolate rate limiter is ineffective in serverless and resets completely on overflow
- **Severity:** High
- **Location:** `supabase/functions/signup/index.ts:24-39,52`
- **What goes wrong:**
  1. `const hits = new Map<string, number[]>()` only lives in one Deno isolate's memory. Supabase Edge Functions scale across multiple isolates and recycle on cold starts, so the limit is neither global nor persistent.
  2. Line 33 (`if (hits.size > MAX_KEYS) hits.clear();`) wipes **all** rate-limit state at once if >10,000 keys accumulate, resetting active throttles to zero.
  3. Line 52 runs `throttled(ip)` **before** request validation, so typos in email/password consume the user's 5-request quota, and HTTP `429` returns `{ code: 'unknown' }` with no `Retry-After` header or translated UI message.
- **Suggested fix:** Persist rate-limit counters outside isolate memory (e.g., a small rate-limit table updated via a Postgres RPC using the service role, or Cloudflare WAF rate limiting), return a dedicated `rate_limited` error code + `Retry-After` header, and only increment on valid requests (or apply a looser bucket to malformed requests).

### 3.3 Origin allowlist is trivially spoofable outside browsers and fails open when unset
- **Severity:** High
- **Location:** `supabase/functions/signup/index.ts:8-21,49`
- **What goes wrong:**
  1. **Non-browser bypass:** `Origin` is only enforced by browsers. Any automated client can simply set the `Origin` header to the public Cloudflare Pages URL and pass line 49.
  2. **Fail-open default:** If `ALLOWED_ORIGINS` is unset or empty (`ALLOWED.length === 0`), line 14 returns `Access-Control-Allow-Origin: *` and line 49 skips origin checking completely.
  3. **Trailing-slash footgun:** Setting `ALLOWED_ORIGINS=https://site.pages.dev/` (with a trailing slash) fails exact string equality against browser `Origin: https://site.pages.dev`, blocking all legitimate signups with `403`.
- **Suggested fix:** Fail **closed** (return `500` / refuse requests) when `ALLOWED_ORIGINS` is unset in production, normalize entries by stripping trailing slashes (`.replace(/\/+$/, '')`), and treat `ALLOWED_ORIGINS` strictly as a CORS control — not as bot protection.

### 3.4 What an attacker can still do (even with origin check and rate limit fixed)
- **Severity:** Critical
- **Location:** `supabase/functions/signup/index.ts:77-88`, `supabase/migrations/20261126000001_schema.sql:184-268`, `src/screens/AuthForm.tsx`
- **What goes wrong:** Because accounts are created pre-confirmed without email verification or CAPTCHA:
  1. **Calendar Exhaustion (Complete Business DoS):** Creating just **one** unverified account lets an attacker call `rpc('book')` in a loop and book every slot across all 30 days (`~1,000` bookings), completely blocking real clients. The dashboard has no bulk cancel or block-user control.
  2. **Permanent Email Squatting / Account Lockout:** An attacker can register a victim's real email (or the barber's email before owner promotion) with an attacker-chosen password. Because `AuthForm.tsx` has **no password-reset ("Forgot password") flow**, the real owner of that email is permanently blocked from registering or signing in.
  3. **Account Flooding & Dashboard Degradation:** Without a CAPTCHA (e.g., Cloudflare Turnstile) and durable rate limit, automated signups can fill `auth.users` and `public.profiles`, exhausting Supabase MAU limits and slowing `/admin/clients` (which loads all clients unpaginated via `customers_overview()`).
  4. **Email Enumeration:** Line 85 returns `409 { code: 'email_taken' }` (documented as intentional in `DECISIONS.md:42`), enabling account probing.
- **Suggested fix:**
  1. Enforce a per-user active booking cap in `book()` (e.g., max 2–3 upcoming bookings) so a single fake account cannot wipe out the calendar.
  2. Require a server-verified CAPTCHA token (Cloudflare Turnstile) in `signup/index.ts` before `admin.auth.admin.createUser()`.
  3. Add a password-reset flow (`sb.auth.resetPasswordForEmail`) so legitimate email owners can reclaim squatted addresses (and recover forgotten passwords).

### 3.5 JSON `null` body causes an unhandled crash without CORS headers; 72-char password check uses UTF-16 length instead of UTF-8 bytes
- **Severity:** Low
- **Location:** `supabase/functions/signup/index.ts:54-64,71`
- **What goes wrong:**
  1. Sending `null` as the JSON body succeeds in `await req.json()`, then `body.full_name` throws `TypeError: Cannot read properties of null`, returning an unhandled 500 without CORS headers.
  2. Line 71 checks `password.length > 72`, which counts UTF-16 code units, not UTF-8 bytes. A 40-character Arabic or Russian password is 80 UTF-8 bytes, passing line 71 and hitting bcrypt's 72-byte truncation/rejection inside Supabase Auth.
- **Suggested fix:** Check `if (!body || typeof body !== 'object' || Array.isArray(body)) return json(400, { code: 'unknown' });` and check `new TextEncoder().encode(password).length > 72`.

---

## 4. Mock vs Supabase Adapter Differences

Every behavioral difference between `src/data/mockApi.ts` and `src/data/supabaseApi.ts` (+ `schema.sql` / `signup/index.ts`):

| # | Method / Area | Mock (`src/data/mockApi.ts`) | Supabase (`src/data/supabaseApi.ts` + SQL/Edge) | Severity & Concrete Impact |
|---|---|---|---|---|
| 1 | `updateProfile` | Calls `await notifyAuth()` (`mockApi.ts:263`), updating `useData().user`. | Does **not** fire `onAuthChange` (`supabaseApi.ts:109-118`). `Profile.tsx:122` ignores the return value. | **High:** In Supabase, saving profile changes leaves `user` stale; Save stays enabled and navigating away/back reverts displayed name/phone until reload. |
| 2 | `setBookingStatus` | Never checks overlap (`mockApi.ts:366-374`). | `bookings_no_overlap` raises `exclusion_violation` → `'slot_taken'` (`schema.sql:301`). | **Medium:** Mock permits overlapping active bookings when un-cancelling; Supabase rejects them. |
| 3 | `agenda` | Calls `await owner()` (`mockApi.ts:354`), throwing `ApiError('not_allowed')` for clients/anon. | Queries `bookings` directly (`supabaseApi.ts:173-183`); RLS silently returns own bookings for clients or `[]` for anon. | **Low:** Different error vs empty/filtered return contract for non-owners. |
| 4 | `listServices({ includeInactive: true })` | Returns all inactive services to any caller, even signed-out (`mockApi.ts:270`). | RLS returns only active services to `anon`, active + own-history services to clients, and all services only to owner (`schema.sql:139-144`). | **Low:** Mock exposes hidden services to anonymous/client callers. |
| 5 | `signIn` error mapping | Only throws `'invalid_email'` or `'wrong_password'` (`mockApi.ts:237-247`). | Maps **every** `signInWithPassword` error (network failure, 500, 429 rate limit) to `'wrong_password'` (`supabaseApi.ts:101`), and if `loadUser()` returns `null`, throws `'unknown'` while leaving the auth session signed in (`supabaseApi.ts:102-103`). | **Medium:** Outages/rate limits falsely tell users their password is wrong. |
| 6 | `signUp` validation & atomicity | No max length checks, no rate limit, single atomic write (`mockApi.ts:224-236`). | Edge function enforces length caps (`120`/`40`/`254`/`72`), origin allowlist, IP throttle; then `supabaseApi.ts:95` runs a separate `signIn` call (if `signIn` fails transiently, user exists and retry returns `email_taken`). | **Medium:** Different validation failures and partial-failure behavior. |
| 7 | `saveService` | No validation (`mockApi.ts:394-407`); updating an unknown `id` **inserts a new row**. | Postgres enforces `name_en` non-blank, `price >= 0`, `duration_min` in `5..600` (`schema.sql:24,32-33`); unknown `id` throws `'unknown'` (`supabaseApi.ts:196`); create does non-atomic `SELECT sort` + `INSERT` (`supabaseApi.ts:200-204`). | **Medium:** Invalid durations (e.g., `700`) work in mock and fail in Supabase. |
| 8 | `deleteService` & `Booking.service_id` | Leaves deleted UUID on `bookings.service_id` (`mockApi.ts:408-413`). | `ON DELETE SET NULL` sets `bookings.service_id = null` (`schema.sql:67`), violating `Booking.service_id: string` in `src/data/types.ts:59`. | **Low:** Type mismatch (`string` vs `string | null`) in Supabase mode. |
| 9 | `saveHours` | No validation (`mockApi.ts:422-427`); accepts `close_time <= open_time` and `""`. | Postgres rejects `close_time <= open_time` **even when `is_open = false`** (`schema.sql:44`) and rejects `""` as invalid `time`. | **High:** Saving closed days with reversed times or blank time inputs works in mock but fails in Supabase. |
| 10 | `saveSettings` | No validation (`mockApi.ts:428-433`). | Postgres enforces `travel_fee >= 0`, `home_buffer_min` `0..240`, `slot_step_min` `5..120`, `days_ahead` `1..365`, `loyalty_target` `1..50` (`schema.sql:51-55`). | **Medium:** Out-of-range settings work in mock and fail in Supabase. |
| 11 | `book` concurrency & bad input | No cross-tab lock; `NaN` `starts_at` throws `'outside_hours'` (`rules.ts:54`). | `pg_advisory_xact_lock` + exclusion constraint; invalid timestamp string raises Postgres `22007` → `'unknown'`. | **Low:** Concurrency/error-code mismatch. |
| 12 | `getBusy` ordering | Unsorted (`mockApi.ts:278-287`). | Ordered by `starts_at` (`schema.sql:181`). | **Low:** Subtle ordering difference (both work with `computeSlots`). |
| 13 | `onAuthChange` & `signOut` | Fires synchronously in the same tab only (no cross-tab auth sync). | Cross-tab sync via Supabase Auth, but deferred via `setTimeout(..., 0)` (`supabaseApi.ts:78`), leaving `user` briefly non-null after `await signOut()`. | **Low:** Timing difference on sign-out and cross-tab sign-in. |
| 14 | `subscribeBookings` | Broadcasts to all tabs via `BroadcastChannel` with no owner check (`mockApi.ts:172-177`). | Uses a single fixed Supabase Realtime channel `'agenda-bookings'` (`supabaseApi.ts:227`) governed by RLS. | **Medium:** Channel-name collision on rapid re-subscribe in Supabase (see Section 7.4). |
| 15 | `getSession` on transient error / empty `settings` | Always reads localStorage and seeds defaults. | `loadUser()` returns `null` if `profiles` fetch fails (`supabaseApi.ts:59`); `getSettings()` / `loyalty()` throw `'unknown'` if `settings` has 0 rows. | **Medium:** Transient DB error makes user appear signed out in Supabase. |

---

## 5. Loyalty: Can a Free Cut Be Earned or Redeemed Twice?

**Answer: YES — a paid cut can be double-counted toward two rewards, and under early completion a free cut can be redeemed repeatedly (infinitely when `loyalty_target = 1`). Conversely, clients can also unfairly lose earned stamps and cancelled rewards.**

### 5.1 Comparing paid `starts_at` against reward `created_at` allows double-counting and repeated free-cut redemptions
- **Severity:** Critical
- **Location:** `supabase/migrations/20261126000001_schema.sql:111-125`, `src/data/rules.ts:86-94`, `src/admin/Agenda.tsx:210-218`
- **What goes wrong:** `_loyalty()` and `loyaltyFrom()` find `last_reward = max(created_at)` of non-cancelled reward bookings, then count every paid `done` booking where `b.starts_at > last_reward`:
  ```sql
  and b.status = 'done'
  and not b.reward_used
  and (lr.at is null or b.starts_at > lr.at)
  ```
  Because `Agenda.tsx:210` shows the **Done** button for upcoming bookings (and `set_booking_status` allows marking any booking `done` at any time), whenever the barber marks a visit `done` before its scheduled `starts_at` (e.g., client arrived 10 minutes early and finished early, or barber clicks Done ahead of time):
  - **Concrete example 1 (double-counted stamp, `loyalty_target = 5`):** Client has 4 done cuts and arrives early for cut #5 scheduled at `15:00`. Barber finishes and clicks **Done** at `14:55`. Client immediately opens the app at `14:56` and redeems their free cut (`R1`, `created_at = 14:56`). Afterward, `_loyalty()` checks `b.starts_at > lr.at`: cut #5 (`15:00 > 14:56`) **still counts**, so the client immediately starts at **1/5 stamps** instead of `0/5` — cut #5 was earned twice (once for `R1`, and again toward `R2`).
  - **Concrete example 2 (infinite free cuts, `loyalty_target = 1` — allowed in Settings `min={1}`):** Same scenario: after redeeming `R1` at `14:56`, cut #1 (`starts_at = 15:00 > 14:56`) still makes `available = true`. The client can book `R2` at `14:57`, `R3` at `14:58`, etc. — redeeming unlimited free cuts before `15:00`. (With `loyalty_target = 5`, the same infinite loop occurs if 5 future visits are marked done early.)
- **Suggested fix:** Replace the timestamp watermark (`b.starts_at > max(created_at)`) with an explicit stamp balance. Add `reward_cost integer not null default 0` on `bookings` (set to `v_set.loyalty_target` inside `book()` whenever `p_use_reward` is true, under `pg_advisory_xact_lock`). Compute:
  ```sql
  earned  = count(*) filter (where status = 'done' and not reward_used)
  spent   = coalesce(sum(reward_cost) filter (where reward_used and status <> 'cancelled'), 0)
  balance = greatest(earned - spent, 0)
  stamps  = least(balance, target)
  available = balance >= target
  ```
  Apply the identical formula in `src/data/rules.ts:86-94` and `src/data/mockApi.ts:303-318`.

### 5.2 Redeeming wipes all surplus stamps above `loyalty_target`, and cancelling an older reward permanently destroys it
- **Severity:** High
- **Location:** `supabase/migrations/20261126000001_schema.sql:111-125`, `src/data/rules.ts:86-94`
- **What goes wrong:** Two additional failures of the `max(created_at)` watermark:
  1. **Surplus stamps erased:** Client earns 5 stamps (reward ready), forgets to toggle "Use my free cut" on visits #6 and #7 (both marked `done`), and redeems on visit #8 (`created_at = today`). Because `starts_at < today` for visits #6 and #7, all 7 stamps are wiped to `0` instead of leaving `2/5`.
  2. **Cancelled earlier reward lost:** Client redeems Free Cut `R1` on Nov 1 for a Nov 25 slot, completes 5 more paid cuts (Nov 2–10), redeems Free Cut `R2` on Nov 12 for Nov 14 (attends `R2`), and then cancels `R1` on Nov 20. `max(created_at)` of remaining non-cancelled rewards is still `R2` (`Nov 12`), so `stamps = 0` and `R1` is **permanently lost** — contradicting `DECISIONS.md:16` ("cancelling a reward booking gives the reward back").
- **Suggested fix:** The `earned - spent` ledger with `reward_cost` proposed in **5.1** fixes both bugs automatically: surplus stamps roll over (`7 - 5 = 2`), and cancelling *any* reward booking (`R1` or `R2`, in any order) removes its `reward_cost` from `spent` and restores the reward.

### 5.3 Cross-tab double redemption in mock mode
- **Severity:** Low
- **Location:** `src/data/mockApi.ts:289-323`
- **What goes wrong:** In mock mode, `book()` awaits `sleep(latency)` (160ms) before loading/saving `localStorage` with no cross-tab lock; two browser tabs clicking Confirm concurrently can both read `available = true` and both redeem the free cut. (In Supabase, `pg_advisory_xact_lock(hashtext('amb.book'))` serializes `book()` calls and prevents this.)
- **Suggested fix:** Acceptable for localStorage demo mode, or re-read `storage.getItem(DB_KEY)` right before `save(db)` and use `navigator.locks` when available.

---

## 6. Languages (Missing Keys, Arabic RTL, Turkish `i`/`İ`, Clipped Russian)

**Missing keys check:** TypeScript enforces exact key parity (`Dict = Shape<typeof en>`) across `en.ts`, `ar.ts`, `tr.ts`, and `ru.ts`, so no dictionary is missing a translation key and all four plural objects (`home.loyaltyBody`, `loyalty.remaining`, `admin.clients.count`, `admin.clients.visits`) include the CLDR plural categories needed for Arabic (`zero/one/two/few/many/other`) and Russian (`one/few/many/other`). Note, however, that `i18n.test.ts:39` only tests plural categories on `admin.clients.visits` (not the other 3 plural entries), `common.offline` is translated in all 4 languages but never rendered, and `auth.errors` / `book.errors` lack dedicated messages for `429` rate-limiting or `not_allowed`/`not_signed_in`.

### 6.1 Turkish casing: `"Barber Studio"` renders as `"BARBER STUDİO"` with dotted `İ`
- **Severity:** Medium
- **Location:** `src/ui/Logo.tsx:5,31-34`, `src/ui/Logo.module.css:4`
- **What goes wrong:** `BRAND_SUB = 'Barber Studio'` has `text-transform: uppercase` in `Logo.module.css:4` but no `lang="en"` attribute. When `<html lang="tr">` is active, CSS uppercases the English word `Studio` using Turkish rules into **`BARBER STUDİO`** in the top bar and footer of every screen (visible in `docs/screens/tr-390-home.jpg` and `docs/screens/tr-390-admin-agenda.jpg`).
- **Suggested fix:** Add `lang="en"` to `<span className={s.words} lang="en">` in `src/ui/Logo.tsx:31`.

### 6.2 Turkish casing: Client search breaks on `I`/`İ`/`ı`/`i` across languages
- **Severity:** Medium
- **Location:** `src/admin/Clients.tsx:18,21`
- **What goes wrong:** Search lowercases both the query and client names with `toLocaleLowerCase(lang)`.
  - **Example 1 (Turkish UI):** A client is named `"Igor Petrov"`. The owner types `"igor"`. `'Igor'.toLocaleLowerCase('tr')` produces `'ıgor'` (dotless `ı`), which does not contain `'igor'`, so the client disappears from search results.
  - **Example 2 (English UI):** A client is named `"İsmail Kaya"`. `'İsmail'.toLocaleLowerCase('en')` produces `'i\u0307smail'` (decomposed `i` + combining dot), which does not match `"ismail"`.
- **Suggested fix:** Normalize both name and query for search by mapping `İ → i`, `I → i`, `ı → i` (and stripping combining diacritics via `.normalize('NFKD').replace(/\p{Mn}/gu, '')`) alongside the locale match.

### 6.3 Arabic RTL: Dashboard `Stat` values align left while their labels align right
- **Severity:** Medium
- **Location:** `src/ui/Controls.module.css:70`, `src/ui/Controls.tsx:79-85`
- **What goes wrong:** `.statValue` sets `direction: ltr; unicode-bidi: isolate; text-align: start;`. Because `direction: ltr` is on `.statValue` itself, `text-align: start` resolves to **`left`**, not `right`. In Arabic (`docs/screens/ar-390-admin-agenda.jpg`), `3` is pushed to the left edge of the first column right next to `1,600 ₺`, visually detached from its right-aligned label `الحجوزات`.
- **Suggested fix:** Add `[dir='rtl'] .statValue { text-align: end; }` in `src/ui/Controls.module.css` (or apply `direction: ltr; unicode-bidi: isolate;` only to an inner `<span>` inside `.statValue`).

### 6.4 Arabic RTL: `.kbd` forces `direction: ltr`, scrambling Arabic travel-fee, duration, and client-count pills
- **Severity:** Medium
- **Location:** `src/ui/Badge.module.css:36-37`, `src/screens/Home.tsx:93-96,120`, `src/screens/Book.tsx:247`, `src/admin/Clients.tsx:29`, `src/admin/Services.tsx:71`
- **What goes wrong:** `.kbd` globally applies `direction: ltr; unicode-bidi: isolate;`. While appropriate for `5 / 5`, `<Kbd>` is also used for Arabic phrases:
  - `Home.tsx:93`: `+ رسوم التنقل · 200 ₺` renders visually as `· رسوم التنقل +` / `200 ₺` (`docs/screens/ar-390-home.jpg`).
  - `Home.tsx:120` / `Book.tsx:247`: `30 د` renders LTR (`30` on the left, `د` on the right in `docs/screens/ar-390-book-2-service-home.jpg`) instead of Arabic RTL order.
  - `Clients.tsx:29`: `5 عملاء` renders LTR (`5` left, `عملاء` right).
- **Suggested fix:** Remove `direction: ltr;` from `.kbd` in `Badge.module.css` and pass `dir="ltr"` only on numeric-ratio `<Kbd>` usages (`5 / 5`, `2 / 6`).

### 6.5 Arabic RTL: Client phone link in `/admin/clients` aligns to the left edge of the card
- **Severity:** Low
- **Location:** `src/admin/Admin.module.css:115`, `src/admin/Clients.tsx:58-60`
- **What goes wrong:** `.phone` has `display: inline-flex; direction: ltr;` inside `.client` (`flex-direction: column`, default `align-items: stretch`). Because `direction: ltr` flips the link's flex main axis to left-to-right, the phone icon and number snap to the **left** edge of the card while the client name and metadata sit on the **right** (`docs/screens/ar-390-admin-clients.jpg`).
- **Suggested fix:** Remove `direction: ltr` from `.phone`, add `align-self: flex-start;` on `.phone`, and wrap only `{c.phone}` in `<span className="ltr-num">` (matching `Home.tsx:223`).

### 6.6 Arabic RTL: Footer Instagram handle renders as `ambarber@`, copyright reorders, and Latin addresses scramble punctuation
- **Severity:** Low
- **Location:** `src/screens/Home.tsx:204,229`, `src/admin/Agenda.tsx:198`, `src/screens/BookingCard.tsx:33`, `src/screens/book/Summary.tsx:22`
- **What goes wrong:**
  1. `Home.tsx:204` renders `<span>@{handle}</span>` without `dir="ltr"`, so in Arabic (`docs/screens/ar-390-home.jpg`) the neutral `@` moves to the trailing side: **`ambarber@`**.
  2. `Home.tsx:229` renders `© {year} AM BARBER · Barber Studio` in RTL as **`AM BARBER · Barber Studio 2026 ©`**.
  3. `Agenda.tsx:198`, `BookingCard.tsx:33`, and `Summary.tsx:22` concatenate Latin `b.address` directly into an Arabic string without `dir="auto"` isolation, causing commas and the `·` separator to reorder (`Sample street 12, flat 3, · زيارة منزلية` in `docs/screens/ar-390-admin-agenda.jpg`).
- **Suggested fix:** Wrap `@handle` and the copyright line in `<span className="ltr-num">` / `dir="ltr"`, and render `b.address` inside its own `<bdi dir="auto">{b.address}</bdi>` element rather than template-string concatenation.

### 6.7 Clipped / overflowing Russian (and Turkish) text on narrow mobile widths (`≤360px`) and long values
- **Severity:** Medium
- **Location:** `src/ui/TabBar.module.css:16,54-61`, `src/admin/Admin.module.css:22,39,50,112,118`, `src/screens/Book.module.css:6-20,56,66,68`, `src/ui/Controls.module.css:70`
- **What goes wrong:** `scripts/screens.mjs` only tests `390px` and `1280px`, missing several narrow-phone and real-data clipping cases:
  1. **Admin tab bar (`TabBar.module.css:54-61`):** At `360px` viewport (standard Android width), each of the 5 admin tabs has ~`55px` inner width. Russian **`"Настройки"`** (and Turkish **`"Müşteriler"`**) overflows and truncates with `…` (`Настрой…`). At `320px`, client tab **`"Мои записи"`** and Turkish **`"Randevularım"`** also clip.
  2. **Client reward badge (`Admin.module.css:112,118`):** `.rewardFlag` sets `white-space: nowrap` for the 23-character Russian string **`"Есть бесплатная стрижка"`** inside `.clientTop` (`display: flex; justify-content: space-between` with no `flex-wrap: wrap` and no `min-width: 0` on `.clientName`). Any realistic long Russian name (e.g., `"Александр Константинов"`) either wraps into narrow vertical fragments or overflows the card on a `390px` phone.
  3. **Agenda / booking day chips (`Admin.module.css:39,50`, `Book.module.css:56,66,68`):** Fixed `width: 56px` (Agenda) and `68px` (Book) barely contain Russian **`"Сегодня"`** and **`"Выходной"`** at default font size (`docs/screens/ru-390-admin-agenda.jpg`, `ru-390-book-3-day.jpg`), and clip under any OS font-scale increase.
  4. **Revenue stat overflow (`Admin.module.css:22`, `Controls.module.css:70`):** `.stats` is a fixed `1fr 1fr` grid with `32px` `.statValue`. On a busy day or "All upcoming" in TRY (e.g., `125 000 ₺`), the Russian/TRY value overflows its ~163px column on a 390px phone.
  5. **Booking breadcrumb chips (`Book.module.css:6-20`):** In `docs/screens/ru-390-book-6-confirm-reward.jpg`, the `16:30` chip is visibly clipped mid-character (`16:3(`) at the right edge with `scrollbar-width: none` and no fade/wrap cue; with a longer Russian service name like `"Окрашивание или осветление"`, both date and time chips disappear off-screen.
- **Suggested fix:** Use `flex-wrap: wrap` on `.clientTop` (and `min-width: 0` on `.clientName`), `min-width: 60px` / `72px` with auto growth on day chips, `font-size: clamp(22px, 6.5vw, 32px)` on `.statValue`, slightly tighter tab-bar padding/font (`10px` on `max-width: 370px`), and either `flex-wrap: wrap` or a subtle horizontal scroll fade mask on `.chips`.

---

## 7. Anything Else That Would Break in Production

### 7.1 `Book.tsx` immediately erases the `"Someone just took that time"` error message on `slot_taken` / `in_past`
- **Severity:** High
- **Location:** `src/screens/Book.tsx:74-81,127-134`
- **What goes wrong:** In `confirm()`:
  ```ts
  setError((t.book.errors as Record<string, string>)[c] ?? t.common.error);
  if (c === 'slot_taken' || c === 'in_past') {
    setDraft((d) => ({ ...d, slot: null }));
    goTo(steps.indexOf('time')); // line 77 calls setError(null)!
    busyQ.reload();
  }
  ```
  `goTo()` unconditionally calls `setError(null)` on line 77, **wiping the error set 3 lines earlier**. Concrete example: two clients click Confirm for `14:00` at the same time; Client B loses the race, gets bounced back to "Pick a time" with **no alert banner** explaining why their booking didn't go through.
- **Suggested fix:** Add a `keepError?: boolean` parameter to `goTo(i, { keepError = false })` and pass `{ keepError: true }` on line 132 (or call `setError(...)` *after* `goTo(...)`).

### 7.2 Updating profile details in Supabase mode never updates React `user` state
- **Severity:** High
- **Location:** `src/screens/Profile.tsx:104,122`, `src/data/supabaseApi.ts:109-118`
- **What goes wrong:** `DetailsForm` calls `await api.updateProfile(v)` and ignores the returned `SessionUser`, relying on `onAuthChange` to update `DataProvider`'s `user`. That works in `mockApi.ts:263` (which calls `notifyAuth()`), but `supabaseApi.updateProfile` only updates `public.profiles` — it never triggers `sb.auth.onAuthStateChange`. In production:
  - After clicking "Save changes", the button stays enabled (`dirty === true`), and navigating to another tab and back reverts the form to the old name/phone until a full browser reload.
- **Suggested fix:** In `Profile.tsx:122`, destructure `setUser` from `useData()` and call `setUser(await api.updateProfile(v))`. Also keep an internal listener set in `supabaseApi` if other components should react to profile updates.

### 7.3 Swallowed `reloadPublic()` failure traps `/book` and `/admin/settings` in infinite skeletons
- **Severity:** High
- **Location:** `src/data/context.tsx:45`, `src/screens/Book.tsx:140-148`, `src/admin/Settings.tsx:34`, `src/screens/Home.tsx:111,173`
- **What goes wrong:** `DataProvider` runs `reloadPublic().catch(() => {});`. If the initial fetch fails (brief cellular drop on first load, Supabase cold-start timeout, or unseeded `settings` table), `pub` remains `null` permanently with no error UI and no retry trigger (`t.common.retry` exists in all 4 dictionaries but is unused). Users see endless loading skeletons on `/book` and `/admin/settings`.
- **Suggested fix:** Store `pubError` in `DataProvider` and render an `EmptyState` with a `t.common.retry` button calling `reloadPublic()` whenever `pubError` is set and `!pub`.

### 7.4 `Settings.tsx` and `Services.tsx` fail with generic errors on valid-looking admin edits in Supabase
- **Severity:** High
- **Location:** `src/admin/Settings.tsx:37,44,51-52,84-92,108-125`, `src/admin/Services.tsx:141,222`, `supabase/migrations/20261126000001_schema.sql:33,44,51-55`
- **What goes wrong:**
  1. **Closed-day hours trap:** `Settings.tsx:44` only checks `close_time > open_time` for `h.is_open`, but `schema.sql:44` enforces `check (close_time > open_time)` on **all** rows including closed days. If the owner enters `21:00–09:00` on Monday, then toggles Monday closed (hiding the time inputs), clicking Save fails in Postgres with a generic error and no way to see which hidden day caused it.
  2. **Cleared time inputs:** Clearing `<input type="time">` sets `""`; `minutesOf("")` returns `0`, bypassing client validation and failing Postgres `time` parsing.
  3. **Unclamped maximums with `noValidate`:** `<form noValidate>` disables HTML `max` checks, and `num()` / `ServiceEditor.save()` only clamp minimums. Entering `home_buffer_min = 300`, `days_ahead = 400`, `loyalty_target = 60`, or `duration_min = 700` fails Postgres `check` constraints with a generic error.
  4. **Partial save:** `Settings.tsx:51-52` saves hours and settings in two separate requests; if `saveHours` succeeds and `saveSettings` fails, the DB is left half-updated and `reloadPublic()` is skipped.
- **Suggested fix:** Change `schema.sql:44` to `check (not is_open or close_time > open_time)`, validate `HH:MM` format before submitting, clamp upper bounds in `Settings.tsx` (`home_buffer_min <= 240`, `days_ahead <= 365`, `loyalty_target <= 50`) and `Services.tsx` (`duration_min <= 600`), and show field-level errors.

### 7.5 Realtime channel re-subscribe race on language change and dishonest "Live" indicator
- **Severity:** Medium
- **Location:** `src/admin/Agenda.tsx:46-64,97-100`, `src/data/supabaseApi.ts:225-236`
- **What goes wrong:**
  1. `Agenda.tsx:63` includes `t` in the `useEffect` dependency array. Switching language runs cleanup (`void sb.removeChannel(channel)` — async) and immediately calls `sb.channel('agenda-bookings')` with the **same hardcoded channel name**, which can race channel teardown in `@supabase/supabase-js` and silently kill live updates (the same race happens under React 18 `<StrictMode>`).
  2. `subscribeBookings` ignores channel connection state (`SUBSCRIBED`, `CHANNEL_ERROR`, `CLOSED`), so the pulsing "Live" badge (`Agenda.tsx:97-100`) keeps showing "Live" even when offline or disconnected.
  3. On every `insert`, `Agenda.tsx:57` runs an extra redundant `api.agenda(...)` query right after `await reload.current()` just to read the client's name for the toast.
- **Suggested fix:** Use a unique channel name per subscription (`agenda-bookings-${crypto.randomUUID()}`), keep `t` in a `useRef` so language switches do not tear down the WebSocket, surface connection state to toggle the "Live" indicator, and read the inserted customer name from the reloaded agenda data instead of firing a second query.

### 7.6 `sw.ts` immediate `skipWaiting()` + `cleanupOutdatedCaches()` without an ErrorBoundary can white-screen lazy routes after a deploy
- **Severity:** Medium
- **Location:** `src/sw.ts:11-15`, `src/App.tsx:17-18,32-66`
- **What goes wrong:** When a new build is deployed while a user already has the app open, `self.skipWaiting()` + `clientsClaim()` + `cleanupOutdatedCaches()` evicts old hashed JS chunks (`AdminApp-*.js`, `supabaseApi-*.js`). Navigating to `/admin` from the still-open old `index.html` requests the deleted chunk, receives `index.html` via `public/_redirects` (`text/html`), and fails with `Failed to fetch dynamically imported module`. Because `src/App.tsx` has no React `ErrorBoundary` or `vite:preloadError` handler, the entire app crashes to a blank black screen.
- **Suggested fix:** Add a top-level React `ErrorBoundary` with a reload button, and listen for `window.addEventListener('vite:preloadError', () => window.location.reload())` (or prompt before `skipWaiting()`).

### 7.7 Relative `og:image` URL breaks WhatsApp / social link previews
- **Severity:** Medium
- **Location:** `index.html:12`
- **What goes wrong:** `<meta property="og:image" content="/img/og.jpg" />` uses a relative path. WhatsApp, Telegram, Facebook, and X require an absolute `https://...` URL for Open Graph images; relative paths are ignored, so shared links render without the preview image.
- **Suggested fix:** Use the canonical production URL (e.g., inject via a Vite env variable `VITE_SITE_URL` into `index.html` at build time) so `og:image` is `https://<your-domain>/img/og.jpg`.

### 7.8 Unhandled promise rejection when reordering services fails
- **Severity:** Low
- **Location:** `src/admin/Services.tsx:42-50`
- **What goes wrong:** `move()` optimistically reorders `q.data` and awaits `api.reorderServices(...)` with no `try/catch`. On a network failure, it leaves the UI showing the wrong order and logs an unhandled promise rejection.
- **Suggested fix:** Wrap `await api.reorderServices(...)` in `try/catch`, show `toast.show(t.common.error, 'error')`, and call `q.reload()` on failure.

### 7.9 `supabaseApi.ts` error classification uses loose substring matching and drops auth/RLS codes
- **Severity:** Low
- **Location:** `src/data/supabaseApi.ts:40-44`
- **What goes wrong:** `CODES.find((c) => msg === c || msg.includes(c))` only checks custom error strings; standard PostgREST/Postgres auth and permission errors (`42501` RLS violation, `PGRST301` expired JWT) fall through to `'unknown'` instead of `'not_allowed'` or `'not_signed_in'`.
- **Suggested fix:** Check `e.code` (`'42501'` → `'not_allowed'`, `'PGRST301'` / `'401'` → `'not_signed_in'`, `'23P01'` → `'slot_taken'`) before falling back to exact message matching on `CODES`.

---

## Five Things to Fix First

1. **Fix the loyalty ledger (`supabase/migrations/20261126000001_schema.sql:104-126`, `src/data/rules.ts:86-94`):** Replace the `b.starts_at > max(reward.created_at)` watermark with an explicit `earned - spent` balance using a `reward_cost` column on `bookings`. This eliminates double-counted/infinite free cuts on early completion, stops wiping surplus stamps, and ensures cancelling any reward booking returns it.
2. **Harden signup & add a per-user active booking cap (`supabase/functions/signup/index.ts`, `supabase/migrations/20261126000001_schema.sql:184-268`):** Cap active upcoming bookings per client inside `book()` (stopping one fake account from booking out all 30 days), fix client IP extraction + move rate limiting out of isolate memory, fail closed when `ALLOWED_ORIGINS` is unset, add Turnstile CAPTCHA verification, and add a password-reset flow so squatted emails aren't permanently locked out.
3. **Fix `Profile.tsx` + `supabaseApi.updateProfile()` stale user state (`src/screens/Profile.tsx:122`, `src/data/supabaseApi.ts:109-118`):** Call `setUser(await api.updateProfile(v))` so profile edits actually persist in the UI in Supabase mode.
4. **Fix `Book.tsx` erasing `slot_taken` / `in_past` errors and add `reloadPublic()` error recovery (`src/screens/Book.tsx:74-81,127-134`, `src/data/context.tsx:45`):** Stop `goTo()` from clearing the error banner when bouncing back to the time picker, and render a retry state if initial public data fails to load.
5. **Fix `Asia/Famagusta` DST/midnight booking edge cases and admin `Settings` save traps (`src/lib/time.ts`, `src/lib/slots.ts`, `supabase/migrations/20261126000001_schema.sql:44,179,205-236`, `src/admin/Settings.tsx`):** Extend `get_busy(day)` by `home_buffer_min` across midnight, generate slots in UTC ms (fixing duplicate spring-forward slots), enforce whole-minute/step alignment in `book()`, and relax the `hours` check constraint to `not is_open or close_time > open_time` while clamping numeric inputs in Settings/Services.
