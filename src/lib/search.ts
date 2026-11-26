/**
 * Fold text for name search across languages: every form of the letter i (I, İ, ı, i)
 * becomes "i", accents are stripped, and case is ignored. So "igor" finds "Igor" in a
 * Turkish UI and "ismail" finds "İsmail" in an English one.
 */
export function foldForSearch(s: string): string {
  return s
    .replace(/[Iİı]/g, 'i')
    .normalize('NFKD')
    .replace(/\p{Mn}/gu, '')
    .toLocaleLowerCase('en')
    .trim();
}
