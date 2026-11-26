import { describe, expect, it } from 'vitest';
import { DICTS, fill } from './index';
import { LANGS, LOCALE } from './types';
import { makeFormat } from './format';

type Tree = { [k: string]: string | Tree };

function leaves(obj: Tree, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') out[key] = v;
    else Object.assign(out, leaves(v, key));
  }
  return out;
}

describe('dictionaries', () => {
  const base = leaves(DICTS.en as unknown as Tree);
  for (const lang of LANGS) {
    it(`${lang} has no empty strings`, () => {
      for (const [k, v] of Object.entries(leaves(DICTS[lang] as unknown as Tree))) {
        expect(v.trim(), `${lang}:${k}`).not.toBe('');
      }
    });
    it(`${lang} covers every English key (plural forms aside)`, () => {
      const mine = leaves(DICTS[lang] as unknown as Tree);
      for (const k of Object.keys(base)) {
        const pluralKey = /\.(zero|one|two|few|many|other)$/.test(k);
        if (pluralKey) continue;
        expect(mine[k], `${lang}:${k}`).toBeDefined();
      }
    });
  }

  it('has every plural category each language needs, in every plural entry', () => {
    const plurals = (obj: Tree, prefix = ''): [string, Record<string, string>][] =>
      Object.entries(obj).flatMap(([k, v]) => {
        if (typeof v === 'string') return [];
        const key = prefix ? `${prefix}.${k}` : k;
        return 'other' in v ? [[key, v as Record<string, string>]] : plurals(v, key);
      });
    for (const lang of LANGS) {
      const cats = new Intl.PluralRules(LOCALE[lang]).resolvedOptions().pluralCategories;
      const found = plurals(DICTS[lang] as unknown as Tree);
      expect(found.length).toBeGreaterThanOrEqual(4);
      for (const [key, forms] of found) {
        for (const c of cats) expect(forms[c] ?? (lang === 'en' || lang === 'tr' ? forms.other : undefined), `${lang}:${key}:${c}`).toBeDefined();
      }
    }
  });

  it('fills placeholders', () => {
    expect(fill('Step {n} of {total}', { n: 2, total: 5 })).toBe('Step 2 of 5');
  });
});

describe('format', () => {
  it('prints lira without decimals', () => {
    const f = makeFormat('en');
    expect(f.price(750).replace(/[⁦⁩]/g, '')).toBe('750 ₺');
  });
  it('keeps latin digits in Arabic', () => {
    const f = makeFormat('ar');
    const out = f.price(1500);
    expect(out.replace(/\D/g, '')).toBe('1500');
    expect(out.endsWith('₺⁩')).toBe(true);
  });
  it('formats times in 24h studio time', () => {
    const f = makeFormat('tr');
    // 2026-07-01 09:00 UTC is 12:00 in Famagusta (UTC+3 in summer)
    expect(f.time(Date.UTC(2026, 6, 1, 9, 0)).replace(/[⁦⁩]/g, '')).toBe('12:00');
  });
});
