import { describe, it, expect, beforeEach } from 'vitest';
import {
  UNREGISTERED_VENUE_MESSAGE,
  matchManageableVenueByTitle,
  resolveVenueSpaceId,
} from './venue-space.ts';
import type { ManageableSpace } from './api/sneat-api.ts';

// vitest's default 'node' environment has no `localStorage` global, and the
// cached-real-space branch is exactly what these tests exercise. Same minimal
// in-memory stand-in the other suites in this repo use — no jsdom, no new
// devDependency, no lockfile churn.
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

const space = (spaceID: string, title: string): ManageableSpace => ({ spaceID, title, spaceType: 'company' });

// getCachedRealSpace reads localStorage directly; the tests below drive it
// through the real key rather than stubbing the module, so the cache branch is
// exercised exactly as production does it.
const CACHE_KEY = (slug: string) => `gametable_real_space_${slug}`;

describe('matchManageableVenueByTitle', () => {
  const spaces = [space('sp1', 'The Gathering'), space('sp2', 'The Trading Post')];

  it('matches on title, ignoring case and surrounding space', () => {
    expect(matchManageableVenueByTitle(spaces, '  the gathering ')?.spaceID).toBe('sp1');
  });

  it('does not match a partial or a different title', () => {
    expect(matchManageableVenueByTitle(spaces, 'Gathering')).toBeNull();
    expect(matchManageableVenueByTitle(spaces, 'Somewhere Else')).toBeNull();
  });

  // Writing one venue's floor plan into another venue's record is the failure
  // this refuses to risk.
  it('refuses an ambiguous match rather than picking one', () => {
    const twins = [space('sp1', 'The Gathering'), space('sp2', 'the gathering')];
    expect(matchManageableVenueByTitle(twins, 'The Gathering')).toBeNull();
  });

  it('refuses an empty title', () => {
    expect(matchManageableVenueByTitle(spaces, '   ')).toBeNull();
  });
});

describe('resolveVenueSpaceId', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('prefers the id this browser cached from a real registration', async () => {
    localStorage.setItem(
      CACHE_KEY('the-gathering'),
      JSON.stringify({ spaceId: 'real-space-1', provisionedAt: '2026-09-01T00:00:00Z' }),
    );
    const result = await resolveVenueSpaceId('the-gathering', 'The Gathering', {
      listManageableVenues: async () => {
        throw new Error('must not be called when the cache answers');
      },
    });
    expect(result).toEqual({ kind: 'resolved', spaceId: 'real-space-1', source: 'cache' });
  });

  it('falls back to an exact title match among the venues the operator manages', async () => {
    const result = await resolveVenueSpaceId('the-gathering', 'The Gathering', {
      listManageableVenues: async () => [space('sp-9', 'The Gathering')],
    });
    expect(result).toEqual({ kind: 'resolved', spaceId: 'sp-9', source: 'title-match' });
  });

  // The whole point of this module: `space-${slug}` is a browser-local
  // fabrication and must never be handed to an API.
  it('never invents an id from the slug when nothing matches', async () => {
    const result = await resolveVenueSpaceId('the-gathering', 'The Gathering', {
      listManageableVenues: async () => [space('sp-1', 'Some Other Venue')],
    });
    expect(result).toEqual({ kind: 'unregistered', message: UNREGISTERED_VENUE_MESSAGE });
    expect(JSON.stringify(result)).not.toContain('space-the-gathering');
  });

  it('says the lookup failed rather than claiming the venue is unregistered', async () => {
    const result = await resolveVenueSpaceId('the-gathering', 'The Gathering', {
      listManageableVenues: async () => {
        throw new Error('401 not signed in');
      },
    });
    expect(result.kind).toBe('lookup-failed');
    if (result.kind === 'lookup-failed') expect(result.message).toContain('401 not signed in');
  });

  it('ignores a cache entry with no space id', async () => {
    localStorage.setItem(CACHE_KEY('the-gathering'), JSON.stringify({ provisionedAt: 'x' }));
    const result = await resolveVenueSpaceId('the-gathering', 'The Gathering', {
      listManageableVenues: async () => [space('sp-9', 'The Gathering')],
    });
    expect(result).toMatchObject({ kind: 'resolved', source: 'title-match' });
  });
});
