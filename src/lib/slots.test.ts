import { describe, expect, it } from 'vitest';
import { computeSlots, type SlotInput } from './slots';
import { addDays, dayKey, localMinutes, weekdayOf, zonedToUtc, hhmm } from './time';

const OPEN = { is_open: true, open_time: '08:00', close_time: '21:00' };
// Tuesday 2026-12-01 — far from "now" so the cut-off does not interfere.
const DAY = '2026-12-01';
const NOW = Date.UTC(2026, 10, 20, 12, 0);
const at = (h: number, m = 0) => zonedToUtc(DAY, h * 60 + m);
const times = (xs: number[]) => xs.map((x) => hhmm(localMinutes(x)));

const base = (o: Partial<SlotInput> = {}): SlotInput => ({
  day: DAY,
  hours: OPEN,
  stepMin: 15,
  durationMin: 30,
  bufferMin: 0,
  busy: [],
  now: NOW,
  ...o,
});

describe('time helpers', () => {
  it('converts studio wall time to UTC across DST', () => {
    // winter: UTC+2, summer: UTC+3
    expect(zonedToUtc('2026-12-01', 9 * 60)).toBe(Date.UTC(2026, 11, 1, 7, 0));
    expect(zonedToUtc('2026-07-01', 9 * 60)).toBe(Date.UTC(2026, 6, 1, 6, 0));
  });
  it('knows weekdays and calendar days in the studio zone', () => {
    expect(weekdayOf('2026-12-06')).toBe(0); // Sunday
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    // 23:30 UTC on 30 Nov is already 1 Dec in Famagusta
    expect(dayKey(Date.UTC(2026, 10, 30, 23, 30))).toBe('2026-12-01');
  });
});

describe('computeSlots', () => {
  it('returns nothing on a closed day', () => {
    expect(computeSlots(base({ hours: { ...OPEN, is_open: false } }))).toEqual([]);
    expect(computeSlots(base({ hours: undefined }))).toEqual([]);
  });

  it('steps from opening and keeps the last slot that still fits', () => {
    const s = times(computeSlots(base()));
    expect(s[0]).toBe('08:00');
    expect(s[1]).toBe('08:15');
    expect(s.at(-1)).toBe('20:30'); // 20:30 + 30 min = 21:00 closing
    expect(s).not.toContain('20:45');
  });

  it('lets back-to-back bookings touch without overlapping', () => {
    const busy = [{ start: at(10), end: at(10, 30) }];
    const s = times(computeSlots(base({ busy })));
    expect(s).toContain('09:30'); // ends exactly at 10:00
    expect(s).not.toContain('09:45');
    expect(s).not.toContain('10:00');
    expect(s).not.toContain('10:15');
    expect(s).toContain('10:30'); // starts exactly when the other ends
  });

  it('adds the home travel buffer after the service', () => {
    const busy = [{ start: at(12), end: at(13) }];
    const studio = times(computeSlots(base({ busy })));
    const home = times(computeSlots(base({ busy, bufferMin: 30 })));
    expect(studio).toContain('11:30');
    expect(home).not.toContain('11:30'); // 11:30 + 30 + 30 buffer runs into 12:00
    expect(home).toContain('11:00');
    expect(home).toContain('13:00');
  });

  it('only offers a long service where the whole of it fits', () => {
    const busy = [{ start: at(11), end: at(11, 30) }];
    const s = times(computeSlots(base({ durationMin: 90, busy })));
    expect(s).toContain('09:30');
    expect(s).not.toContain('09:45');
    expect(s).toContain('11:30');
    expect(s.at(-1)).toBe('19:30');
  });

  it('cuts off today so slots start at least 30 minutes from now', () => {
    const now = at(14, 5); // 14:05 studio time on DAY
    const s = times(computeSlots(base({ now })));
    expect(s[0]).toBe('14:45');
    expect(s).not.toContain('14:30');
  });

  it('returns nothing when the day is already over', () => {
    expect(computeSlots(base({ now: at(21) }))).toEqual([]);
  });
});
