import { describe, it, expect } from 'vitest';
import { metaForPath } from './page-meta.ts';

describe('per-route page metadata', () => {
  it('gives each public route its own title', () => {
    const titles = [
      metaForPath('/').title,
      metaForPath('/pricing').title,
      metaForPath('/venues').title,
      metaForPath('/register').title,
    ];
    expect(new Set(titles).size).toBe(titles.length);
  });

  it('names the venue on a venue page', () => {
    const meta = metaForPath('/venue/the-gathering', 'The Gathering');
    expect(meta.title).toContain('The Gathering');
    expect(meta.description).toContain('The Gathering');
  });

  it('falls back gracefully when the venue name is unknown', () => {
    expect(metaForPath('/venue/whoever').title).toContain('Venue');
  });

  it('distinguishes a table companion from the venue page', () => {
    expect(metaForPath('/venue/the-gathering/t/t1').title).toContain('Table companion');
    expect(metaForPath('/venue/the-gathering/t/t1').title)
      .not.toBe(metaForPath('/venue/the-gathering').title);
  });

  it('treats the legacy /v/ URLs the same as /venue/', () => {
    expect(metaForPath('/v/the-gathering', 'The Gathering').title)
      .toBe(metaForPath('/venue/the-gathering', 'The Gathering').title);
  });

  it('titles the operator console', () => {
    expect(metaForPath('/manage/venue/the-gathering', 'The Gathering').title).toContain('console');
  });

  it('gives every route a non-empty description', () => {
    for (const path of ['/', '/pricing', '/venues', '/register', '/venue/x', '/manage/venue/x', '/nope']) {
      expect(metaForPath(path).description.length, path).toBeGreaterThan(20);
    }
  });
});
