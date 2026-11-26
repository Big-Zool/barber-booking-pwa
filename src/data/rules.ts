import { addDays, dayKey, weekdayOf } from '../lib/time';
import { dayBounds, MIN_LEAD_MIN, overlaps, type Range } from '../lib/slots';
import {
  ApiError,
  type Booking,
  type BookInput,
  type ErrorCode,
  type Hours,
  type Loyalty,
  type Service,
  type ServiceInput,
  type Settings,
  type SignUpInput,
} from './types';

const MIN = 60_000;

/** A client may hold this many upcoming bookings, so one account cannot fill the calendar. */
export const MAX_ACTIVE_BOOKINGS = 3;
export const MAX_TEXT = 500;

/** Bookings that hold their time. Cancelled ones free it. */
export const holdsTime = (b: Pick<Booking, 'status'>) => b.status !== 'cancelled';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const isEmail = (s: string) => EMAIL.test(s);

/** Name and phone rules shared by sign-up and profile edits (same as the profiles table checks). */
export function validateProfile(input: { full_name: string; phone: string }): { full_name: string; phone: string } {
  const full_name = input.full_name.trim();
  const phone = input.phone.trim();
  if (!full_name || full_name.length > 120) throw new ApiError('missing_name');
  if (phone.length > 40 || phone.replace(/\D/g, '').length < 6) throw new ApiError('missing_phone');
  return { full_name, phone };
}

export function validateSignUp(input: SignUpInput): SignUpInput {
  const { full_name, phone } = validateProfile(input);
  const email = input.email.trim().toLocaleLowerCase('en');
  if (!isEmail(email) || email.length > 254) throw new ApiError('invalid_email');
  // bcrypt reads at most 72 bytes; non-Latin letters take two or more each
  if (input.password.length < 6 || new TextEncoder().encode(input.password).length > 72) throw new ApiError('weak_password');
  return { ...input, full_name, phone, email };
}

export type BookingPlan = {
  start: number;
  end: number;
  blockEnd: number;
  price: number;
  travel_fee: number;
  reward_cost: number;
};

/**
 * The server-side checks for `book()`, as a pure function so the mock adapter
 * enforces exactly what the SQL function does.
 */
export function planBooking(args: {
  input: BookInput;
  service: Service | undefined;
  settings: Settings;
  hours: Hours[];
  busy: Range[];
  now: number;
  rewardAvailable: boolean;
  /** upcoming `booked` visits this client already holds */
  activeUpcoming?: number;
  isOwner?: boolean;
}): BookingPlan {
  const { input, service, settings, hours, busy, now, rewardAvailable, activeUpcoming = 0, isOwner = false } = args;
  const fail = (c: ErrorCode): never => {
    throw new ApiError(c);
  };
  if (!service || !service.active) fail('service_unavailable');
  const svc = service!;
  if (input.mode === 'home') {
    if (!settings.home_enabled) fail('home_disabled');
    if (!svc.home_ok) fail('service_unavailable');
    if (!input.address || !input.address.trim()) fail('address_required');
  }
  if ((input.address?.length ?? 0) > MAX_TEXT || (input.note?.length ?? 0) > MAX_TEXT) fail('invalid_input');

  const start = Date.parse(input.starts_at);
  if (Number.isNaN(start)) fail('outside_hours');
  if (start < now + MIN_LEAD_MIN * MIN) fail('in_past');

  const day = dayKey(start);
  const today = dayKey(now);
  const last = addDays(today, Math.max(settings.days_ahead, 1) - 1);
  if (day < today || day > last) fail('outside_window');

  // real instants, so daylight-saving days are judged by elapsed time
  const bounds = dayBounds(
    day,
    hours.find((x) => x.weekday === weekdayOf(day)),
  );
  if (!bounds) fail('outside_hours');
  const end = start + svc.duration_min * MIN;
  if (start < bounds!.open || end > bounds!.close) fail('outside_hours');
  // whole minutes on the slot grid only
  if (start % MIN !== 0 || ((start - bounds!.open) / MIN) % settings.slot_step_min !== 0) fail('outside_hours');

  const blockEnd = end + (input.mode === 'home' ? settings.home_buffer_min : 0) * MIN;
  if (busy.some((b) => overlaps({ start, end: blockEnd }, b))) fail('slot_taken');

  if (!isOwner && activeUpcoming >= MAX_ACTIVE_BOOKINGS) fail('too_many_bookings');
  if (input.use_reward && !rewardAvailable) fail('no_reward');

  return {
    start,
    end,
    blockEnd,
    price: input.use_reward ? 0 : svc.price,
    travel_fee: input.mode === 'home' ? settings.travel_fee : 0,
    reward_cost: input.use_reward ? settings.loyalty_target : 0,
  };
}

/**
 * Loyalty as a ledger: stamps earned by paid `done` visits, minus stamps spent by reward
 * bookings that were not cancelled. Surplus stamps roll over, a stamp can never count
 * twice, and cancelling any reward booking refunds exactly what it cost.
 */
export function loyaltyFrom(bookings: Pick<Booking, 'status' | 'reward_used' | 'reward_cost'>[], target: number): Loyalty {
  const earned = bookings.filter((b) => b.status === 'done' && !b.reward_used).length;
  const spent = bookings.filter((b) => b.reward_used && b.status !== 'cancelled').reduce((n, b) => n + (b.reward_cost ?? 0), 0);
  const balance = Math.max(earned - spent, 0);
  return { stamps: Math.min(balance, target), target, available: balance >= target };
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const inRange = (n: number, lo: number, hi: number) => Number.isInteger(n) && n >= lo && n <= hi;

/** Limits the database enforces on owner edits; shared by the dashboard forms and the mock. */
export const LIMITS = {
  duration: [5, 600],
  home_buffer_min: [0, 240],
  slot_step_min: [5, 120],
  days_ahead: [1, 365],
  loyalty_target: [1, 50],
} as const;

export function validateService(s: ServiceInput): void {
  if (!s.name_en.trim() || !inRange(s.price, 0, 1_000_000) || !inRange(s.duration_min, LIMITS.duration[0], LIMITS.duration[1])) {
    throw new ApiError('invalid_input');
  }
}

/** Returns the weekday of the first bad row, or null. Closed days only need well-formed times. */
export function badHoursDay(hours: Hours[]): number | null {
  for (const h of hours) {
    if (!HHMM.test(h.open_time.slice(0, 5)) || !HHMM.test(h.close_time.slice(0, 5))) return h.weekday;
    if (h.is_open && h.close_time.slice(0, 5) <= h.open_time.slice(0, 5)) return h.weekday;
  }
  return null;
}

export function validateSettings(s: Settings): void {
  const ok =
    inRange(s.travel_fee, 0, 1_000_000) &&
    inRange(s.home_buffer_min, ...LIMITS.home_buffer_min) &&
    inRange(s.slot_step_min, ...LIMITS.slot_step_min) &&
    inRange(s.days_ahead, ...LIMITS.days_ahead) &&
    inRange(s.loyalty_target, ...LIMITS.loyalty_target);
  if (!ok) throw new ApiError('invalid_input');
}
