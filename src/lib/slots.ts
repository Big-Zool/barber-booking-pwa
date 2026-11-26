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

/**
 * Start times (UTC ms) that can be booked on a day. A slot is kept only if the whole
 * service fits before closing, its blocked range (service + buffer) does not overlap a
 * busy range, and it starts at least `leadMin` minutes from now.
 */
export function computeSlots({ day, hours, stepMin, durationMin, bufferMin, busy, now, leadMin = MIN_LEAD_MIN, tz = TZ }: SlotInput): number[] {
  if (!hours || !hours.is_open || stepMin <= 0 || durationMin <= 0) return [];
  const open = minutesOf(hours.open_time);
  const close = minutesOf(hours.close_time);
  const earliest = now + leadMin * MIN;
  const out: number[] = [];
  for (let t = open; t + durationMin <= close; t += stepMin) {
    const start = zonedToUtc(day, t, tz);
    if (start < earliest) continue;
    const block = { start, end: start + (durationMin + bufferMin) * MIN };
    if (busy.some((b) => overlaps(block, b))) continue;
    out.push(start);
  }
  return out;
}
