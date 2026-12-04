import type { DataApi } from './api';
import { DEMO_ACCOUNTS, SEED_HOURS, SEED_SERVICES, SEED_SETTINGS } from './seed';
import { badHoursDay, holdsTime, isEmail, loyaltyFrom, planBooking, validateProfile, validateService, validateSettings, validateSignUp } from './rules';
import {
  ApiError,
  type AgendaItem,
  type Booking,
  type BookingEvent,
  type BookingView,
  type Hours,
  type Profile,
  type Service,
  type SessionUser,
  type Settings,
} from './types';
import { addDays, dayKey, weekdayOf, zonedToUtc } from '../lib/time';
import { computeSlots, overlaps } from '../lib/slots';

export interface KV {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

type UserRow = { id: string; email: string; pw: string };
type Db = {
  v: 1;
  users: UserRow[];
  profiles: Profile[];
  services: Service[];
  hours: Hours[];
  settings: Settings;
  bookings: Booking[];
};

const DB_KEY = 'amb.mock.db.v1';
const SESSION_KEY = 'amb.mock.session';
const CHANNEL = 'amb-mock-bookings';
const MIN = 60_000;

export function memoryKV(): KV {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  };
}

async function hash(pw: string): Promise<string> {
  const data = new TextEncoder().encode(`amb-mock:${pw}`);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

const uid = () => crypto.randomUUID();
const sleep = (ms: number) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());

/** Build the demo database relative to `now`, so the agenda always has something on it. */
async function seed(now: number): Promise<Db> {
  const iso = (ms: number) => new Date(ms).toISOString();
  const services: Service[] = SEED_SERVICES.map((s) => ({ ...s, id: uid() }));
  const created = iso(now - 60 * 86_400_000);
  const users: UserRow[] = [];
  const profiles: Profile[] = [];
  const add = async (a: { email: string; password: string; full_name: string; phone: string }, role: Profile['role']) => {
    const id = uid();
    users.push({ id, email: a.email, pw: await hash(a.password) });
    profiles.push({ id, full_name: a.full_name, phone: a.phone, role, created_at: created });
    return id;
  };
  await add(DEMO_ACCOUNTS.owner, 'owner');
  const leyla = await add(DEMO_ACCOUNTS.clients[0], 'client');
  const dmitri = await add(DEMO_ACCOUNTS.clients[1], 'client');

  const bookings: Booking[] = [];
  const today = dayKey(now);
  const mk = (customer: string, svc: Service, start: number, status: Booking['status'], mode: Booking['mode'] = 'studio') => {
    const end = start + svc.duration_min * MIN;
    const blockEnd = end + (mode === 'home' ? SEED_SETTINGS.home_buffer_min : 0) * MIN;
    bookings.push({
      id: uid(),
      customer_id: customer,
      service_id: svc.id,
      mode,
      starts_at: iso(start),
      ends_at: iso(end),
      block_end: iso(blockEnd),
      address: mode === 'home' ? 'Sample street 12, flat 3, Famagusta' : null,
      note: null,
      price: svc.price,
      travel_fee: mode === 'home' ? SEED_SETTINGS.travel_fee : 0,
      reward_used: false,
      reward_cost: 0,
      status,
      created_at: iso(Math.min(start, now) - 3 * 86_400_000),
    });
  };
  const [cut, fade, beard, combo] = services as [Service, Service, Service, Service];

  // History: Leyla has five done visits (free cut ready), Dmitri two and a cancellation.
  [35, 28, 21, 14, 7].forEach((d, i) => mk(leyla, i % 2 ? fade : cut, zonedToUtc(addDays(today, -d), 11 * 60), 'done'));
  [20, 9].forEach((d) => mk(dmitri, combo, zonedToUtc(addDays(today, -d), 17 * 60), 'done'));
  mk(dmitri, beard, zonedToUtc(addDays(today, -3), 10 * 60), 'cancelled');

  // Upcoming: fill a few free slots on the next open days so the agenda is never empty.
  const busy = () => bookings.filter(holdsTime).map((b) => ({ start: Date.parse(b.starts_at), end: Date.parse(b.block_end) }));
  const plan: [string, Service, Booking['mode']][] = [
    [dmitri, fade, 'studio'],
    [leyla, cut, 'home'],
    [dmitri, beard, 'studio'],
  ];
  let day = today;
  let pi = 0;
  for (let guard = 0; guard < 14 && pi < plan.length; guard++, day = addDays(day, 1)) {
    const hours = SEED_HOURS.find((h) => h.weekday === weekdayOf(day));
    const [cust, svc, mode] = plan[pi]!;
    const slots = computeSlots({
      day,
      hours,
      stepMin: 15,
      durationMin: svc.duration_min,
      bufferMin: mode === 'home' ? SEED_SETTINGS.home_buffer_min : 0,
      busy: busy(),
      now,
    });
    if (!slots.length) continue;
    // a mid-day slot reads more naturally than the first one
    const pick = slots[Math.min(slots.length - 1, Math.floor(slots.length / 3))]!;
    mk(cust, svc, pick, 'booked', mode);
    pi++;
    if (pi < plan.length) day = addDays(day, -1); // allow two on the same day
  }

  return { v: 1, users, profiles, services, hours: SEED_HOURS, settings: SEED_SETTINGS, bookings };
}

export function createMockApi(opts: { storage?: KV; now?: () => number; latency?: number } = {}): DataApi {
  const storage = opts.storage ?? localStorage;
  const now = opts.now ?? Date.now;
  const latency = opts.latency ?? 160;

  let cache: Db | null = null;
  let seeding: Promise<Db> | null = null;

  async function load(): Promise<Db> {
    const raw = storage.getItem(DB_KEY);
    if (raw) {
      try {
        cache = JSON.parse(raw) as Db;
        return cache;
      } catch {
        /* corrupted: reseed */
      }
    }
    if (!seeding) {
      seeding = seed(now()).then((db) => {
        storage.setItem(DB_KEY, JSON.stringify(db));
        return db;
      });
    }
    cache = await seeding;
    return cache;
  }
  const save = (db: Db) => {
    cache = db;
    storage.setItem(DB_KEY, JSON.stringify(db));
  };

  // live updates: same tab through listeners, other tabs through BroadcastChannel
  const bookingListeners = new Set<(e: BookingEvent) => void>();
  const authListeners = new Set<(u: SessionUser | null) => void>();
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL) : null;
  channel?.addEventListener('message', (ev: MessageEvent<BookingEvent>) => bookingListeners.forEach((l) => l(ev.data)));
  const emit = (e: BookingEvent) => {
    bookingListeners.forEach((l) => l(e));
    channel?.postMessage(e);
  };

  function sessionUser(db: Db): SessionUser | null {
    const id = storage.getItem(SESSION_KEY);
    if (!id) return null;
    const u = db.users.find((x) => x.id === id);
    const p = db.profiles.find((x) => x.id === id);
    return u && p ? { ...p, email: u.email } : null;
  }
  async function me(): Promise<[Db, SessionUser]> {
    const db = await load();
    const u = sessionUser(db);
    if (!u) throw new ApiError('not_signed_in');
    return [db, u];
  }
  async function owner(): Promise<Db> {
    const [db, u] = await me();
    if (u.role !== 'owner') throw new ApiError('not_allowed');
    return db;
  }
  const notifyAuth = async () => {
    const u = sessionUser(await load());
    authListeners.forEach((l) => l(u));
  };
  const withService = (db: Db, b: Booking): BookingView => {
    const s = db.services.find((x) => x.id === b.service_id);
    return {
      ...b,
      service: s ? { id: s.id, name_en: s.name_en, name_ar: s.name_ar, name_tr: s.name_tr, name_ru: s.name_ru, duration_min: s.duration_min } : null,
    };
  };
  const loyaltyOf = (db: Db, userId: string) =>
    loyaltyFrom(
      db.bookings.filter((b) => b.customer_id === userId),
      db.settings.loyalty_target,
    );

  const api: DataApi = {
    mode: 'mock',

    async getSession() {
      return sessionUser(await load());
    },
    onAuthChange(cb) {
      authListeners.add(cb);
      return () => authListeners.delete(cb);
    },
    async signUp(input) {
      await sleep(latency);
      const clean = validateSignUp(input);
      const db = await load();
      if (db.users.some((u) => u.email === clean.email)) throw new ApiError('email_taken');
      const id = uid();
      db.users.push({ id, email: clean.email, pw: await hash(clean.password) });
      db.profiles.push({ id, full_name: clean.full_name, phone: clean.phone, role: 'client', created_at: new Date(now()).toISOString() });
      save(db);
      storage.setItem(SESSION_KEY, id);
      await notifyAuth();
      return sessionUser(db)!;
    },
    async signIn(email, password) {
      await sleep(latency);
      const e = email.trim().toLocaleLowerCase('en');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new ApiError('invalid_email');
      const db = await load();
      const u = db.users.find((x) => x.email === e);
      if (!u || u.pw !== (await hash(password))) throw new ApiError('wrong_password');
      storage.setItem(SESSION_KEY, u.id);
      await notifyAuth();
      return sessionUser(db)!;
    },
    async signOut() {
      storage.removeItem(SESSION_KEY);
      await notifyAuth();
    },
    async updateProfile(patch) {
      await sleep(latency);
      const [db, u] = await me();
      const { full_name, phone } = validateProfile(patch);
      const p = db.profiles.find((x) => x.id === u.id)!;
      p.full_name = full_name;
      p.phone = phone;
      save(db);
      await notifyAuth();
      return sessionUser(db)!;
    },
    async updateAvatar(photo) {
      await sleep(latency);
      const [db, u] = await me();
      if (!(photo instanceof Blob) || photo.size === 0 || photo.size > 2 * 1024 * 1024 || photo.type !== 'image/jpeg') {
        throw new ApiError('invalid_image');
      }
      const url = await new Promise<string>((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result));
        r.onerror = () => rej(new ApiError('invalid_image'));
        r.readAsDataURL(photo);
      });
      db.profiles.find((x) => x.id === u.id)!.avatar_url = url;
      save(db);
      await notifyAuth();
      return sessionUser(db)!;
    },
    async requestPasswordReset(email) {
      await sleep(latency);
      // the demo cannot send mail; it answers the same way whether or not the account exists
      if (!isEmail(email.trim())) throw new ApiError('invalid_email');
    },
    inPasswordRecovery: () => false,
    async updatePassword(password, current) {
      await sleep(latency);
      const [db, u] = await me();
      // the demo has no reset links, so the current password is always required
      if (db.users.find((x) => x.id === u.id)!.pw !== (await hash(current ?? ''))) throw new ApiError('wrong_password');
      if (password.length < 6 || new TextEncoder().encode(password).length > 72) throw new ApiError('weak_password');
      db.users.find((x) => x.id === u.id)!.pw = await hash(password);
      save(db);
    },

    async listServices(o) {
      await sleep(latency);
      const db = await load();
      const u = sessionUser(db);
      // like the row-level policy: hidden services show to the owner, and to a client only if in their history
      const canSee = (s: Service) =>
        s.active ||
        (!!o?.includeInactive &&
          !!u &&
          (u.role === 'owner' || db.bookings.some((b) => b.customer_id === u.id && b.service_id === s.id)));
      return db.services.filter(canSee).sort((a, b) => a.sort - b.sort);
    },
    async getHours() {
      return (await load()).hours.slice().sort((a, b) => a.weekday - b.weekday);
    },
    async getSettings() {
      return { ...(await load()).settings };
    },
    async getBusy(day) {
      await sleep(latency / 2);
      const db = await load();
      // only the booking window is answered, as on the server
      const today = dayKey(now());
      if (day < today || day > addDays(today, Math.max(db.settings.days_ahead, 1) - 1)) return [];
      const from = zonedToUtc(day, 0);
      // reach past midnight by the travel buffer, so a late home visit sees next-day bookings
      const to = zonedToUtc(addDays(day, 1), 0) + db.settings.home_buffer_min * MIN;
      return db.bookings
        .filter(holdsTime)
        .filter((b) => Date.parse(b.starts_at) < to && Date.parse(b.block_end) > from)
        .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
        .map((b) => ({ start: b.starts_at, end: b.block_end }));
    },

    async book(input) {
      await sleep(latency);
      const [db, u] = await me();
      const service = db.services.find((s) => s.id === input.service_id);
      const busy = db.bookings.filter(holdsTime).map((b) => ({ start: Date.parse(b.starts_at), end: Date.parse(b.block_end) }));
      const plan = planBooking({
        input,
        service,
        settings: db.settings,
        hours: db.hours,
        busy,
        now: now(),
        rewardAvailable: loyaltyOf(db, u.id).available,
        activeUpcoming: db.bookings.filter((b) => b.customer_id === u.id && b.status === 'booked' && Date.parse(b.starts_at) > now()).length,
        isOwner: u.role === 'owner',
      });
      const b: Booking = {
        id: uid(),
        customer_id: u.id,
        service_id: input.service_id,
        mode: input.mode,
        starts_at: new Date(plan.start).toISOString(),
        ends_at: new Date(plan.end).toISOString(),
        block_end: new Date(plan.blockEnd).toISOString(),
        address: input.mode === 'home' ? input.address!.trim() : null,
        note: input.note?.trim() || null,
        price: plan.price,
        travel_fee: plan.travel_fee,
        reward_used: input.use_reward,
        reward_cost: plan.reward_cost,
        status: 'booked',
        created_at: new Date(now()).toISOString(),
      };
      db.bookings.push(b);
      save(db);
      emit({ type: 'insert', booking: b });
      return b;
    },
    async myBookings() {
      await sleep(latency);
      const [db, u] = await me();
      return db.bookings
        .filter((b) => b.customer_id === u.id)
        .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
        .map((b) => withService(db, b));
    },
    async cancelBooking(id) {
      await sleep(latency);
      const [db, u] = await me();
      const b = db.bookings.find((x) => x.id === id);
      if (!b) throw new ApiError('not_found');
      const isOwner = u.role === 'owner';
      if (!isOwner && b.customer_id !== u.id) throw new ApiError('not_allowed');
      if (b.status !== 'booked') throw new ApiError('not_allowed');
      if (!isOwner && Date.parse(b.starts_at) <= now()) throw new ApiError('not_allowed');
      b.status = 'cancelled';
      save(db);
      emit({ type: 'update', booking: b });
    },
    async loyalty(userId) {
      const [db, u] = await me();
      const target = userId ?? u.id;
      if (target !== u.id && u.role !== 'owner') throw new ApiError('not_allowed');
      return loyaltyOf(db, target);
    },

    async agenda({ from, to }) {
      await sleep(latency);
      const db = await owner();
      const a = Date.parse(from);
      const z = Date.parse(to);
      return db.bookings
        .filter((b) => b.status !== 'cancelled')
        .filter((b) => Date.parse(b.starts_at) >= a && Date.parse(b.starts_at) < z)
        .sort((x, y) => x.starts_at.localeCompare(y.starts_at))
        .map((b): AgendaItem => {
          const p = db.profiles.find((x) => x.id === b.customer_id);
          return { ...withService(db, b), customer: p ? { full_name: p.full_name, phone: p.phone } : null };
        });
    },
    async setBookingStatus(id, status) {
      await sleep(latency / 2);
      const db = await owner();
      const b = db.bookings.find((x) => x.id === id);
      if (!b) throw new ApiError('not_found');
      // bringing a cancelled booking back must not land on someone else's time
      if (status !== 'cancelled' && b.status === 'cancelled') {
        const mine = { start: Date.parse(b.starts_at), end: Date.parse(b.block_end) };
        const clash = db.bookings.some(
          (x) => x.id !== b.id && holdsTime(x) && overlaps(mine, { start: Date.parse(x.starts_at), end: Date.parse(x.block_end) }),
        );
        if (clash) throw new ApiError('slot_taken');
      }
      b.status = status;
      save(db);
      emit({ type: 'update', booking: b });
    },
    async customersOverview() {
      await sleep(latency);
      const db = await owner();
      return db.profiles
        .filter((p) => p.role === 'client')
        .map((p) => {
          const l = loyaltyOf(db, p.id);
          return {
            id: p.id,
            full_name: p.full_name,
            phone: p.phone,
            created_at: p.created_at,
            visits: db.bookings.filter((b) => b.customer_id === p.id && b.status === 'done').length,
            stamps: l.stamps,
            reward_available: l.available,
          };
        })
        .sort((a, b) => a.full_name.localeCompare(b.full_name));
    },
    async saveService(input) {
      await sleep(latency);
      const db = await owner();
      validateService(input);
      const existing = input.id ? db.services.find((s) => s.id === input.id) : undefined;
      if (input.id && !existing) throw new ApiError('not_found');
      if (existing) {
        Object.assign(existing, input, { id: existing.id, sort: input.sort ?? existing.sort });
        save(db);
        return { ...existing };
      }
      const s: Service = { ...input, id: uid(), sort: Math.max(0, ...db.services.map((x) => x.sort)) + 1 };
      db.services.push(s);
      save(db);
      return s;
    },
    async deleteService(id) {
      await sleep(latency);
      const db = await owner();
      db.services = db.services.filter((s) => s.id !== id);
      // like ON DELETE SET NULL: old bookings keep their price and time
      db.bookings.forEach((b) => {
        if (b.service_id === id) b.service_id = null;
      });
      save(db);
    },
    async reorderServices(ids) {
      const db = await owner();
      ids.forEach((id, i) => {
        const s = db.services.find((x) => x.id === id);
        if (s) s.sort = i + 1;
      });
      save(db);
    },
    async saveHours(hours) {
      await sleep(latency);
      const db = await owner();
      if (hours.length !== 7 || badHoursDay(hours) !== null) throw new ApiError('invalid_input');
      db.hours = hours.map((h) => ({ ...h }));
      save(db);
    },
    async saveSettings(settings) {
      await sleep(latency);
      const db = await owner();
      validateSettings(settings);
      db.settings = { ...settings };
      save(db);
    },
    subscribeBookings(cb, onState) {
      bookingListeners.add(cb);
      onState?.(true);
      return () => bookingListeners.delete(cb);
    },
  };
  return api;
}
