// Edge function: create an already-confirmed user plus their profile row.
// Deploy: supabase functions deploy signup
// It runs with the service role key (set automatically by Supabase), never exposed to the browser.
import { createClient } from 'npm:@supabase/supabase-js@2';

// Comma-separated list of allowed site origins, e.g. "https://ambarber.pages.dev,https://ambarber.com".
// When set, requests from any other origin are refused. Set it with: supabase secrets set ALLOWED_ORIGINS=...
const ALLOWED = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

function corsFor(origin: string | null) {
  const allow = ALLOWED.length === 0 ? '*' : origin && ALLOWED.includes(origin) ? origin : ALLOWED[0]!;
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

// Best-effort throttle per client IP (per function instance). Pair it with Supabase Attack Protection / CAPTCHA.
const WINDOW_MS = 10 * 60_000;
const MAX_PER_WINDOW = 5;
const MAX_KEYS = 10_000;
const hits = new Map<string, number[]>();
function throttled(ip: string): boolean {
  const now = Date.now();
  if (hits.size > MAX_KEYS) {
    // keep memory bounded: drop expired keys, and everything if still too large
    for (const [k, ts] of hits) if (!ts.some((x) => now - x < WINDOW_MS)) hits.delete(k);
    if (hits.size > MAX_KEYS) hits.clear();
  }
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > MAX_PER_WINDOW;
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin');
  const cors = corsFor(origin);
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json(405, { code: 'unknown' });
  if (ALLOWED.length && (!origin || !ALLOWED.includes(origin))) return json(403, { code: 'not_allowed' });
  // the right-most entry is the one added by Supabase's own proxy; earlier entries are client-supplied
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',').at(-1)?.trim() || 'unknown';
  if (throttled(ip)) return json(429, { code: 'unknown' });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json(400, { code: 'unknown' });
  }

  const full_name = String(body.full_name ?? '').trim();
  const phone = String(body.phone ?? '').trim();
  const email = String(body.email ?? '').trim().toLocaleLowerCase('en');
  const password = String(body.password ?? '');

  // same rules and codes as the app (src/data/rules.ts)
  if (!full_name) return json(400, { code: 'missing_name' });
  if (phone.replace(/\D/g, '').length < 6) return json(400, { code: 'missing_phone' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(400, { code: 'invalid_email' });
  if (password.length < 6) return json(400, { code: 'weak_password' });
  if (full_name.length > 120 || phone.length > 40 || email.length > 254 || password.length > 72) return json(400, { code: 'unknown' });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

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
});
