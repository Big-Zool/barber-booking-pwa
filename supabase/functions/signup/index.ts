// Edge function: create an already-confirmed user plus their profile row.
// Deploy: supabase functions deploy signup
// It runs with the service role key (set automatically by Supabase), never exposed to the browser.
//
// Secrets (supabase secrets set NAME=value):
//   ALLOWED_ORIGINS       required. Comma-separated site origins, e.g. "https://ambarber.pages.dev,https://ambarber.com".
//                         This is a CORS control for browsers, not bot protection.
//   ALLOW_ANY_ORIGIN      optional. "true" skips the origin check (local experiments only).
//   TURNSTILE_SECRET_KEY  optional but recommended. When set, a valid Cloudflare Turnstile token is required.
import { createClient } from 'npm:@supabase/supabase-js@2';

const ALLOWED = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
  .split(',')
  .map((s) => s.trim().replace(/\/+$/, ''))
  .filter(Boolean);
const ANY_ORIGIN = Deno.env.get('ALLOW_ANY_ORIGIN') === 'true';
const TURNSTILE_SECRET = Deno.env.get('TURNSTILE_SECRET_KEY') ?? '';

// Throttles, enforced in Postgres so every instance shares the counts. The client address
// comes from a header and may be forged, so a per-email limit that cannot be dodged backs it up.
const LIMITS: [key: (ip: string, email: string) => string, max: number, windowSec: number][] = [
  [(ip) => `ip:${ip}`, 5, 600],
  [(_ip, email) => `email:${email}`, 3, 3600],
];
// Site-wide volume. With Turnstile configured, the human check is the control for bulk
// sign-ups and this is only a warning in the logs (a hard limit would let one attacker lock
// every real customer out). Without Turnstile there is no other ceiling, so it is enforced.
const GLOBAL: [max: number, windowSec: number] = [100, 3600];

function corsFor(origin: string | null) {
  const allow = ANY_ORIGIN ? '*' : origin && ALLOWED.includes(origin) ? origin : (ALLOWED[0] ?? 'null');
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Expose-Headers': 'Retry-After',
    Vary: 'Origin',
  };
}

/** The address set by the edge network itself; forwarded-for lists are client-influenced. */
function clientIp(req: Request): string {
  return (
    req.headers.get('cf-connecting-ip')?.trim() ||
    req.headers.get('x-real-ip')?.trim() ||
    (req.headers.get('x-forwarded-for') ?? '').split(',')[0]!.trim() ||
    'unknown'
  );
}

async function turnstileOk(token: string, ip: string): Promise<boolean> {
  if (!token) return false;
  const form = new URLSearchParams({ secret: TURNSTILE_SECRET, response: token });
  if (ip !== 'unknown') form.set('remoteip', ip);
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
    return ((await r.json()) as { success?: boolean }).success === true;
  } catch {
    return false;
  }
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin')?.replace(/\/+$/, '') ?? null;
  const cors = corsFor(origin);
  const json = (status: number, body: unknown, extra: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, ...extra, 'Content-Type': 'application/json' } });

  try {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    if (req.method !== 'POST') return json(405, { code: 'unknown' });

    // fail closed: an unconfigured function accepts nobody
    if (!ANY_ORIGIN) {
      if (ALLOWED.length === 0) return json(500, { code: 'unknown', hint: 'ALLOWED_ORIGINS is not set' });
      if (!origin || !ALLOWED.includes(origin)) return json(403, { code: 'not_allowed' });
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return json(400, { code: 'unknown' });
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return json(400, { code: 'unknown' });
    const b = body as Record<string, unknown>;

    const full_name = String(b.full_name ?? '').trim();
    const phone = String(b.phone ?? '').trim();
    const email = String(b.email ?? '').trim().toLocaleLowerCase('en');
    const password = String(b.password ?? '');
    const captcha = String(b.captcha_token ?? '');

    // same rules and codes as the app (src/data/rules.ts)
    if (!full_name) return json(400, { code: 'missing_name' });
    if (phone.replace(/\D/g, '').length < 6) return json(400, { code: 'missing_phone' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(400, { code: 'invalid_email' });
    if (password.length < 6) return json(400, { code: 'weak_password' });
    // bcrypt reads at most 72 bytes, and non-Latin letters take two or more
    if (new TextEncoder().encode(password).length > 72) return json(400, { code: 'weak_password' });
    if (full_name.length > 120 || phone.length > 40 || email.length > 254) return json(400, { code: 'invalid_input' });

    const ip = clientIp(req);
    if (TURNSTILE_SECRET && !(await turnstileOk(captcha, ip))) return json(400, { code: 'captcha_failed' });

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // only well-formed requests count against the limit, so typos do not lock anyone out
    // 1. look at the site-wide count without recording, so a refusal here costs the caller nothing
    const { data: busy, error: globalErr } = await admin.rpc('signup_rate_peek', { p_key: 'global', p_max: GLOBAL[0], p_window_sec: GLOBAL[1] });
    if (globalErr) return json(500, { code: 'unknown' });
    if (typeof busy === 'number' && busy > 0) {
      console.warn(`signup: more than ${GLOBAL[0]} sign-ups in the last hour${TURNSTILE_SECRET ? '' : '; refusing more until TURNSTILE_SECRET_KEY is set or the hour passes'}`);
      if (!TURNSTILE_SECRET) return json(429, { code: 'rate_limited' }, { 'Retry-After': String(busy) });
    }
    // 2. per-caller limits
    for (const [key, max, windowSec] of LIMITS) {
      const { data: wait, error: rateErr } = await admin.rpc('signup_rate_check', {
        p_key: key(ip, email),
        p_max: max,
        p_window_sec: windowSec,
      });
      if (rateErr) return json(500, { code: 'unknown' });
      if (typeof wait === 'number' && wait > 0) return json(429, { code: 'rate_limited' }, { 'Retry-After': String(wait) });
    }
    // 3. only requests that passed their own limits count toward the site-wide total. Recorded
    //    against the real ceiling, so the count saturates there and the table stays small. This
    //    call is atomic (count + insert under a lock), so it is the enforcement point when two
    //    requests race past the look in step 1.
    const { data: over, error: recErr } = await admin.rpc('signup_rate_check', { p_key: 'global', p_max: GLOBAL[0], p_window_sec: GLOBAL[1] });
    if (recErr) return json(500, { code: 'unknown' });
    if (!TURNSTILE_SECRET && typeof over === 'number' && over > 0) return json(429, { code: 'rate_limited' }, { 'Retry-After': String(over) });

    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name, phone },
    });
    if (error || !data.user) {
      const msg = `${error?.code ?? ''} ${error?.message ?? ''}`.toLocaleLowerCase('en');
      if (msg.includes('email_exists') || msg.includes('already')) return json(409, { code: 'email_taken' });
      if (msg.includes('weak_password') || msg.includes('password')) return json(400, { code: 'weak_password' });
      return json(500, { code: 'unknown' });
    }

    // the on_auth_user_created trigger also inserts a profile; upsert keeps this idempotent
    const { error: pErr } = await admin
      .from('profiles')
      .upsert({ id: data.user.id, full_name, phone, role: 'client' }, { onConflict: 'id' });
    if (pErr) {
      await admin.auth.admin.deleteUser(data.user.id);
      return json(500, { code: 'unknown' });
    }

    return json(200, { ok: true });
  } catch {
    // never answer without CORS headers
    return json(500, { code: 'unknown' });
  }
});
