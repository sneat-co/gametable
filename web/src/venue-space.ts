// Resolving a venue slug to the venue's REAL Sneat space id.
//
// This exists because there are two kinds of "space id" in this codebase and
// only one of them is real:
//
//   * `venue-registry.ts` mints `space-${slug}` ids for its browser-local
//     records, and the operator console's `getActiveSpace().id` hands them
//     out. They are fabrications. Nothing on the backend has ever heard of
//     them, and sending one to an API is a request that can only 404 — or
//     worse, silently address a different venue.
//   * `real-venue-state.ts` caches the id that `create_space` /
//     `register_space` actually returned, and `list_manageable` returns the
//     ids of spaces the signed-in operator really administers.
//
// Anything that writes to the backend must resolve through here, and must be
// prepared to be told "this venue is not registered". Guessing an id is worse
// than refusing to save.

import { getCachedRealSpace } from './real-venue-state.ts';
import { listManageableVenuesViaSneatApi, type ManageableSpace } from './api/sneat-api.ts';

export type VenueSpaceResolution =
  | { kind: 'resolved'; spaceId: string; source: 'cache' | 'title-match' }
  | { kind: 'unregistered'; message: string }
  | { kind: 'lookup-failed'; message: string };

/** The message the operator sees when no real space id can be found. */
export const UNREGISTERED_VENUE_MESSAGE =
  'This venue is not registered on the Sneat backend in this browser — register it first.';

/**
 * Picks the manageable space whose title matches the venue, ignoring case and
 * surrounding whitespace.
 *
 * An exact-title match and nothing looser: two venues in the same account can
 * have similar names, and a fuzzy match here would write one venue's floor
 * plan into the other's record.
 */
export function matchManageableVenueByTitle(spaces: ManageableSpace[], title: string): ManageableSpace | null {
  const wanted = title.trim().toLowerCase();
  if (!wanted) return null;
  const matches = spaces.filter((s) => s.title.trim().toLowerCase() === wanted);
  return matches.length === 1 ? matches[0] : null;
}

export interface ResolveVenueSpaceOptions {
  /** Injected for tests; defaults to the real authenticated API call. */
  listManageableVenues?: () => Promise<ManageableSpace[]>;
}

/**
 * Resolves a venue slug to a real backend space id: the id this browser has
 * cached from an actual registration first, then an exact title match among
 * the spaces the signed-in operator manages.
 *
 * There is deliberately no third fallback. `space-${slug}` is never returned.
 */
export async function resolveVenueSpaceId(
  slug: string,
  title: string,
  options: ResolveVenueSpaceOptions = {},
): Promise<VenueSpaceResolution> {
  const cached = getCachedRealSpace(slug);
  if (cached?.spaceId) {
    return { kind: 'resolved', spaceId: cached.spaceId, source: 'cache' };
  }

  const list = options.listManageableVenues ?? listManageableVenuesViaSneatApi;
  let spaces: ManageableSpace[];
  try {
    spaces = await list();
  } catch (err) {
    // Not signed in, offline, or the API refused. We cannot tell which, and
    // saying "not registered" would be a claim we have not earned.
    return {
      kind: 'lookup-failed',
      message: `Could not check which venues you manage: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  const matched = matchManageableVenueByTitle(spaces, title);
  if (matched) {
    return { kind: 'resolved', spaceId: matched.spaceID, source: 'title-match' };
  }
  return { kind: 'unregistered', message: UNREGISTERED_VENUE_MESSAGE };
}
