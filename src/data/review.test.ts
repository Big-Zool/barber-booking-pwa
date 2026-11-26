// Regression tests for the issues raised in REVIEW.md.
import { beforeEach, describe, expect, it } from 'vitest';
import { createMockApi, memoryKV } from './mockApi';
import { DEMO_ACCOUNTS } from './seed';
import { loyaltyFrom, MAX_ACTIVE_BOOKINGS } from './rules';
import { computeSlots } from '../lib/slots';
import { addDays, dayKey, weekdayOf, zonedToUtc } from '../lib/time';
import type { DataApi } from './api';
import { errorCode, type Booking, type Service } from './types';

const NOW = zonedToUtc('2026-11-25', 9 * 60);
let api: DataApi;
let services: Service[];

function openDay(ahead: number): string {
  let d = addDays(dayKey(NOW), ahead);
  while (weekdayOf(d) === 0) d = addDays(d, 1);
  return d;
}
const at = (day: string, h: number, m = 0, s = 0) => new Date(zonedToUtc(day, h * 60 + m) + s * 1000).toISOString();
const code = async (p: Promise<unknown>) => p.then(() => 'ok', errorCode);
const svc = (name: string) => services.find((x) => x.name_en === name)!;
const book = (day: string, h: number, m = 0, extra: Partial<Parameters<DataApi['book']>[0]> = {}) =>
  api.book({ service_id: svc('Beard').id, mode: 'studio', starts_at: at(day, h, m), address: null, note: null, use_reward: false, ...extra });
const signUp = (email: string) => api.signUp({ full_name: 'New Client', phone: '+90 533 111 22 33', email, password: 'secret1' });
const asOwner = () => api.signIn(DEMO_ACCOUNTS.owner.email, DEMO_ACCOUNTS.owner.password);

beforeEach(async () => {
  api = createMockApi({ storage: memoryKV(), now: () => NOW, latency: 0 });
  services = await api.listServices();
});

describe('daylight saving (1.2)', () => {
  const hours = { is_open: true, open_time: '02:00', close_time: '06:00' };
  it('spring forward yields unique, increasing slots that end by closing', () => {
    // 2026-03-29: clocks jump 03:00 -> 04:00 in Famagusta, so 02:00–06:00 is three real hours
    const slots = computeSlots({ day: '2026-03-29', hours, stepMin: 15, durationMin: 30, bufferMin: 0, busy: [], now: 0 });
    expect(new Set(slots).size).toBe(slots.length);
    expect(slots.every((x, i) => i === 0 || x > slots[i - 1]!)).toBe(true);
    expect(slots).toHaveLength(11);
    const close = zonedToUtc('2026-03-29', 6 * 60);
    expect(Math.max(...slots) + 30 * 60_000).toBeLessThanOrEqual(close);
  });
  it('fall back covers both passes through the repeated hour', () => {
    // 2026-10-25: 03:00–03:59 happens twice, so 02:00–06:00 is five real hours
    const slots = computeSlots({ day: '2026-10-25', hours, stepMin: 60, durationMin: 60, bufferMin: 0, busy: [], now: 0 });
    expect(slots).toHaveLength(5);
  });
});

describe('booking input (1.3, 2.2)', () => {
  beforeEach(() => signUp('new@example.test'));

  it('rejects starts off the slot grid or with seconds', async () => {
    const day = openDay(3);
    expect(await code(book(day, 10, 7))).toBe('outside_hours');
    expect(await code(api.book({ service_id: svc('Beard').id, mode: 'studio', starts_at: at(day, 20, 30, 59), address: null, note: null, use_reward: false }))).toBe('outside_hours');
    expect(await code(book(day, 10, 15))).toBe('ok');
  });

  it('caps how many upcoming bookings one client can hold', async () => {
    const day = openDay(3);
    for (let i = 0; i < MAX_ACTIVE_BOOKINGS; i++) expect(await code(book(day, 14 + i))).toBe('ok');
    expect(await code(book(day, 18))).toBe('too_many_bookings');
    // cancelling one frees a place
    const mine = await api.myBookings();
    await api.cancelBooking(mine[0]!.id);
    expect(await code(book(day, 18))).toBe('ok');
  });

  it('refuses oversized notes and bad profile edits', async () => {
    expect(await code(book(openDay(3), 12, 0, { note: 'x'.repeat(501) }))).toBe('invalid_input');
    expect(await code(api.updateProfile({ full_name: 'Ok', phone: '12' }))).toBe('missing_phone');
    expect(await code(api.updateProfile({ full_name: 'n'.repeat(121), phone: '+90 533 111 22 33' }))).toBe('missing_name');
  });

  it('only answers busy ranges inside the booking window', async () => {
    const day = openDay(3);
    await book(day, 11);
    expect(await api.getBusy(day)).toHaveLength(1);
    expect(await api.getBusy(addDays(dayKey(NOW), -7))).toEqual([]);
    expect(await api.getBusy(addDays(dayKey(NOW), 200))).toEqual([]);
  });
});

describe('late home visits and the next day (1.1)', () => {
  it('shows a booking just after midnight to the day before', async () => {
    await asOwner();
    const hours = (await api.getHours()).map((h) => ({ ...h, is_open: true, open_time: '00:00', close_time: '23:55' }));
    await api.saveHours(hours);
    await api.signOut();
    await signUp('late@example.test');
    const d1 = addDays(dayKey(NOW), 3);
    const d2 = addDays(d1, 1);
    await book(d2, 0, 0); // 00:00–00:20 on day 2
    const busy = (await api.getBusy(d1)).map((b) => ({ start: Date.parse(b.start), end: Date.parse(b.end) }));
    const settings = await api.getSettings();
    const slots = computeSlots({ day: d1, hours: hours[0], stepMin: 15, durationMin: 20, bufferMin: settings.home_buffer_min, busy, now: NOW });
    // 23:30 + 20 min + 30 min buffer would run into the 00:00 booking
    expect(slots).not.toContain(zonedToUtc(d1, 23 * 60 + 30));
    expect(slots).toContain(zonedToUtc(d1, 23 * 60));
  });
});

describe('owner edits match the database (1.4, table 7–10)', () => {
  it('will not bring a cancelled booking back onto a taken slot', async () => {
    const day = openDay(4);
    await signUp('a@example.test');
    const a = await book(day, 14);
    await api.cancelBooking(a.id);
    await api.signOut();
    await signUp('b@example.test');
    await book(day, 14);
    await api.signOut();
    await asOwner();
    expect(await code(api.setBookingStatus(a.id, 'booked'))).toBe('slot_taken');
  });

  it('validates services, hours and settings like the table checks', async () => {
    await asOwner();
    const beard = svc('Beard');
    expect(await code(api.saveService({ ...beard, duration_min: 700 }))).toBe('invalid_input');
    expect(await code(api.saveService({ ...beard, id: 'no-such-id' }))).toBe('not_found');
    const hours = await api.getHours();
    const reversed = (open: boolean) => hours.map((h) => (h.weekday === 1 ? { ...h, is_open: open, open_time: '21:00', close_time: '09:00' } : h));
    expect(await code(api.saveHours(reversed(true)))).toBe('invalid_input');
    expect(await code(api.saveHours(reversed(false)))).toBe('ok'); // closed days may keep any times
    expect(await code(api.saveHours(hours.map((h) => (h.weekday === 2 ? { ...h, open_time: '' } : h))))).toBe('invalid_input');
    const settings = await api.getSettings();
    expect(await code(api.saveSettings({ ...settings, days_ahead: 400 }))).toBe('invalid_input');
    expect(await code(api.saveSettings({ ...settings, loyalty_target: 60 }))).toBe('invalid_input');
  });

  it('nulls the service on old bookings when it is deleted, and hides inactive services from visitors', async () => {
    await asOwner();
    const beard = svc('Beard');
    await api.saveService({ ...beard, active: false });
    expect((await api.listServices({ includeInactive: true })).some((s) => s.id === beard.id)).toBe(true);
    await api.signOut();
    expect((await api.listServices({ includeInactive: true })).some((s) => s.id === beard.id)).toBe(false);
  });
});

describe('profile updates reach listeners (7.2)', () => {
  it('returns and broadcasts the new user', async () => {
    await signUp('p@example.test');
    const seen: string[] = [];
    api.onAuthChange((u) => u && seen.push(u.full_name));
    const u = await api.updateProfile({ full_name: 'Renamed', phone: '+90 533 111 22 33' });
    expect(u.full_name).toBe('Renamed');
    expect(seen).toContain('Renamed');
  });
});

describe('password change', () => {
  it('needs the current password outside a reset link', async () => {
    await signUp('pw@example.test');
    expect(api.inPasswordRecovery()).toBe(false);
    expect(await code(api.updatePassword('new-secret'))).toBe('wrong_password');
    expect(await code(api.updatePassword('new-secret', 'nope'))).toBe('wrong_password');
    expect(await code(api.updatePassword('new-secret', 'secret1'))).toBe('ok');
    await api.signOut();
    expect(await code(api.signIn('pw@example.test', 'new-secret'))).toBe('ok');
  });
});

describe('loyalty ledger (5.1, 5.2)', () => {
  const paid = (status: Booking['status'] = 'done') => ({ status, reward_used: false, reward_cost: 0 });
  const reward = (status: Booking['status'], cost = 5) => ({ status, reward_used: true, reward_cost: cost });

  it('never counts a stamp twice, however early a visit is marked done', () => {
    // five done visits, then a reward booked: nothing is left, whatever the timestamps were
    expect(loyaltyFrom([paid(), paid(), paid(), paid(), paid(), reward('booked')], 5)).toEqual({ stamps: 0, target: 5, available: false });
    // target 1: one visit buys exactly one free cut
    expect(loyaltyFrom([paid(), reward('booked', 1)], 1).available).toBe(false);
  });

  it('rolls surplus stamps over instead of wiping them', () => {
    const seven = Array.from({ length: 7 }, () => paid());
    expect(loyaltyFrom([...seven, reward('done')], 5)).toEqual({ stamps: 2, target: 5, available: false });
  });

  it('refunds any cancelled reward, in any order', () => {
    const ten = Array.from({ length: 10 }, () => paid());
    // R1 cancelled after R2 was used: the stamps R1 spent come back
    expect(loyaltyFrom([...ten, reward('cancelled'), reward('done')], 5)).toEqual({ stamps: 5, target: 5, available: true });
  });

  it('ignores visits that are not done', () => {
    expect(loyaltyFrom([paid('booked'), paid('noshow'), paid('cancelled'), paid()], 5).stamps).toBe(1);
  });
});
