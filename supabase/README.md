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
```

It uses `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, which Supabase provides to edge functions automatically. The service role key never reaches the browser.

Lock the function to your site's origin(s):

```bash
supabase secrets set ALLOWED_ORIGINS=https://your-site.pages.dev,https://your-domain.com
```

### Sign-up trade-offs (by design)

The brief asks for accounts with no confirmation email and for a clear "email already used" message. That means:

- nobody proves they own the email they sign up with, and
- the sign-up form reveals whether an email already has an account.

The function narrows the abuse surface with input validation, an origin allowlist (`ALLOWED_ORIGINS`) and a per-IP throttle (5 sign-ups per 10 minutes per instance). For a public launch, add a CAPTCHA (for example Cloudflare Turnstile) to the sign-up form and verify its token inside this function before `createUser`; Supabase's built-in Attack Protection covers its own auth endpoints, not custom functions. If you later want proven emails, set `email_confirm: false` in `functions/signup/index.ts` and turn **Confirm email** on.

Recommended in **Authentication → Sign In / Providers → Email**: turn **Confirm email** off and **Allow new users to sign up** off. Sign-ups then only go through the edge function, which applies the app's validation.

## 4. Point the app at Supabase

Create `.env.local` in the project root (it is git-ignored):

```
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon public key>
```

Restart `npm run dev`. The app now uses `src/data/supabaseApi.ts` instead of the mock. For Cloudflare Pages, add the same two variables under **Settings → Environment variables** and redeploy.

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
| `get_busy(day)` – taken ranges only, no client details | public |
| `book(...)` – validates service, mode, hours, window, overlap, reward; computes price and travel fee | signed-in users |
| `cancel_booking(id)` – own future booking, or any booking for the owner | signed-in users |
| `set_booking_status(id, status)`, `customers_overview()`, `reorder_services(ids)` | owner only |
| `loyalty_for(user_id)` – self, or anyone for the owner | signed-in users |
| Realtime on `bookings` for the agenda | `supabase_realtime` publication |
| `signup` edge function | `functions/signup/index.ts` |

### Double-booking protection

`book()` takes a transaction-level advisory lock before checking for overlaps, and the `bookings_no_overlap` exclusion constraint (`tstzrange(starts_at, block_end) &&`, ignoring cancelled rows) makes two overlapping bookings impossible even if the lock were bypassed. `block_end` is the service end plus the home-visit travel buffer.

### Errors

SQL functions raise a short code as the error message (`slot_taken`, `outside_hours`, `no_reward`, …). The adapter maps it to the same `ApiError` codes the mock uses, so the UI shows the same translated message in both modes.
