import { describe, it, expect, beforeEach } from 'vitest';
import {
  THE_GATHERING_REAL_SCHEDULE,
  getCachedRealSpace,
  getCachedRealHappenings,
  getCachedTogetheredSpotId,
  setCachedTogetheredSpotId,
} from './real-venue-state.ts';

// vitest's default 'node' environment has no `localStorage` global (unlike a
// real browser). real-venue-state.ts already guards every access behind
// `typeof localStorage !== 'undefined'` for that environment, but exercising
// the cache round-trip here needs a minimal in-memory stand-in.
if (typeof (globalThis as any).localStorage === 'undefined') {
  const store = new Map<string, string>();
  (globalThis as any).localStorage = {
    getItem: (k: string) => (store.has(k) ? (store.get(k) as string) : null),
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
  };
}

describe('THE_GATHERING_REAL_SCHEDULE (task-5: real published schedule, no fabricated data)', () => {
  it('covers exactly the six real nights named in the pilot plan (MTG counted twice, Thu + Sun)', () => {
    expect(THE_GATHERING_REAL_SCHEDULE).toHaveLength(7);
    const titles = THE_GATHERING_REAL_SCHEDULE.map((e) => e.title);
    expect(titles.some((t) => /board games/i.test(t))).toBe(true);
    expect(titles.some((t) => /kill\s*?team/i.test(t))).toBe(true);
    expect(titles.some((t) => /yu-gi-oh/i.test(t))).toBe(true);
    expect(titles.filter((t) => /magic/i.test(t))).toHaveLength(2); // Thu + Sun
    expect(titles.some((t) => /40,?000|40k/i.test(t) && /sigmar/i.test(t))).toBe(true);
    expect(titles.some((t) => /pokemon/i.test(t))).toBe(true);
  });

  it('every entry has a real sourced start time and no fabricated end time', () => {
    THE_GATHERING_REAL_SCHEDULE.forEach((entry) => {
      expect(entry.startTime).toMatch(/^\d{2}:\d{2}$/);
      expect(entry.sourceUrl).toBe('https://www.gathering.ie/the-club');
      // The schedule source entry type intentionally has no `endTime` field —
      // if one gets added later it must not be populated without a real source.
      expect((entry as any).endTime).toBeUndefined();
    });
  });

  it('every entry has a Calendarius-recognised weekday value', () => {
    const validDayNames = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
    THE_GATHERING_REAL_SCHEDULE.forEach((entry) => {
      expect(validDayNames).toContain(entry.weekday);
    });
  });

  it('has unique local keys so publish-tracking cannot collide', () => {
    const keys = THE_GATHERING_REAL_SCHEDULE.map((e) => e.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('real-venue-state browser cache helpers (convenience only, never source of truth)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns null/empty when nothing has been cached yet', () => {
    expect(getCachedRealSpace('the-gathering')).toBeNull();
    expect(getCachedRealHappenings('the-gathering')).toEqual([]);
    expect(getCachedTogetheredSpotId('the-gathering')).toBeNull();
  });

  it('round-trips a ToGethered spot id set by the operator console', () => {
    setCachedTogetheredSpotId('the-gathering', 'spot-gathering-limerick');
    expect(getCachedTogetheredSpotId('the-gathering')).toBe('spot-gathering-limerick');
  });

  it('clears the cached spot id when set to an empty string', () => {
    setCachedTogetheredSpotId('the-gathering', 'spot-gathering-limerick');
    setCachedTogetheredSpotId('the-gathering', '   ');
    expect(getCachedTogetheredSpotId('the-gathering')).toBeNull();
  });
});
