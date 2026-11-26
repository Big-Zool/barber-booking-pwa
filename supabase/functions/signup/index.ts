// Edge function: create an already-confirmed user plus their profile row.
// Deploy: supabase functions deploy signup
// It runs with the service role key (set automatically by Supabase), never exposed to the browser.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json(405, { code: 'unknown' });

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
