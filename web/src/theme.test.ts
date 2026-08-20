import { describe, it, expect } from 'vitest';
import { themeForPath } from './theme.ts';

describe('per-surface theming', () => {
  it('runs the marketing and sign-up pages light', () => {
    expect(themeForPath('/')).toBe('light');
    expect(themeForPath('/venues')).toBe('light');
    expect(themeForPath('/venues/')).toBe('light');
    expect(themeForPath('/register')).toBe('light');
    expect(themeForPath('/register-venue')).toBe('light');
  });

  it('runs the operator console light — it is a tool worked in all day', () => {
    expect(themeForPath('/manage/venue/the-gathering')).toBe('light');
    expect(themeForPath('/manage/venue/the-gathering/tables')).toBe('light');
    expect(themeForPath('/manage/venue/the-gathering/table/t1')).toBe('light');
    expect(themeForPath('/manage/venue/the-gathering/new-game')).toBe('light');
    expect(themeForPath('/manage')).toBe('light');
  });

  it('runs every venue-facing surface dark — read in the room, in the evening', () => {
    expect(themeForPath('/venue/the-gathering')).toBe('dark');
    expect(themeForPath('/venue/the-gathering/')).toBe('dark');
    expect(themeForPath('/venue/the-gathering/events')).toBe('dark');
    expect(themeForPath('/venue/the-gathering/t/table-1')).toBe('dark');
  });

  it('treats the legacy /v/ venue URLs the same as /venue/', () => {
    expect(themeForPath('/v/the-gathering')).toBe('dark');
    expect(themeForPath('/v/the-gathering/t/table-1')).toBe('dark');
  });

  it('keeps the printable table cards light — they are ink on paper', () => {
    expect(themeForPath('/venue/the-gathering/print-tables')).toBe('light');
    expect(themeForPath('/v/the-gathering/print-tables')).toBe('light');
  });

  it('does not mistake /venues for a single venue page', () => {
    // /venues is the public directory, not a venue portal; the venue matcher
    // must not swallow it.
    expect(themeForPath('/venues')).toBe('light');
  });

  it('falls back to light for unknown routes', () => {
    expect(themeForPath('/nope')).toBe('light');
    expect(themeForPath('/pricing')).toBe('light');
  });
});
