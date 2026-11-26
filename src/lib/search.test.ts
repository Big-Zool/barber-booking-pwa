import { describe, expect, it } from 'vitest';
import { foldForSearch } from './search';

describe('foldForSearch', () => {
  it('matches every form of i across Turkish and English casing', () => {
    expect(foldForSearch('Igor Petrov')).toContain(foldForSearch('igor'));
    expect(foldForSearch('İsmail Kaya')).toContain(foldForSearch('ismail'));
    expect(foldForSearch('Işık')).toContain(foldForSearch('isik'));
    expect(foldForSearch('IRMAK')).toBe(foldForSearch('ırmak'));
  });
  it('ignores accents and case in other scripts', () => {
    expect(foldForSearch('Aydın')).toBe('aydin');
    expect(foldForSearch('Дмитрий')).toBe(foldForSearch('ДМИТРИЙ'));
  });
});
