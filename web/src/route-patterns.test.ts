import { describe, it, expect } from 'vitest';
import { FLOOR_PLAN_ROUTE, MANAGE_VENUE_TAB_ROUTE } from './route-patterns.ts';

describe('floor plan route', () => {
  it('matches the editor URL and captures the venue slug', () => {
    expect('/manage/venue/the-gathering/floor-plan'.match(FLOOR_PLAN_ROUTE)?.[1]).toBe('the-gathering');
    expect('/manage/venue/the-gathering/floor-plan/'.match(FLOOR_PLAN_ROUTE)?.[1]).toBe('the-gathering');
  });

  it('does not claim neighbouring URLs', () => {
    expect('/manage/venue/the-gathering/tables').not.toMatch(FLOOR_PLAN_ROUTE);
    expect('/manage/venue/the-gathering/floor-plan/extra').not.toMatch(FLOOR_PLAN_ROUTE);
    expect('/venue/the-gathering/floor-plan').not.toMatch(FLOOR_PLAN_ROUTE);
  });
});

// This is the whole reason the two patterns are exported: the ordering in
// router.ts is correctness, not style, and nothing about the generic pattern
// makes that visible at the call site.
describe('ordering against the generic operator console tab route', () => {
  it('the generic tab route ALSO matches the floor plan URL', () => {
    const match = '/manage/venue/the-gathering/floor-plan'.match(MANAGE_VENUE_TAB_ROUTE);
    expect(match).not.toBeNull();
    expect(match?.[2]).toBe('floor-plan');
  });

  it('so the floor plan route has to be tried first, and is strictly narrower', () => {
    // Every URL the floor plan route claims is also claimed by the generic one.
    for (const path of ['/manage/venue/a/floor-plan', '/manage/venue/the-gathering/floor-plan/']) {
      expect(path).toMatch(FLOOR_PLAN_ROUTE);
      expect(path).toMatch(MANAGE_VENUE_TAB_ROUTE);
    }
    // But not the other way round, which is what makes the narrower one first.
    expect('/manage/venue/the-gathering/tables').toMatch(MANAGE_VENUE_TAB_ROUTE);
    expect('/manage/venue/the-gathering/tables').not.toMatch(FLOOR_PLAN_ROUTE);
  });
});
