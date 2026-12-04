import type {
  AgendaItem,
  BookInput,
  Booking,
  BookingEvent,
  BookingStatus,
  BookingView,
  BusyRange,
  CustomerRow,
  Hours,
  Loyalty,
  Service,
  ServiceInput,
  SessionUser,
  Settings,
  SignUpInput,
} from './types';

/**
 * The one data interface the app talks to. Two adapters implement it:
 * `mockApi` (localStorage, used when Supabase env vars are missing) and `supabaseApi`.
 * Both enforce the same rules; errors are thrown as `ApiError` with a stable code.
 */
export interface DataApi {
  readonly mode: 'mock' | 'supabase';

  // session
  getSession(): Promise<SessionUser | null>;
  onAuthChange(cb: (user: SessionUser | null) => void): () => void;
  signUp(input: SignUpInput): Promise<SessionUser>;
  signIn(email: string, password: string): Promise<SessionUser>;
  signOut(): Promise<void>;
  updateProfile(patch: { full_name: string; phone: string }): Promise<SessionUser>;
  /** Saves a profile photo (an already-resized JPEG) and returns the updated user. */
  updateAvatar(photo: Blob): Promise<SessionUser>;
  /** Sends a reset link when the address has an account. Never reveals whether it does. */
  requestPasswordReset(email: string): Promise<void>;
  /** Sets a new password for the signed-in user (also used after following a reset link). */
  /** Without a reset link, the current password must be given and is verified first. */
  updatePassword(password: string, current?: string): Promise<void>;
  /** True when this session came from a password-reset link (no current password needed). */
  inPasswordRecovery(): boolean;

  // public reads
  listServices(opts?: { includeInactive?: boolean }): Promise<Service[]>;
  getHours(): Promise<Hours[]>;
  getSettings(): Promise<Settings>;
  /** Taken ranges for a studio-time day (YYYY-MM-DD), without client details. */
  getBusy(day: string): Promise<BusyRange[]>;

  // client
  book(input: BookInput): Promise<Booking>;
  myBookings(): Promise<BookingView[]>;
  cancelBooking(id: string): Promise<void>;
  /** Loyalty for the signed-in user, or any user when called by the owner. */
  loyalty(userId?: string): Promise<Loyalty>;

  // owner
  agenda(range: { from: string; to: string }): Promise<AgendaItem[]>;
  setBookingStatus(id: string, status: BookingStatus): Promise<void>;
  customersOverview(): Promise<CustomerRow[]>;
  saveService(input: ServiceInput): Promise<Service>;
  deleteService(id: string): Promise<void>;
  reorderServices(ids: string[]): Promise<void>;
  saveHours(hours: Hours[]): Promise<void>;
  saveSettings(settings: Settings): Promise<void>;
  /** Live inserts and updates on bookings (owner agenda). `onState` reports whether the feed is connected. */
  subscribeBookings(cb: (e: BookingEvent) => void, onState?: (live: boolean) => void): () => void;
}
