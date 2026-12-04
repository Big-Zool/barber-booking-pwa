import { createClient, type PostgrestError } from '@supabase/supabase-js';
import type { DataApi } from './api';
import { validateProfile, validateSignUp } from './rules';
import {
  ApiError,
  type AgendaItem,
  type Booking,
  type BookingView,
  type CustomerRow,
  type ErrorCode,
  type Hours,
  type Loyalty,
  type Profile,
  type Service,
  type SessionUser,
  type Settings,
} from './types';

const CODES: ErrorCode[] = [
  'email_taken',
  'wrong_password',
  'invalid_email',
  'weak_password',
  'missing_name',
  'missing_phone',
  'slot_taken',
  'outside_hours',
  'outside_window',
  'in_past',
  'service_unavailable',
  'home_disabled',
  'no_reward',
  'address_required',
  'too_many_bookings',
  'rate_limited',
  'captcha_failed',
  'invalid_input',
  'not_signed_in',
  'not_allowed',
  'not_found',
];

/** Postgres / PostgREST codes that mean something specific to the app. */
const PG_CODES: Record<string, ErrorCode> = {
  '42501': 'not_allowed', // permission denied / row-level security
  PGRST301: 'not_signed_in', // expired or invalid JWT
  '23P01': 'slot_taken', // exclusion constraint
  '23514': 'invalid_input', // check constraint
  '22007': 'invalid_input', // bad timestamp
  '22001': 'invalid_input', // value too long
};

/** SQL functions raise their error code as the message; map it back. */
function fail(e: Partial<Pick<PostgrestError, 'message' | 'code'>> | null): never {
  const msg = (e?.message ?? '').trim();
  const code = (e?.code && PG_CODES[e.code]) || CODES.find((c) => msg === c) || 'unknown';
  throw new ApiError(code, msg);
}

const SERVICE_SUMMARY = 'id,name_en,name_ar,name_tr,name_ru,duration_min';
const hhmm = (t: string) => t.slice(0, 5);

/** Real backend. Loaded lazily only when both Supabase env vars are present. */
export function createSupabaseApi(url: string, anonKey: string): DataApi {
  // Set only by Supabase's own PASSWORD_RECOVERY event, which fires after it has verified the
  // reset token. Never inferred from the URL, which anyone at the keyboard could type.
  let recovery = false;
  const sb = createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true } });
  sb.auth.onAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY') recovery = true;
    if (event === 'SIGNED_OUT') recovery = false;
  });

  let current: SessionUser | null = null;
  const listeners = new Set<(u: SessionUser | null) => void>();
  let channelSeq = 0;

  async function loadUser(): Promise<SessionUser | null> {
    const {
      data: { session },
    } = await sb.auth.getSession();
    if (!session) return (current = null);
    const { data, error } = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
    if (error || !data) return (current = null);
    return (current = { ...(data as Profile), email: session.user.email ?? '' });
  }
  async function uid(): Promise<string> {
    const {
      data: { session },
    } = await sb.auth.getSession();
    if (!session) throw new ApiError('not_signed_in');
    return session.user.id;
  }

  const api: DataApi = {
    mode: 'supabase',

    getSession: loadUser,
    onAuthChange(cb) {
      listeners.add(cb);
      const { data } = sb.auth.onAuthStateChange((event) => {
        if (event === 'TOKEN_REFRESHED') return;
        // never call Supabase inside this callback directly (it can deadlock): defer
        setTimeout(() => void loadUser().then(cb), 0);
      });
      return () => {
        listeners.delete(cb);
        data.subscription.unsubscribe();
      };
    },
    async signUp(input) {
      const clean = validateSignUp(input);
      const { error } = await sb.functions.invoke('signup', { body: clean });
      if (error) {
        let code: string | undefined;
        try {
          const ctx = (error as { context?: Response }).context;
          code = ((await ctx?.json()) as { code?: string } | undefined)?.code;
        } catch {
          /* no body */
        }
        fail({ message: code ?? '' });
      }
      return api.signIn(clean.email, clean.password);
    },
    async signIn(email, password) {
      const e = email.trim().toLocaleLowerCase('en');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new ApiError('invalid_email');
      const { error } = await sb.auth.signInWithPassword({ email: e, password });
      if (error) {
        // only a credentials failure says "wrong password"; outages and throttling say so honestly
        if (error.code === 'invalid_credentials' || error.status === 400) throw new ApiError('wrong_password', error.message);
        if (error.status === 429) throw new ApiError('rate_limited', error.message);
        throw new ApiError('unknown', error.message);
      }
      const u = await loadUser();
      if (!u) {
        // signed in but no profile could be read: do not leave a half-session behind
        await sb.auth.signOut();
        throw new ApiError('unknown');
      }
      return u;
    },
    async signOut() {
      await sb.auth.signOut();
    },
    async updateProfile(patch) {
      const id = await uid();
      const { full_name, phone } = validateProfile(patch);
      const { error } = await sb.from('profiles').update({ full_name, phone }).eq('id', id);
      if (error) fail(error);
      const u = await loadUser();
      if (!u) throw new ApiError('not_signed_in');
      // a profile edit is not an auth event, so tell listeners ourselves
      listeners.forEach((l) => l(u));
      return u;
    },
    async updateAvatar(photo) {
      const id = await uid();
      if (!(photo instanceof Blob) || photo.size === 0 || photo.size > 2 * 1024 * 1024 || photo.type !== 'image/jpeg') {
        throw new ApiError('invalid_image');
      }
      const bucket = sb.storage.from('avatars');
      const path = `${id}/${Date.now()}.jpg`;
      const up = await bucket.upload(path, photo, { contentType: 'image/jpeg', cacheControl: '31536000' });
      if (up.error) throw new ApiError('invalid_image');
      const old = current?.avatar_url ?? null;
      const { error } = await sb.from('profiles').update({ avatar_url: bucket.getPublicUrl(path).data.publicUrl }).eq('id', id);
      if (error) {
        void bucket.remove([path]);
        fail(error);
      }
      const at = old ? old.indexOf('/avatars/') : -1;
      if (old && at >= 0) void bucket.remove([old.slice(at + '/avatars/'.length)]);
      const u = await loadUser();
      if (!u) throw new ApiError('not_signed_in');
      listeners.forEach((l) => l(u));
      return u;
    },
    async requestPasswordReset(email) {
      const e = email.trim().toLocaleLowerCase('en');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new ApiError('invalid_email');
      const { error } = await sb.auth.resetPasswordForEmail(e, { redirectTo: `${window.location.origin}/reset` });
      if (error?.status === 429) throw new ApiError('rate_limited', error.message);
      // any other outcome looks the same, so the form cannot be used to probe for accounts
    },
    inPasswordRecovery: () => recovery,
    async updatePassword(password, current) {
      if (password.length < 6 || new TextEncoder().encode(password).length > 72) throw new ApiError('weak_password');
      await uid();
      if (!recovery) {
        // an ordinary signed-in session must prove it knows the current password first
        const email = (await sb.auth.getSession()).data.session?.user.email ?? '';
        const { error: reauth } = await sb.auth.signInWithPassword({ email, password: current ?? '' });
        if (reauth) throw new ApiError(reauth.status === 429 ? 'rate_limited' : 'wrong_password', reauth.message);
      }
      const { error } = await sb.auth.updateUser({ password });
      if (error) throw new ApiError(error.code === 'weak_password' ? 'weak_password' : 'unknown', error.message);
      recovery = false;
    },

    async listServices(o) {
      let q = sb.from('services').select('*').order('sort');
      if (!o?.includeInactive) q = q.eq('active', true);
      const { data, error } = await q;
      if (error) fail(error);
      return data as Service[];
    },
    async getHours() {
      const { data, error } = await sb.from('hours').select('*').order('weekday');
      if (error) fail(error);
      return (data as Hours[]).map((h) => ({ ...h, open_time: hhmm(h.open_time), close_time: hhmm(h.close_time) }));
    },
    async getSettings() {
      const { data, error } = await sb.from('settings').select('*').single();
      if (error) fail(error);
      const { id: _id, ...rest } = data as Settings & { id: boolean };
      return rest;
    },
    async getBusy(day) {
      const { data, error } = await sb.rpc('get_busy', { day });
      if (error) fail(error);
      return (data as { start_at: string; end_at: string }[]).map((r) => ({ start: r.start_at, end: r.end_at }));
    },

    async book(input) {
      const { data, error } = await sb.rpc('book', {
        p_service_id: input.service_id,
        p_mode: input.mode,
        p_starts_at: input.starts_at,
        p_address: input.address,
        p_note: input.note,
        p_use_reward: input.use_reward,
      });
      if (error) fail(error);
      return data as Booking;
    },
    async myBookings() {
      const id = await uid();
      const { data, error } = await sb.from('bookings').select(`*, service:services(${SERVICE_SUMMARY})`).eq('customer_id', id).order('starts_at');
      if (error) fail(error);
      return data as BookingView[];
    },
    async cancelBooking(id) {
      const { error } = await sb.rpc('cancel_booking', { p_id: id });
      if (error) fail(error);
    },
    async loyalty(userId) {
      const id = userId ?? (await uid());
      const { data, error } = await sb.rpc('loyalty_for', { p_user: id }).single();
      if (error) fail(error);
      return data as Loyalty;
    },

    async agenda({ from, to }) {
      // row-level security would quietly return a client's own rows; the contract is owner-only
      const me = current ?? (await loadUser());
      if (!me) throw new ApiError('not_signed_in');
      if (me.role !== 'owner') throw new ApiError('not_allowed');
      const { data, error } = await sb
        .from('bookings')
        .select(`*, service:services(${SERVICE_SUMMARY}), customer:profiles(full_name, phone)`)
        .neq('status', 'cancelled')
        .gte('starts_at', from)
        .lt('starts_at', to)
        .order('starts_at');
      if (error) fail(error);
      return data as AgendaItem[];
    },
    async setBookingStatus(id, status) {
      const { error } = await sb.rpc('set_booking_status', { p_id: id, p_status: status });
      if (error) fail(error);
    },
    async customersOverview() {
      const { data, error } = await sb.rpc('customers_overview');
      if (error) fail(error);
      return data as CustomerRow[];
    },
    async saveService(input) {
      const { id, ...fields } = input;
      if (id) {
        const { data, error } = await sb.from('services').update(fields).eq('id', id).select().single();
        if (error) fail(error);
        return data as Service;
      }
      const { data: last } = await sb.from('services').select('sort').order('sort', { ascending: false }).limit(1).maybeSingle();
      const { data, error } = await sb
        .from('services')
        .insert({ ...fields, sort: ((last as { sort: number } | null)?.sort ?? 0) + 1 })
        .select()
        .single();
      if (error) fail(error);
      return data as Service;
    },
    async deleteService(id) {
      const { error } = await sb.from('services').delete().eq('id', id);
      if (error) fail(error);
    },
    async reorderServices(ids) {
      const { error } = await sb.rpc('reorder_services', { p_ids: ids });
      if (error) fail(error);
    },
    async saveHours(hours) {
      const { error } = await sb.from('hours').upsert(hours, { onConflict: 'weekday' });
      if (error) fail(error);
    },
    async saveSettings(settings) {
      const { error } = await sb.from('settings').update(settings).eq('id', true);
      if (error) fail(error);
    },
    subscribeBookings(cb, onState) {
      // a fresh name per subscription: re-subscribing must never race the old channel's teardown
      const channel = sb
        .channel(`agenda-bookings-${++channelSeq}-${Date.now()}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, (payload) => {
          if (payload.eventType === 'DELETE') return;
          cb({ type: payload.eventType === 'INSERT' ? 'insert' : 'update', booking: payload.new as Booking });
        })
        .subscribe((status) => onState?.(status === 'SUBSCRIBED'));
      return () => {
        void sb.removeChannel(channel);
      };
    },
  };
  return api;
}
