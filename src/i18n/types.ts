export const LANGS = ['en', 'ar', 'tr', 'ru'] as const;
export type Lang = (typeof LANGS)[number];

/** Plural forms, selected through Intl.PluralRules. `other` is always required. */
export type Plural = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
export const plural = (p: Plural): Plural => p;

/** Recursively widen a dictionary shape so every language must provide every key. */
export type Shape<T> = T extends Plural
  ? Plural
  : T extends string
    ? string
    : T extends readonly string[]
      ? string[]
      : { [K in keyof T]: Shape<T[K]> };

export const LOCALE: Record<Lang, string> = {
  en: 'en-GB',
  ar: 'ar-u-nu-latn',
  tr: 'tr-TR',
  ru: 'ru-RU',
};

export const DIR: Record<Lang, 'ltr' | 'rtl'> = { en: 'ltr', ar: 'rtl', tr: 'ltr', ru: 'ltr' };

export const SHORT: Record<Lang, string> = { en: 'EN', ar: 'ع', tr: 'TR', ru: 'RU' };
export const NATIVE: Record<Lang, string> = { en: 'English', ar: 'العربية', tr: 'Türkçe', ru: 'Русский' };
