import { useCallback, useEffect, useState } from 'react';
import type { BookingMode } from '../../data/types';

export type Draft = {
  mode: BookingMode | null;
  serviceId: string | null;
  day: string | null;
  /** ISO instant of the chosen start */
  slot: string | null;
  address: string;
  note: string;
  useReward: boolean;
  step: number;
};

export const EMPTY_DRAFT: Draft = { mode: null, serviceId: null, day: null, slot: null, address: '', note: '', useReward: false, step: 0 };

export const DRAFT_KEY = 'amb.book.draft';

function read(): Draft {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (raw) return { ...EMPTY_DRAFT, ...(JSON.parse(raw) as Partial<Draft>) };
  } catch {
    /* ignore */
  }
  return EMPTY_DRAFT;
}

/** Booking choices that survive a page refresh (and a sign-in in the middle). */
export function useDraft() {
  const [draft, setDraft] = useState<Draft>(read);
  useEffect(() => {
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      /* ignore */
    }
  }, [draft]);
  const clear = useCallback(() => {
    try {
      sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      /* ignore */
    }
    setDraft(EMPTY_DRAFT);
  }, []);
  return [draft, setDraft, clear] as const;
}

export type StepKey = 'where' | 'service' | 'day' | 'time' | 'address' | 'confirm';

export const stepsFor = (mode: BookingMode | null): StepKey[] =>
  mode === 'home' ? ['where', 'service', 'day', 'time', 'address', 'confirm'] : ['where', 'service', 'day', 'time', 'confirm'];

/** Hand-off from the booking flow to /confirmed. */
export const LAST_BOOKING_KEY = 'amb.book.last';

/** Forget booking choices and the last confirmation (called on sign-out). */
export function clearBookingStorage() {
  try {
    sessionStorage.removeItem(DRAFT_KEY);
    sessionStorage.removeItem(LAST_BOOKING_KEY);
  } catch {
    /* ignore */
  }
}
