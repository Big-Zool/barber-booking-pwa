import { beforeEach, describe, expect, it } from 'vitest';
import { createMockApi, memoryKV } from './mockApi';
import { DEMO_ACCOUNTS } from './seed';
import { addDays, dayKey, weekdayOf, zonedToUtc } from '../lib/time';
import type { DataApi } from './api';
import { errorCode, type Service } from './types';

// Wednesday 2026-11-25, 09:00 studio time
const NOW = zonedToUtc('2026-11-25', 9 * 60);
let api: DataApi;

/** Next open day (Mon–Sat) at least `ahead` days out. */
function openDay(ahead = 2): string {
  let d = addDays(dayKey(NOW), ahead);
  while (weekdayOf(d) === 0) d = addDays(d, 1);
  return d;
}
const at = (day: string, h: number, m = 0) => new Date(zonedToUtc(day, h * 60 + m)).toISOString();

async function code(p: Promise<unknown>) {
  try {
    await p;
    return 'ok';
  } catch (e) {
    return errorCode(e);
  }
}

async function freshClient(email = 'new@example.test') {
  return api.signUp({ full_name: 'New Client', phone: '+90 533 111 22 33', email, password: 'secret1' });
}

beforeEach(() => {
  api = createMockApi({ storage: memoryKV(), now: () => NOW, latency: 0 });
});

describe('auth', () => {
  it('validates sign-up fields with clear codes', async () => {
    const good = { full_name: 'A', phone: '+90 533 111 22 33', email: 'a@b.co', password: 'secret1' };
    expect(await code(api.signUp({ ...good, full_name: ' ' }))).toBe('missing_name');
    expect(await code(api.signUp({ ...good, phone: '' }))).toBe('missing_phone');
    expect(await code(api.signUp({ ...good, email: 'nope' }))).toBe('invalid_email');
    expect(await code(api.signUp({ ...good, password: '123' }))).toBe('weak_password');
    expect(await code(api.signUp({ ...good, email: DEMO_ACCOUNTS.clients[0].email }))).toBe('email_taken');
  });

  it('signs in the seeded owner and rejects a wrong password', async () => {
    expect(await code(api.signIn(DEMO_ACCOUNTS.owner.email, 'wrong-pass'))).toBe('wrong_password');
    const u = await api.signIn(DEMO_ACCOUNTS.owner.email, DEMO_ACCOUNTS.owner.password);
    expect(u.role).toBe('owner');
  });

  it('keeps owner-only calls away from clients', async () => {
    await freshClient();
    expect(await code(api.customersOverview())).toBe('not_allowed');
    expect(await code(api.agenda({ from: at(openDay(), 0), to: at(openDay(), 23) }))).toBe('not_allowed');
  });
});

describe('booking rules', () => {
  let services: Service[];
  beforeEach(async () => {
    services = await api.listServices();
    await freshClient();
  });
  const svc = (name: string) => services.find((s) => s.name_en === name)!;

  it('books a free slot and blocks the same slot for anyone else', async () => {
    const day = openDay(3);
    const b = await api.book({ service_id: svc("Men's cut").id, mode: 'studio', starts_at: at(day, 15), address: null, note: null, use_reward: false });
    expect(b.price).toBe(500);
    expect(b.travel_fee).toBe(0);
    await api.signOut();
    await freshClient('other@example.test');
    expect(await code(api.book({ service_id: svc('Beard').id, mode: 'studio', starts_at: at(day, 15, 15), address: null, note: null, use_reward: false }))).toBe('slot_taken');
    const busy = await api.getBusy(day);
    expect(busy.some((r) => r.start === at(day, 15))).toBe(true);
  });

  it('adds travel fee and buffer for home visits, and needs an address', async () => {
    const day = openDay(4);
    expect(await code(api.book({ service_id: svc('Beard').id, mode: 'home', starts_at: at(day, 12), address: ' ', note: null, use_reward: false }))).toBe('address_required');
    const b = await api.book({ service_id: svc('Beard').id, mode: 'home', starts_at: at(day, 12), address: 'Street 1', note: null, use_reward: false });
    expect(b.travel_fee).toBe(200);
    expect(b.block_end).toBe(at(day, 12, 50)); // 20 min service + 30 min travel
    expect(await code(api.book({ service_id: svc('Beard').id, mode: 'studio', starts_at: at(day, 12, 30), address: null, note: null, use_reward: false }))).toBe('slot_taken');
  });

  it('refuses studio-only services at home, closed days, past times and far dates', async () => {
    const day = openDay(2);
    expect(await code(api.book({ service_id: svc('Colour or bleach').id, mode: 'home', starts_at: at(day, 10), address: 'x', note: null, use_reward: false }))).toBe('service_unavailable');
    let sunday = dayKey(NOW);
    while (weekdayOf(sunday) !== 0) sunday = addDays(sunday, 1);
    expect(await code(api.book({ service_id: svc('Beard').id, mode: 'studio', starts_at: at(sunday, 10), address: null, note: null, use_reward: false }))).toBe('outside_hours');
    expect(await code(api.book({ service_id: svc('Beard').id, mode: 'studio', starts_at: at(day, 20, 45), address: null, note: null, use_reward: false }))).toBe('outside_hours');
    expect(await code(api.book({ service_id: svc('Beard').id, mode: 'studio', starts_at: at(dayKey(NOW), 9, 15), address: null, note: null, use_reward: false }))).toBe('in_past');
    expect(await code(api.book({ service_id: svc('Beard').id, mode: 'studio', starts_at: at(addDays(dayKey(NOW), 40), 10), address: null, note: null, use_reward: false }))).toBe('outside_window');
  });

  it('lets a client cancel their own future booking, which frees the slot', async () => {
    const day = openDay(5);
    const b = await api.book({ service_id: svc('Fade').id, mode: 'studio', starts_at: at(day, 9), address: null, note: null, use_reward: false });
    await api.cancelBooking(b.id);
    expect((await api.getBusy(day)).some((r) => r.start === at(day, 9))).toBe(false);
    const mine = await api.myBookings();
    expect(mine.find((x) => x.id === b.id)?.status).toBe('cancelled');
  });
});

describe('loyalty', () => {
  it('reaches a free cut, redeems it at zero price, then starts over', async () => {
    // Leyla is seeded with five done visits
    await api.signIn(DEMO_ACCOUNTS.clients[0].email, DEMO_ACCOUNTS.clients[0].password);
    const before = await api.loyalty();
    expect(before).toMatchObject({ stamps: 5, target: 5, available: true });
    const [cut] = await api.listServices();
    const day = openDay(6);
    const b = await api.book({ service_id: cut!.id, mode: 'studio', starts_at: at(day, 18), address: null, note: null, use_reward: true });
    expect(b.price).toBe(0);
    expect(await api.loyalty()).toMatchObject({ stamps: 0, available: false });
    expect(await code(api.book({ service_id: cut!.id, mode: 'studio', starts_at: at(day, 19), address: null, note: null, use_reward: true }))).toBe('no_reward');
    // cancelling the reward booking gives the reward back
    await api.cancelBooking(b.id);
    expect((await api.loyalty()).available).toBe(true);
  });

  it('shows the owner reward state per client', async () => {
    await api.signIn(DEMO_ACCOUNTS.owner.email, DEMO_ACCOUNTS.owner.password);
    const rows = await api.customersOverview();
    const leyla = rows.find((r) => r.full_name === DEMO_ACCOUNTS.clients[0].full_name)!;
    expect(leyla.reward_available).toBe(true);
    expect(leyla.visits).toBe(5);
  });
});

describe('owner', () => {
  it('sees the seeded agenda and can mark a booking done', async () => {
    await api.signIn(DEMO_ACCOUNTS.owner.email, DEMO_ACCOUNTS.owner.password);
    const from = new Date(NOW).toISOString();
    const to = new Date(NOW + 20 * 86_400_000).toISOString();
    const items = await api.agenda({ from, to });
    expect(items.length).toBeGreaterThanOrEqual(3);
    expect(items[0]!.customer?.full_name).toBeTruthy();
    await api.setBookingStatus(items[0]!.id, 'done');
    const again = await api.agenda({ from, to });
    expect(again.find((x) => x.id === items[0]!.id)?.status).toBe('done');
  });

  it('streams new bookings to subscribers', async () => {
    const seen: string[] = [];
    api.subscribeBookings((e) => seen.push(e.type));
    await freshClient();
    const [cut] = await api.listServices();
    await api.book({ service_id: cut!.id, mode: 'studio', starts_at: at(openDay(7), 8), address: null, note: null, use_reward: false });
    expect(seen).toContain('insert');
  });
});
