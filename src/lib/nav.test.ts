import { describe, expect, it } from 'vitest';
import { safeNext } from './nav';

describe('safeNext', () => {
  it('keeps app paths', () => {
    expect(safeNext('/admin')).toBe('/admin');
    expect(safeNext('/book?mode=home')).toBe('/book?mode=home');
  });
  it('rejects anything that could leave the origin', () => {
    for (const bad of ['//evil.example', '/\\evil.example', 'https://evil.example', 'evil', '/a\\b', '']) {
      expect(safeNext(bad)).toBeNull();
    }
    expect(safeNext(null)).toBeNull();
  });
});
