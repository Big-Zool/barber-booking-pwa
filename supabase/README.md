# Supabase setup

The app runs on local mock data until two environment variables are set. These steps switch it to a real Supabase project.

## 1. Create the project

1. Create a project at [supabase.com](https://supabase.com). Pick the region closest to Cyprus (Frankfurt works well).
2. In **Project Settings → API**, copy the **Project URL** and the **anon public** key.

## 2. Run the migrations

With the [Supabase CLI](https://supabase.com/docs/guides/cli):

```bash
supabase login
supabase link --project-ref <your-project-ref>
supabase db push
```

Without the CLI: open **SQL Editor** and run, in order:

1. `migrations/20261126000001_schema.sql` (tables, row-level security, functions, realtime)
2. `migrations/20261126000002_seed.sql` (six services, opening hours, settings)

## 3. Deploy the sign-up function

The `signup` edge function creates users that are already confirmed (no confirmation email) and writes their profile row.

```bash
supabase functions deploy signup
supabase secrets set ALLOWED_ORIGINS=https://your-site.pages.dev,https://your-domain.com
```

`ALLOWED_ORIGINS` is **required**: without it the function refuses every request. A trailing slash is fine. It is a browser (CORS) control, not bot protection; scripts can send any `Origin` they like.

It uses `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, which Supabase provides to edge functions automatically. The service role key never reaches the browser.

### 3a. Turn off direct sign-ups (required)

In **Authentication → Sign In / Providers → Email**:

1. Turn **Allow new users to sign up** off. Otherwise anyone can register through Supabase's own endpoint and skip the function's validation, origin list and rate limit.
2. Leave **Confirm email** off (accounts are created confirmed by the function).

Check it worked: this must answer with an error, not a new user.

```bash
curl -s -X POST "https://<project-ref>.supabase.co/auth/v1/signup" \
  -H "apikey: <anon key>" -H "Content-Type: application/json" \
  -d '{"email":"probe@example.com","password":"probe-12345"}'
```

As a second line of defence, the `profiles` table rejects any account without a phone number of at least six digits, which rolls such a sign-up back.

### 3b. Password reset (required for "Forgot password?")

1. **Authentication → URL Configuration**: set **Site URL** to your site and add `https://your-site/reset` to **Redirect URLs**.
2. **Authentication → Emails**: the default "Reset password" template works. For real traffic, connect your own SMTP sender (the built-in one is rate-limited to a few mails per hour).

The reset link signs the person in and lands on `/reset`, where they choose a new password. This is also how the real owner of an email address takes back an account someone else registered with it.

### 3c. Human check (required)

Sign-up does not work until this is done: the function refuses every request without the secret, and refuses any sign-up without a valid token.

1. In the Cloudflare dashboard, open **Turnstile** and add a widget for your site's domain (add `localhost` too if you want to test locally). It gives you a **site key** and a **secret key**.
2. `supabase secrets set TURNSTILE_SECRET_KEY=<secret key>`
3. Add `VITE_TURNSTILE_SITE_KEY=<site key>` to the site's environment variables (and to `.env.local`), then redeploy.

Most visitors only see a small box that ticks itself.

### What protects sign-up and booking

| Risk | Protection |
| --- | --- |
| One fake account books every slot | `book()` allows at most 3 upcoming bookings per client (`too_many_bookings`) |
| Scripted sign-ups | Mandatory Turnstile check (3c); 5 sign-ups per 10 minutes per client address and 3 per hour per email, counted in Postgres (`signup_attempts`) so every function instance shares it. More than 100 sign-ups site-wide in an hour writes a warning to the function logs |
| Someone registers your email first | Password reset (3b) |
| Huge names, notes, addresses | Length limits on `profiles` and `bookings`, checked again in `book()` |
| Appointment history scraping | `get_busy(day)` only answers days inside the booking window |

### Sign-up trade-offs (by design)

The brief asks for accounts with no confirmation email and for a clear "email already used" message. That means nobody proves they own the email they sign up with, and the sign-up form reveals whether an email has an account. The protections above limit the damage; to remove the trade-off, set `email_confirm: false` in `functions/signup/index.ts` and turn **Confirm email** on.

## 4. Point the app at Supabase

Create `.env.local` in the project root (it is git-ignored):

```
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon public key>
```

Restart `npm run dev`. The app now uses `src/data/supabaseApi.ts` instead of the mock. For Cloudflare Pages, add the same two variables under **Settings → Environment variables**, plus `VITE_SITE_URL` (your public address, used for the share image) and `VITE_TURNSTILE_SITE_KEY` (required, see 3c), then redeploy.

## 5. Make an account the owner

Sign up in the app with the barber's email, then run this in the SQL Editor:

```sql
update public.profiles
set role = 'owner'
where id = (select id from auth.users where email = 'barber@example.com');
```

Sign out and back in. The Profile screen now shows **Open the dashboard**, and `/admin` opens.

Roles cannot be changed from the app: clients may only update their own name and phone.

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
