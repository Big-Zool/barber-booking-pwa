import { createClient, type PostgrestError } from '@supabase/supabase-js';
import type { DataApi } from './api';
import { validateSignUp } from './rules';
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
  'not_signed_in',
  'not_allowed',
  'not_found',
];

/** SQL functions raise their error code as the message; map it back. */
function fail(e: Pick<PostgrestError, 'message'> | { message?: string } | null): never {
  const msg = e?.message ?? '';
  const code = CODES.find((c) => msg === c || msg.includes(c)) ?? 'unknown';
  throw new ApiError(code, msg);
}

const SERVICE_SUMMARY = 'id,name_en,name_ar,name_tr,name_ru,duration_min';
const hhmm = (t: string) => t.slice(0, 5);

/** Real backend. Loaded lazily only when both Supabase env vars are present. */
export function createSupabaseApi(url: string, anonKey: string): DataApi {
  const sb = createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true } });

  async function loadUser(): Promise<SessionUser | null> {
    const {
      data: { session },
    } = await sb.auth.getSession();
    if (!session) return null;
    const { data, error } = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
    if (error || !data) return null;
    return { ...(data as Profile), email: session.user.email ?? '' };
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
      const { data } = sb.auth.onAuthStateChange((event) => {
        if (event === 'TOKEN_REFRESHED') return;
        // never call Supabase inside this callback directly (it can deadlock): defer
        setTimeout(() => void loadUser().then(cb), 0);
      });
      return () => data.subscription.unsubscribe();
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
        fail({ message: code ?? error.message });
      }
      return api.signIn(clean.email, clean.password);
    },
    async signIn(email, password) {
      const e = email.trim().toLocaleLowerCase('en');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new ApiError('invalid_email');
      const { error } = await sb.auth.signInWithPassword({ email: e, password });
      if (error) throw new ApiError('wrong_password', error.message);
      const u = await loadUser();
      if (!u) throw new ApiError('unknown');
      return u;
    },
    async signOut() {
      await sb.auth.signOut();
    },
    async updateProfile(patch) {
      const id = await uid();
      const full_name = patch.full_name.trim();
      const phone = patch.phone.trim();
      if (!full_name) throw new ApiError('missing_name');
      if (!phone) throw new ApiError('missing_phone');
      const { error } = await sb.from('profiles').update({ full_name, phone }).eq('id', id);
      if (error) fail(error);
      return (await loadUser())!;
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
    subscribeBookings(cb) {
      const channel = sb
        .channel('agenda-bookings')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, (payload) => {
          if (payload.eventType === 'DELETE') return;
          cb({ type: payload.eventType === 'INSERT' ? 'insert' : 'update', booking: payload.new as Booking });
        })
        .subscribe();
      return () => {
        void sb.removeChannel(channel);
      };
    },
  };
  return api;
}
