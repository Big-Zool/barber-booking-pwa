import { TZ, zonedToUtc } from '../lib/time';
import { LOCALE, type Lang } from './types';

/** Left-to-right isolate so prices and times stay readable inside Arabic text. */
const LRI = '⁦';
const PDI = '⁩';
export const isolate = (s: string) => `${LRI}${s}${PDI}`;

export type Format = ReturnType<typeof makeFormat>;

export function makeFormat(lang: Lang) {
  const loc = LOCALE[lang];
  const num = new Intl.NumberFormat(loc, { maximumFractionDigits: 0 });
  const time = new Intl.DateTimeFormat(loc, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: TZ });
  const dateLong = new Intl.DateTimeFormat(loc, { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ });
  const dateShort = new Intl.DateTimeFormat(loc, { weekday: 'short', day: 'numeric', month: 'short', timeZone: TZ });
  const dateJoin = new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short', year: 'numeric', timeZone: TZ });
  const wdShort = new Intl.DateTimeFormat(loc, { weekday: 'short', timeZone: TZ });
  const wdLong = new Intl.DateTimeFormat(loc, { weekday: 'long', timeZone: 'UTC' });
  const dayNum = new Intl.DateTimeFormat(loc, { day: 'numeric', timeZone: TZ });
  const monShort = new Intl.DateTimeFormat(loc, { month: 'short', timeZone: TZ });

  const noon = (day: string) => zonedToUtc(day, 12 * 60);

  return {
    locale: loc,
    num: (n: number) => num.format(n),
    /** "750 ₺" — no decimals. */
    price: (n: number) => isolate(`${num.format(n)} ₺`),
    time: (ms: number) => isolate(time.format(ms)),
    dateLong: (ms: number) => dateLong.format(ms),
    dateShort: (ms: number) => dateShort.format(ms),
    dateJoin: (ms: number) => dateJoin.format(ms),
    /** Day-strip pieces for a YYYY-MM-DD key. */
    dayChip: (day: string) => {
      const ms = noon(day);
      return { weekday: wdShort.format(ms), day: dayNum.format(ms), month: monShort.format(ms) };
    },
    dayLong: (day: string) => dateLong.format(noon(day)),
    /** 0 = Sunday. 2023-01-01 was a Sunday. */
    weekday: (i: number) => wdLong.format(Date.UTC(2023, 0, 1 + i, 12)),
  };
}
