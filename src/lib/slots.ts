import { minutesOf, TZ, zonedToUtc } from './time';

export const MIN_LEAD_MIN = 30;
const MIN = 60_000;

export type Range = { start: number; end: number };

export type SlotInput = {
  /** Studio-time calendar day, YYYY-MM-DD */
  day: string;
  hours: { is_open: boolean; open_time: string; close_time: string } | undefined;
  stepMin: number;
  durationMin: number;
  /** Travel buffer blocked after the service (home visits); 0 for the studio. */
  bufferMin: number;
  busy: Range[];
  now: number;
  leadMin?: number;
  tz?: string;
};

export const overlaps = (a: Range, b: Range) => a.start < b.end && a.end > b.start;

/** Opening and closing as real instants, or null on a closed or malformed day. */
export function dayBounds(day: string, hours: SlotInput['hours'], tz = TZ): { open: number; close: number } | null {
  if (!hours || !hours.is_open) return null;
  const open = zonedToUtc(day, minutesOf(hours.open_time), tz);
  const close = zonedToUtc(day, minutesOf(hours.close_time), tz);
  return close > open ? { open, close } : null;
}

/**
 * Start times (UTC ms) that can be booked on a day. A slot is kept only if the whole
 * service fits before closing, its blocked range (service + buffer) does not overlap a
 * busy range, and it starts at least `leadMin` minutes from now.
 *
 * Slots step through real elapsed time from the opening instant, so a daylight-saving
 * day never yields a wall-clock time that does not exist, a duplicate, or a slot that
 * runs past closing.
 */
export function computeSlots({ day, hours, stepMin, durationMin, bufferMin, busy, now, leadMin = MIN_LEAD_MIN, tz = TZ }: SlotInput): number[] {
  const bounds = dayBounds(day, hours, tz);
  if (!bounds || stepMin <= 0 || durationMin <= 0) return [];
  const earliest = now + leadMin * MIN;
  const out: number[] = [];
  for (let start = bounds.open; start + durationMin * MIN <= bounds.close; start += stepMin * MIN) {
    if (start < earliest) continue;
    const block = { start, end: start + (durationMin + bufferMin) * MIN };
    if (busy.some((b) => overlaps(block, b))) continue;
    out.push(start);
  }
  return out;
}
