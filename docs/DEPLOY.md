# Deploying AM BARBER

This guide takes the repository from GitHub to a live site on **Cloudflare Pages** with a real **Supabase** backend. Follow the parts in order: each one needs something from the one before.

Plan on about an hour. You need:

- Access to the GitHub repository.
- A Supabase account and a Cloudflare account. Ideally both belong to the business, with you invited as a member.
- [Node 20+](https://nodejs.org) and the [Supabase CLI](https://supabase.com/docs/guides/cli) on your machine. The CLI is optional: every step also has a dashboard route.
- From the business owner: the items in [HANDOFF.md](HANDOFF.md) (the owner's email, the domain if there is one, and the real contact details).

Nothing secret lives in the repository. Every key goes into the Supabase or Cloudflare dashboard (or a local `.env.local`, which git ignores).

| Value | Where it comes from | Where it goes |
| --- | --- | --- |
| Supabase **Project URL** and **anon public** key | Supabase → Project Settings → API | Cloudflare env vars `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` |
| Turnstile **site key** | Cloudflare → Turnstile | Cloudflare env var `VITE_TURNSTILE_SITE_KEY` |
| Turnstile **secret key** | Cloudflare → Turnstile | Supabase function secret `TURNSTILE_SECRET_KEY` |
| Site address(es) | Cloudflare Pages (and the custom domain) | Supabase secret `ALLOWED_ORIGINS`, Supabase Auth URLs, Cloudflare env var `VITE_SITE_URL`, Turnstile hostnames |
| Service role key | Supabase (automatic) | Only inside the edge function. Never put it anywhere else. |

---

## Part 1. Supabase: database

1. Create a project at [supabase.com](https://supabase.com). Pick the region closest to Cyprus (Frankfurt works well). Save the database password somewhere safe.
2. In **Project Settings → API**, note the **Project URL** and the **anon public** key.
3. Run the migrations.

   With the CLI, from the repository root:

   ```bash
   supabase login
   supabase link --project-ref <project-ref>
   supabase db push
   ```

   Without the CLI: open **SQL Editor** and run these two files, in this order:

   1. `supabase/migrations/20261126000001_schema.sql` (tables, row-level security, functions, realtime)
   2. `supabase/migrations/20261126000002_seed.sql` (six services, opening hours, settings)

4. **Turn off direct sign-ups (required).** In **Authentication → Sign In / Providers → Email**:
   - Turn **Allow new users to sign up** off. Sign-ups must go through the app's `signup` function, which checks the human check, the input and the rate limits.
   - Leave **Confirm email** off. The function creates accounts already confirmed.

## Part 2. Cloudflare Pages: the site

1. In Cloudflare: **Workers & Pages → Create → Pages → Connect to Git**, and pick the repository (yours, or your own fork if you are setting up a different business; do [CUSTOMIZE.md](CUSTOMIZE.md) first).
2. Choose the **project name** carefully: the site address becomes `https://<project-name>.pages.dev`.
3. Build settings:
   - Framework preset: **None** (or Vite)
   - Build command: `npm run build`
   - Build output directory: `dist`
4. Environment variables (**Production** and **Preview**):

   | Name | Value |
   | --- | --- |
   | `NODE_VERSION` | `20` (or newer) |
   | `VITE_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
   | `VITE_SUPABASE_ANON_KEY` | the anon public key |
   | `VITE_SITE_URL` | `https://<project-name>.pages.dev` (no trailing slash; later the custom domain) |
   | `VITE_TURNSTILE_SITE_KEY` | leave empty for now; filled in Part 3 |

5. Deploy. Deep links such as `/book` and `/admin` work thanks to `public/_redirects`.
6. In **Settings → Builds → Branch control**, check that the production branch is `main`. Only what is merged into `main` reaches the live site (see the branch protection in [HANDOFF.md](HANDOFF.md)).

`VITE_` variables are baked in at build time. **After changing any of them, redeploy** (Deployments → ⋯ → Retry deployment).

The site loads now, but sign-up does not work yet. That is expected until Part 4 is done.

## Part 3. Cloudflare Turnstile: the human check (required)

1. In the Cloudflare dashboard, open **Turnstile → Add widget**.
2. Hostnames: `<project-name>.pages.dev`, the custom domain if there is one, and `localhost` if you want to test sign-up locally. Widget mode: **Managed**.
3. Note the **site key** and the **secret key**.
4. Put the site key in the Pages variable `VITE_TURNSTILE_SITE_KEY` and redeploy.

## Part 4. Supabase: sign-up function and auth settings

1. Deploy the function and set its secrets:

   ```bash
   supabase functions deploy signup
   supabase secrets set ALLOWED_ORIGINS=https://<project-name>.pages.dev
   supabase secrets set TURNSTILE_SECRET_KEY=<turnstile secret key>
   ```

   Without the CLI: **Edge Functions → Deploy a new function**, name it `signup`, paste `supabase/functions/signup/index.ts`, and add the two secrets under **Edge Functions → Secrets**.

   - `ALLOWED_ORIGINS` is a comma-separated list of site addresses. Without it the function refuses every request.
   - Without `TURNSTILE_SECRET_KEY` the function also refuses every request.
   - `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided to the function automatically.

2. Password reset. In **Authentication → URL Configuration**:
   - **Site URL**: `https://<project-name>.pages.dev`
   - **Redirect URLs**: add `https://<project-name>.pages.dev/reset`
3. Email sender. The built-in sender only allows a few emails per hour. For real use, connect your own SMTP under **Authentication → Emails → SMTP settings**. The default "Reset password" template is fine.

## Part 5. Make the barber the owner

1. On the live site, sign up with the barber's email address (from [HANDOFF.md](HANDOFF.md)).
2. In the Supabase **SQL Editor**, run:

   ```sql
   update public.profiles
   set role = 'owner'
   where id = (select id from auth.users where email = 'barber@example.com');
   ```

3. Sign out and back in. Profile now shows **Open the dashboard**, and `/admin` opens.

Roles cannot be changed from inside the app.

## Part 6. Fill in the business details

Signed in as the owner, open the dashboard (`/admin`):

- **Settings:** opening hours per weekday, barber name and bio, studio address, phone, Instagram, home visits on/off, travel fee and travel buffer, slot length, how many days ahead clients can book, and how many visits earn a free cut.
- **Services:** names, prices, durations; hide or reorder them.

Images are files in the repository (a code change plus a redeploy):

- Barber photo: `public/img/barber.jpg` (portrait, about 800×1000)
- Share image: `public/img/og.jpg` (1200×630)
- Logo: `public/img/logo.svg` and `src/ui/Logo.tsx`. App icons in `public/icons/` (regenerate with `npm run assets`, or replace the PNGs at the same sizes)

## Part 7. Smoke test

This is the first run against a real Supabase project and a real Turnstile widget, so please go through all of it and report anything that fails. Use a phone for the client steps and a laptop for the owner.

**Sign-up protection**

- [ ] Direct sign-ups are blocked. This must answer with an error, not a new user:

  ```bash
  curl -s -X POST "https://<project-ref>.supabase.co/auth/v1/signup" \
    -H "apikey: <anon key>" -H "Content-Type: application/json" \
    -d '{"email":"probe@example.com","password":"probe-12345"}'
  ```

- [ ] Sign up in the app: the Turnstile box appears and ticks itself, and the account is created and signed in.
- [ ] Rate limit: from the same network, a 6th sign-up within 10 minutes (with different emails) is refused with "Too many attempts". If it is not, the function is not seeing the visitor's real address. Check the function logs and tell the developer.

**Client**

- [ ] Book a studio visit; it shows under My bookings.
- [ ] Book a home visit with an address; the travel fee is added.
- [ ] Cancel a booking.
- [ ] Switch language to Arabic (the layout flips right-to-left), then Turkish and Russian.
- [ ] Forgot password: the email arrives, and the link opens `/reset` and sets a new password.
- [ ] Reload on `/book` and `/bookings`: the page loads, with no 404.
- [ ] Add to home screen (iPhone: Share → Add to Home Screen; Android: Install app). It opens full screen.

**Owner**

- [ ] With `/admin` open on the laptop, book from the phone: the booking appears in the agenda without a refresh, and the agenda shows **Live**.
- [ ] Mark a booking done: the client's loyalty card gains a stamp.
- [ ] Edit a service price and the opening hours; the client side shows the change.

Afterwards, delete the test accounts in **Authentication → Users**. Their profile and bookings are deleted with them.

## Part 8. Custom domain (when there is one)

1. **Pages → Custom domains → Set up a domain.**
2. Add the domain everywhere the Pages address appears:
   - `ALLOWED_ORIGINS`: `supabase secrets set ALLOWED_ORIGINS=https://<project-name>.pages.dev,https://<domain>`
   - Turnstile widget hostnames
   - Supabase **Site URL** (switch to the domain) and **Redirect URLs** (add `https://<domain>/reset`)
   - Pages variable `VITE_SITE_URL=https://<domain>`, then redeploy.

## When something goes wrong

| Symptom | Likely cause |
| --- | --- |
| Site works, but there is no data or it shows the demo accounts note | `VITE_SUPABASE_*` not set, or not redeployed after setting them |
| Sign-up says "Please complete the security check" and shows no box | `VITE_TURNSTILE_SITE_KEY` missing, or the hostname is not on the widget |
| Sign-up fails with a generic error | Function secrets missing (`ALLOWED_ORIGINS`, `TURNSTILE_SECRET_KEY`), or the site address is not in `ALLOWED_ORIGINS`. See **Edge Functions → signup → Logs** |
| Reset link goes to the wrong site or is rejected | Supabase Site URL / Redirect URLs |
| Agenda shows **Reconnecting** and never **Live** | Realtime blocked by the network, or the migration did not finish (it adds `bookings` to the realtime publication) |

More detail on the backend (what each function does and how it is protected) is in [supabase/README.md](../supabase/README.md).
