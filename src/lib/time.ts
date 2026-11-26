/** All slot and calendar logic runs in the studio's zone, never the device's. */
export const TZ = 'Asia/Famagusta';

const MIN = 60_000;
const DAY_MS = 86_400_000;

const partsFmt = new Map<string, Intl.DateTimeFormat>();
function fmtFor(tz: string) {
  let f = partsFmt.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    partsFmt.set(tz, f);
  }
  return f;
}

type Parts = { y: number; m: number; d: number; h: number; mi: number; s: number };

export function tzParts(ms: number, tz = TZ): Parts {
  const out: Record<string, number> = {};
  for (const p of fmtFor(tz).formatToParts(new Date(ms))) {
    if (p.type !== 'literal') out[p.type] = Number(p.value);
  }
  return { y: out.year!, m: out.month!, d: out.day!, h: out.hour! % 24, mi: out.minute!, s: out.second! };
}

/** Offset of the zone from UTC at that instant, in ms (e.g. +2h or +3h for Famagusta). */
export function tzOffset(ms: number, tz = TZ): number {
  const p = tzParts(ms, tz);
  const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s);
  return asUtc - Math.floor(ms / 1000) * 1000;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Calendar day (YYYY-MM-DD) of an instant in the zone. */
export function dayKey(ms: number, tz = TZ): string {
  const p = tzParts(ms, tz);
  return `${p.y}-${pad(p.m)}-${pad(p.d)}`;
}

function splitDay(day: string): [number, number, number] {
  const [y, m, d] = day.split('-').map(Number);
  return [y!, m!, d!];
}

/** UTC instant of a wall-clock time (minutes after midnight) on a day in the zone. */
export function zonedToUtc(day: string, minutes: number, tz = TZ): number {
  const [y, m, d] = splitDay(day);
  const guess = Date.UTC(y, m - 1, d, 0, 0) + minutes * MIN;
  const off1 = tzOffset(guess, tz);
  let t = guess - off1;
  const off2 = tzOffset(t, tz);
  if (off2 !== off1) t = guess - off2;
  return t;
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = splitDay(day);
  const t = new Date(Date.UTC(y, m - 1, d) + n * DAY_MS);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** 0 = Sunday … 6 = Saturday, matching Postgres `extract(dow)`. */
export function weekdayOf(day: string): number {
  const [y, m, d] = splitDay(day);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** "08:30" or "08:30:00" -> 510 */
export function minutesOf(hhmm: string): number {
  const [h, mi] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (mi ?? 0);
}

export function hhmm(minutes: number): string {
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

/** Minutes since local midnight in the zone. */
export function localMinutes(ms: number, tz = TZ): number {
  const p = tzParts(ms, tz);
  return p.h * 60 + p.mi;
}

/** The next `n` calendar days starting today, in the zone. */
export function nextDays(n: number, now = Date.now(), tz = TZ): string[] {
  const start = dayKey(now, tz);
  return Array.from({ length: n }, (_, i) => addDays(start, i));
}
