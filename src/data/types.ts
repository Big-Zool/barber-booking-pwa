import type { Lang } from '../i18n/types';

export type Role = 'client' | 'owner';
export type BookingMode = 'studio' | 'home';
export type BookingStatus = 'booked' | 'done' | 'cancelled' | 'noshow';

export interface Profile {
  id: string;
  full_name: string;
  phone: string;
  role: Role;
  /** public link to the profile photo, if any */
  avatar_url?: string | null;
  created_at: string;
}

export interface SessionUser extends Profile {
  email: string;
}

type PerLang<P extends string> = { [K in `${P}_${Lang}`]: string };

export interface Service extends PerLang<'name'>, PerLang<'desc'> {
  id: string;
  price: number;
  duration_min: number;
  home_ok: boolean;
  active: boolean;
  sort: number;
}

export type ServiceInput = Omit<Service, 'id' | 'sort'> & { id?: string; sort?: number };

export interface Hours {
  /** 0 = Sunday … 6 = Saturday */
  weekday: number;
  is_open: boolean;
  /** "HH:MM" studio time */
  open_time: string;
  close_time: string;
}

export interface Settings {
  home_enabled: boolean;
  travel_fee: number;
  home_buffer_min: number;
  slot_step_min: number;
  days_ahead: number;
  loyalty_target: number;
  barber_name: string;
  bio: string;
  studio_address: string;
  city: string;
  instagram: string;
  phone: string;
}

export interface Booking {
  id: string;
  customer_id: string;
  /** null once the owner deletes the service */
  service_id: string | null;
  mode: BookingMode;
  /** ISO instants */
  starts_at: string;
  ends_at: string;
  /** End of the blocked range: ends_at, plus the travel buffer for home visits. */
  block_end: string;
  address: string | null;
  note: string | null;
  price: number;
  travel_fee: number;
  reward_used: boolean;
  /** stamps this booking spent (the loyalty target at the time); 0 for paid visits */
  reward_cost: number;
  status: BookingStatus;
  created_at: string;
}

export type ServiceSummary = Pick<Service, 'id' | 'name_en' | 'name_ar' | 'name_tr' | 'name_ru' | 'duration_min'>;

export interface BookingView extends Booking {
  service: ServiceSummary | null;
}

export interface AgendaItem extends BookingView {
  customer: { full_name: string; phone: string } | null;
}

export interface BusyRange {
  start: string;
  end: string;
}

export interface Loyalty {
  stamps: number;
  target: number;
  available: boolean;
}

export interface CustomerRow {
  id: string;
  full_name: string;
  phone: string;
  created_at: string;
  visits: number;
  stamps: number;
  reward_available: boolean;
}

export interface BookInput {
  service_id: string;
  mode: BookingMode;
  starts_at: string;
  address: string | null;
  note: string | null;
  use_reward: boolean;
}

export interface SignUpInput {
  full_name: string;
  phone: string;
  email: string;
  password: string;
  /** Cloudflare Turnstile token, when the site key is configured */
  captcha_token?: string;
}

export type BookingEvent = { type: 'insert' | 'update'; booking: Booking };

export type ErrorCode =
  | 'email_taken'
  | 'wrong_password'
  | 'invalid_email'
  | 'weak_password'
  | 'missing_name'
  | 'missing_phone'
  | 'slot_taken'
  | 'outside_hours'
  | 'outside_window'
  | 'in_past'
  | 'service_unavailable'
  | 'home_disabled'
  | 'no_reward'
  | 'address_required'
  | 'too_many_bookings'
  | 'rate_limited'
  | 'captcha_failed'
  | 'invalid_image'
  | 'invalid_input'
  | 'not_signed_in'
  | 'not_allowed'
  | 'not_found'
  | 'unknown';

export class ApiError extends Error {
  constructor(
    public code: ErrorCode,
    message?: string,
  ) {
    super(message ?? code);
    this.name = 'ApiError';
  }
}

export const errorCode = (e: unknown): ErrorCode => (e instanceof ApiError ? e.code : 'unknown');
