import { addDays, dayKey, localMinutes, minutesOf, weekdayOf } from '../lib/time';
import { MIN_LEAD_MIN, overlaps, type Range } from '../lib/slots';
import { ApiError, type Booking, type BookInput, type ErrorCode, type Hours, type Loyalty, type Service, type Settings, type SignUpInput } from './types';

const MIN = 60_000;

/** Bookings that hold their time. Cancelled ones free it. */
export const holdsTime = (b: Pick<Booking, 'status'>) => b.status !== 'cancelled';

export function validateSignUp(input: SignUpInput): SignUpInput {
  const full_name = input.full_name.trim();
  const phone = input.phone.trim();
  const email = input.email.trim().toLocaleLowerCase('en');
  if (!full_name) throw new ApiError('missing_name');
  if (!phone || phone.replace(/\D/g, '').length < 6) throw new ApiError('missing_phone');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError('invalid_email');
  if (input.password.length < 6) throw new ApiError('weak_password');
  return { full_name, phone, email, password: input.password };
}

export type BookingPlan = {
  start: number;
  end: number;
  blockEnd: number;
  price: number;
  travel_fee: number;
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
}): BookingPlan {
  const { input, service, settings, hours, busy, now, rewardAvailable } = args;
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
  const start = Date.parse(input.starts_at);
  if (Number.isNaN(start)) fail('outside_hours');
  if (start < now + MIN_LEAD_MIN * MIN) fail('in_past');

  const day = dayKey(start);
  const today = dayKey(now);
  const last = addDays(today, Math.max(settings.days_ahead, 1) - 1);
  if (day < today || day > last) fail('outside_window');

  const h = hours.find((x) => x.weekday === weekdayOf(day));
  const startMin = localMinutes(start);
  if (!h || !h.is_open) fail('outside_hours');
  if (startMin < minutesOf(h!.open_time) || startMin + svc.duration_min > minutesOf(h!.close_time)) fail('outside_hours');

  const end = start + svc.duration_min * MIN;
  const blockEnd = end + (input.mode === 'home' ? settings.home_buffer_min : 0) * MIN;
  if (busy.some((b) => overlaps({ start, end: blockEnd }, b))) fail('slot_taken');

  if (input.use_reward && !rewardAvailable) fail('no_reward');

  return {
    start,
    end,
    blockEnd,
    price: input.use_reward ? 0 : svc.price,
    travel_fee: input.mode === 'home' ? settings.travel_fee : 0,
  };
}

/**
 * Stamps = done bookings without a reward, counted since the last redeemed reward
 * (a non-cancelled booking that used one). A reward is available at the target.
 */
export function loyaltyFrom(bookings: Pick<Booking, 'status' | 'reward_used' | 'starts_at' | 'created_at'>[], target: number): Loyalty {
  const lastReward = bookings
    .filter((b) => b.reward_used && b.status !== 'cancelled')
    .reduce<string | null>((acc, b) => (acc === null || b.created_at > acc ? b.created_at : acc), null);
  const stamps = bookings.filter(
    (b) => b.status === 'done' && !b.reward_used && (lastReward === null || Date.parse(b.starts_at) > Date.parse(lastReward)),
  ).length;
  return { stamps: Math.min(stamps, target), target, available: stamps >= target };
}
