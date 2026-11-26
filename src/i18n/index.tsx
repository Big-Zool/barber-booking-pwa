import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { en } from './en';
import { ar } from './ar';
import { tr } from './tr';
import { ru } from './ru';
import { DIR, LANGS, LOCALE, type Lang, type Plural, type Shape } from './types';
import { makeFormat, type Format } from './format';

export type Dict = Shape<typeof en>;

export const DICTS: Record<Lang, Dict> = { en, ar, tr, ru };

const STORAGE_KEY = 'amb.lang';

/** Replace {name} placeholders. */
export function fill(str: string, vars: Record<string, string | number> = {}): string {
  return str.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

function readLang(): Lang {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v && (LANGS as readonly string[]).includes(v)) return v as Lang;
  } catch {
    /* storage unavailable */
  }
  return 'en';
}

export function applyLangToDocument(lang: Lang) {
  const html = document.documentElement;
  html.lang = lang;
  html.dir = DIR[lang];
}

type Ctx = {
  lang: Lang;
  dir: 'ltr' | 'rtl';
  t: Dict;
  f: Format;
  setLang: (l: Lang) => void;
  /** Pick the plural form for n and fill {n} (and other vars). */
  p: (forms: Plural, n: number, vars?: Record<string, string | number>) => string;
};

const I18nCtx = createContext<Ctx | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readLang);

  useEffect(() => {
    applyLangToDocument(lang);
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    try {
      localStorage.setItem(STORAGE_KEY, l);
    } catch {
      /* ignore */
    }
    setLangState(l);
  }, []);

  const value = useMemo<Ctx>(() => {
    const f = makeFormat(lang);
    const rules = new Intl.PluralRules(LOCALE[lang]);
    return {
      lang,
      dir: DIR[lang],
      t: DICTS[lang],
      f,
      setLang,
      p: (forms, n, vars) => fill(forms[rules.select(n)] ?? forms.other, { n: f.num(n), ...vars }),
    };
  }, [lang, setLang]);

  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>;
}

export function useI18n(): Ctx {
  const c = useContext(I18nCtx);
  if (!c) throw new Error('useI18n outside I18nProvider');
  return c;
}

/** Service text in the active language, falling back to English when missing. */
export function localized<F extends 'name' | 'desc'>(obj: { [K in `${F}_${Lang}`]?: string | null }, field: F, lang: Lang): string {
  const o = obj as Record<string, string | null | undefined>;
  const v = o[`${field}_${lang}`];
  return v && v.trim() ? v : (o[`${field}_en`] ?? '');
}

export { LANGS, type Lang };
