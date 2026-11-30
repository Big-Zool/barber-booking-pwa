# Supabase backend

Reference for the backend: what each piece does and how it is protected. **To set it up, follow [docs/DEPLOY.md](../docs/DEPLOY.md).**

## Run the app locally against Supabase

Create `.env.local` in the project root (git ignores it) from `.env.example`:

```
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon public key>
VITE_TURNSTILE_SITE_KEY=<site key>
```

Restart `npm run dev`. The app now uses `src/data/supabaseApi.ts` instead of the mock. For sign-up to work locally, add `http://localhost:5173` to the function's `ALLOWED_ORIGINS` and `localhost` to the Turnstile widget's hostnames.

The anon key is safe in the browser because row-level security protects every table. The service role key is only used inside the edge function.

## The sign-up function

`functions/signup/index.ts` creates users that are already confirmed (no confirmation email) and writes their profile row. It refuses every request unless both secrets are set:

- `ALLOWED_ORIGINS`: comma-separated site addresses. This is a browser (CORS) control, not bot protection.
- `TURNSTILE_SECRET_KEY`: every sign-up must carry a valid Cloudflare Turnstile token.

It also needs Supabase's own email sign-ups turned off. Otherwise anyone can register through Supabase's endpoint and skip the function. As a second line of defence, the `profiles` table rejects any account without a phone number of at least six digits, which rolls such a sign-up back.

## What protects sign-up and booking

| Risk | Protection |
| --- | --- |
| One fake account books every slot | `book()` allows at most 3 upcoming bookings per client (`too_many_bookings`) |
| Scripted sign-ups | Mandatory Turnstile check (DEPLOY.md, Part 3); 5 sign-ups per 10 minutes per client address and 3 per hour per email, counted in Postgres (`signup_attempts`) so every function instance shares it. More than 100 sign-ups site-wide in an hour writes a warning to the function logs |
| Someone registers your email first | Password reset (DEPLOY.md, Part 4) |
| Huge names, notes, addresses | Length limits on `profiles` and `bookings`, checked again in `book()` |
| Appointment history scraping | `get_busy(day)` only answers days inside the booking window |

## Sign-up trade-offs (by design)

The brief asks for accounts with no confirmation email and for a clear "email already used" message. That means nobody proves they own the email they sign up with, and the sign-up form reveals whether an email has an account. The protections above limit the damage; to remove the trade-off, set `email_confirm: false` in `functions/signup/index.ts` and turn **Confirm email** on.

## What lives where

| Piece | Where |
| --- | --- |
| Tables `profiles`, `services`, `hours`, `settings` (one row), `bookings` | `migrations/…_schema.sql` |
| Row-level security on every table | same file, "Row-level security" |
| `get_busy(day)` – taken ranges only, no client details, booking window only | public |
| `book(...)` – validates service, mode, hours (as real instants, so daylight-saving days are right), slot grid, window, overlap, per-client cap, reward; computes price and travel fee | signed-in users |
| `cancel_booking(id)` – own future booking, or any booking for the owner | signed-in users |
| `set_booking_status(id, status)`, `customers_overview()`, `reorder_services(ids)` | owner only |
| `loyalty_for(user_id)` – self, or anyone for the owner. A ledger: stamps earned by paid done visits minus `reward_cost` of rewards not cancelled | signed-in users |
| `signup_rate_check(key, max, window)` – durable sign-up throttle | service role only |
| Realtime on `bookings` for the agenda | `supabase_realtime` publication |
| `signup` edge function | `functions/signup/index.ts` |

### Double-booking protection

`book()` takes a transaction-level advisory lock before checking for overlaps, and the `bookings_no_overlap` exclusion constraint (`tstzrange(starts_at, block_end) &&`, ignoring cancelled rows) makes two overlapping bookings impossible even if the lock were bypassed. `block_end` is the service end plus the home-visit travel buffer.

### Errors

SQL functions raise a short code as the error message (`slot_taken`, `outside_hours`, `no_reward`, …). The adapter maps it to the same `ApiError` codes the mock uses, so the UI shows the same translated message in both modes.
