import { describe, it, expect, beforeEach } from 'vitest';
import {
  COMPETIOS_PUBLIC_PREFIX,
  CompetiosEvent,
  fetchPublicEvent,
  fetchPublicEvents,
  fetchPublicTournament,
  isCompetiosCanonicalPath,
} from './api/competios-api.ts';
import {
  cacheVenueCompetitions,
  entryFeeLabel,
  eventToCompetitionItems,
  gameTitleFor,
  getPublicVenueCompetitions,
  getVenueCompetiosPaths,
  hydrateVenueCompetitions,
  linkVenueCompetiosPath,
  loadVenueCompetitions,
  toCompetitionItem,
} from './competios-competitions.ts';

// vitest's default 'node' environment has no `localStorage` global. The modules
// under test already guard every access behind `typeof localStorage !==
// 'undefined'`, but the link table and the read cache are the point here, so
// they need the same minimal in-memory stand-in real-venue-state.test.ts uses.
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

// Shaped exactly like a live api4competios EventDTO. Field names and value
// vocabularies are pinned against competios/backend/api4competios
// (event_api_types.go) and backend/competios/types.go.
const THE_GATHERING_EVENT: CompetiosEvent = {
  slug: 'the-gathering-lorcana-summer-cup',
  canonicalPath: '/events/the-gathering-lorcana-summer-cup',
  name: 'Lorcana Summer Cup',
  description: 'Eight-player knockout run at The Gathering.',
  kind: 'tournament',
  otherSport: 'Disney Lorcana',
  status: 'published',
  version: 3,
  tournaments: [
    {
      slug: 'main',
      canonicalPath: '/events/the-gathering-lorcana-summer-cup/tournaments/main',
      name: 'Main Bracket',
      description: 'Single elimination, eight players.',
      activityKey: 'organiser-scored',
      entryKind: 'individual',
      format: 'single-elimination',
      capacity: 8,
      admission: 'organiser-managed',
      lifecycle: 'published',
      status: 'active',
      version: 4,
      competitionVersion: 9,
      enrolledCount: 8,
      waitlistedCount: 0,
      price: {
        offerID: 'offer-1',
        offerVersion: 1,
        amountMinor: 500,
        currency: 'EUR',
        chargeBasis: 'per-entry',
        offerChecksum: 'abc',
        fulfilmentMode: 'at-venue',
      },
    },
  ],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('competios-api (pinned to the live /v0/api4competios contract)', () => {
  it('addresses the public routes under the stripped host prefix', async () => {
    const seen: string[] = [];
    const fake: typeof fetch = async (input) => {
      seen.push(String(input));
      return jsonResponse([]);
    };
    await fetchPublicEvents(fake);
    expect(seen[0]).toContain(`${COMPETIOS_PUBLIC_PREFIX}/events`);
    expect(seen[0]).toMatch(/^https:\/\/api\.sneat\.cloud\//);
  });

  it('never appends a query string — servePublic 404s any request with one', async () => {
    const seen: string[] = [];
    const fake: typeof fetch = async (input) => {
      seen.push(String(input));
      return jsonResponse(THE_GATHERING_EVENT);
    };
    await fetchPublicEvent('/events/the-gathering-lorcana-summer-cup', fake);
    expect(seen[0]).not.toContain('?');
  });

  it('issues a plain GET with no custom header, so no CORS preflight is provoked', async () => {
    let init: RequestInit | undefined;
    const fake: typeof fetch = async (_input, requestInit) => {
      init = requestInit;
      return jsonResponse([]);
    };
    await fetchPublicEvents(fake);
    expect(init?.method).toBe('GET');
    // OPTIONS is answered 405 by Competios, so the only safe headers are the
    // CORS-safelisted ones.
    expect(Object.keys((init?.headers ?? {}) as Record<string, string>)).toEqual(['Accept']);
  });

  it('validates canonical paths instead of deriving them', () => {
    expect(isCompetiosCanonicalPath('/events/the-gathering-lorcana-summer-cup')).toBe(true);
    expect(isCompetiosCanonicalPath('/events/crcc/season-1/tournaments/main')).toBe(true);
    expect(isCompetiosCanonicalPath('/venues/the-gathering')).toBe(false);
    expect(isCompetiosCanonicalPath('/events/Bad_Slug')).toBe(false);
    expect(isCompetiosCanonicalPath('/events')).toBe(false);
  });

  it('rejects a non-canonical path before making a request', async () => {
    let called = false;
    const fake: typeof fetch = async () => {
      called = true;
      return jsonResponse({});
    };
    await expect(fetchPublicTournament('/venues/the-gathering', fake)).rejects.toThrow(/canonical/);
    expect(called).toBe(false);
  });

  it('surfaces a non-2xx as a typed error carrying the status', async () => {
    const fake: typeof fetch = async () => jsonResponse({ error: { code: 'not_found' } }, 404);
    await expect(fetchPublicEvent('/events/nope', fake)).rejects.toMatchObject({ status: 404 });
  });
});

describe('competios-competitions mapping', () => {
  beforeEach(() => localStorage.clear());

  it('maps a live tournament projection onto the portal item without inventing anything', () => {
    const item = toCompetitionItem(THE_GATHERING_EVENT, THE_GATHERING_EVENT.tournaments[0]);
    expect(item.title).toBe('Main Bracket');
    expect(item.gameTitle).toBe('Disney Lorcana');
    expect(item.format).toBe('Single Elimination');
    expect(item.stage).toBe('In Progress');
    expect(item.status).toBe('in_progress');
    expect(item.registeredPlayers).toBe(8);
    expect(item.maxPlayers).toBe(8);
    expect(item.entryFee).toBe('€5.00');

    // Competios carries no prize pool and no sanctioning tier, so neither is
    // set and the renderer omits both cells.
    expect(item.prizePool).toBeUndefined();
    expect(item.tier).toBeUndefined();
    // Physical table allocation is GameTable's own job and is not done yet.
    expect(item.allocatedTables).toBe('');
    // A tournament summary carries no times.
    expect(item.dateSchedule).toBe('Schedule not published');
  });

  it('maps every Competios competition status onto a portal status', () => {
    const statuses = ['enrolling', 'locked', 'active', 'completed', 'cancelled'];
    const mapped = statuses.map((status) =>
      toCompetitionItem(THE_GATHERING_EVENT, { ...THE_GATHERING_EVENT.tournaments[0], status }),
    );
    expect(mapped.map((m) => m.status)).toEqual([
      'upcoming',
      'upcoming',
      'in_progress',
      'completed',
      'completed',
    ]);
    expect(mapped.map((m) => m.stage)).toEqual([
      'Registration Open',
      'Entries Closed',
      'In Progress',
      'Completed',
      'Cancelled',
    ]);
  });

  it('calls a zero-amount offer free and omits an unreadable one', () => {
    const tournament = THE_GATHERING_EVENT.tournaments[0];
    expect(entryFeeLabel({ ...tournament, price: { ...tournament.price, amountMinor: 0 } })).toBe('Free');
    expect(entryFeeLabel({ ...tournament, price: { ...tournament.price, currency: '' } })).toBeUndefined();
  });

  it('prefers otherSport, since a board game is outside the sport vocabulary', () => {
    expect(gameTitleFor(THE_GATHERING_EVENT)).toBe('Disney Lorcana');
    expect(gameTitleFor({ ...THE_GATHERING_EVENT, otherSport: undefined, sport: 'chess' })).toBe('chess');
    expect(gameTitleFor({ ...THE_GATHERING_EVENT, otherSport: undefined, sport: undefined })).toBe('');
  });

  it('renders one item per tournament under an event', () => {
    const twoTournaments: CompetiosEvent = {
      ...THE_GATHERING_EVENT,
      tournaments: [
        THE_GATHERING_EVENT.tournaments[0],
        { ...THE_GATHERING_EVENT.tournaments[0], slug: 'side', name: 'Side Event', status: 'enrolling' },
      ],
    };
    expect(eventToCompetitionItems(twoTournaments).map((i) => i.title)).toEqual(['Main Bracket', 'Side Event']);
  });
});

describe('venue <-> Competios link table', () => {
  beforeEach(() => localStorage.clear());

  it('stores only paths Competios could have issued', () => {
    linkVenueCompetiosPath('the-gathering', '/events/the-gathering-lorcana-summer-cup');
    expect(getVenueCompetiosPaths('the-gathering')).toEqual(['/events/the-gathering-lorcana-summer-cup']);
    expect(() => linkVenueCompetiosPath('the-gathering', 'the-gathering-lorcana-summer-cup')).toThrow();
  });

  it('is idempotent', () => {
    linkVenueCompetiosPath('the-gathering', '/events/a-cup');
    linkVenueCompetiosPath('the-gathering', '/events/a-cup');
    expect(getVenueCompetiosPaths('the-gathering')).toHaveLength(1);
  });

  it('reads a venue\'s competitions through its linked events', async () => {
    linkVenueCompetiosPath('the-gathering', '/events/the-gathering-lorcana-summer-cup');
    const fake: typeof fetch = async () => jsonResponse(THE_GATHERING_EVENT);
    const { competitions, errors } = await loadVenueCompetitions('the-gathering', fake);
    expect(errors).toEqual([]);
    expect(competitions.map((c) => c.title)).toEqual(['Main Bracket']);
  });

  it('keeps the events that loaded when one of them fails', async () => {
    linkVenueCompetiosPath('the-gathering', '/events/good-cup');
    linkVenueCompetiosPath('the-gathering', '/events/gone-cup');
    const fake: typeof fetch = async (input) =>
      String(input).includes('gone-cup')
        ? jsonResponse({ error: { code: 'not_found' } }, 404)
        : jsonResponse(THE_GATHERING_EVENT);
    const { competitions, errors } = await loadVenueCompetitions('the-gathering', fake);
    expect(competitions).toHaveLength(1);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('gone-cup');
  });

  it('does not touch the cache when a read only partly succeeded', async () => {
    cacheVenueCompetitions('the-gathering', [
      { ...toCompetitionItem(THE_GATHERING_EVENT, THE_GATHERING_EVENT.tournaments[0]), title: 'Previously read' },
    ]);
    linkVenueCompetiosPath('the-gathering', '/events/good-cup');
    linkVenueCompetiosPath('the-gathering', '/events/gone-cup');
    const fake: typeof fetch = async (input) =>
      String(input).includes('gone-cup')
        ? jsonResponse({ error: { code: 'not_found' } }, 404)
        : jsonResponse(THE_GATHERING_EVENT);
    await hydrateVenueCompetitions('the-gathering', fake);
    expect(getPublicVenueCompetitions('the-gathering', null).map((c) => c.title)).toEqual(['Previously read']);
  });

  it('is a no-op for a venue with no linked events, so a stored list survives', async () => {
    const result = await hydrateVenueCompetitions('a-venue-not-on-competios', async () => jsonResponse([]));
    expect(result).toBeNull();
  });

  it('shows nothing rather than the demo seed for a venue with neither source', () => {
    expect(getPublicVenueCompetitions('brand-new-venue', null)).toEqual([]);
  });

  it('prefers Competios over a locally stored list', async () => {
    linkVenueCompetiosPath('the-gathering', '/events/the-gathering-lorcana-summer-cup');
    await hydrateVenueCompetitions('the-gathering', async () => jsonResponse(THE_GATHERING_EVENT));
    const stored = [
      { ...toCompetitionItem(THE_GATHERING_EVENT, THE_GATHERING_EVENT.tournaments[0]), title: 'Local only' },
    ];
    expect(getPublicVenueCompetitions('the-gathering', stored).map((c) => c.title)).toEqual(['Main Bracket']);
  });
});
