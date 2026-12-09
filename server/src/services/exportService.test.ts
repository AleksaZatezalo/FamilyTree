import { describe, expect, it } from 'vitest';
import { slugify } from './exportService';

describe('slugify', () => {
  it.each([
    ['The Novaks', 'the-novaks'],
    ['Éva Müller-Čović', 'eva-muller-covic'],
    ['  --Spaced   out--  ', 'spaced-out'],
    ['a/b\\c:d', 'a-b-c-d'],
    ['Family 2026', 'family-2026'],
    ['★★★', 'family'],
    ['', 'family'],
    ['日本語', 'family'],
  ])('turns %j into %j', (name, slug) => {
    expect(slugify(name)).toBe(slug);
  });

  it('never exceeds 60 characters or ends with a dash', () => {
    const slug = slugify(`${'a'.repeat(59)} b`);
    expect(slug.length).toBeLessThanOrEqual(60);
    expect(slug.endsWith('-')).toBe(false);
  });

  it('only produces characters that are safe in a header', () => {
    expect(slugify('x"\r\nSet-Cookie: a=b; ../../etc/passwd')).toMatch(/^[a-z0-9-]+$/);
  });
});
