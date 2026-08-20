// Venue competitions, read from Competios.
//
// This module replaces `INITIAL_COMPETITIONS` (data.ts) as the source of the
// public venue portal's Competitions tab. That array is seeded demo content —
// an "MTG Regional Championship Qualifier" with a "Pro Tour Invite + €500 Cash"
// prize pool — attributed to a real venue on a public page. Nothing here
// invents a value: every field is either carried by a Competios projection or
// left unset so the renderer omits it.
//
// Competios owns the competition entity; GameTable owns only the link to it
// (spec/plans/the-gathering-pilot.md task-10: "GameTable stores only typed
// opaque references, never derived or copied IDs").

import { CompetitionItem } from './data.ts';
import {
  CompetiosEvent,
  CompetiosTournament,
  fetchPublicEvent,
  isCompetiosCanonicalPath,
} from './api/competios-api.ts';

const VENUE_COMPETIOS_PATHS_PREFIX = 'gametable_competios_paths_';

/**
 * The Competios Event canonical paths a venue has claimed.
 *
 * A path is only ever *stored*, never derived: it is whatever Competios
 * returned from the organiser create call. The public Events list carries no
 * Space identity, so there is no way to ask Competios "which events belong to
 * this venue?" — this link table is what makes a venue's competitions
 * addressable, and an empty one means the venue genuinely has none yet.
 */
export function getVenueCompetiosPaths(venueSlug: string): string[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`${VENUE_COMPETIOS_PATHS_PREFIX}${venueSlug}`);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((value): value is string => typeof value === 'string' && isCompetiosCanonicalPath(value));
  } catch {
    return [];
  }
}

/** Records one Competios Event as belonging to this venue. Idempotent. */
export function linkVenueCompetiosPath(venueSlug: string, canonicalPath: string): string[] {
  if (!isCompetiosCanonicalPath(canonicalPath)) {
    throw new Error(`refusing to link a non-canonical Competios path: ${canonicalPath}`);
  }
  const paths = getVenueCompetiosPaths(venueSlug);
  if (!paths.includes(canonicalPath)) paths.push(canonicalPath);
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(`${VENUE_COMPETIOS_PATHS_PREFIX}${venueSlug}`, JSON.stringify(paths));
  }
  return paths;
}

// --- Projection -> CompetitionItem -----------------------------------------

/** Competios' competition status, as carried by TournamentDTO.status. */
const STATUS_BY_COMPETIOS_STATUS: Record<string, CompetitionItem['status']> = {
  enrolling: 'upcoming',
  locked: 'upcoming',
  active: 'in_progress',
  completed: 'completed',
  cancelled: 'completed',
};

/** Short pill text. Says what Competios says, and nothing more. */
const STAGE_BY_COMPETIOS_STATUS: Record<string, string> = {
  enrolling: 'Registration Open',
  locked: 'Entries Closed',
  active: 'In Progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

const FORMAT_LABELS: Record<string, string> = {
  'single-elimination': 'Single Elimination',
  'round-robin': 'Round Robin',
};

export function formatLabel(format: string): string {
  return FORMAT_LABELS[format] ?? format;
}

/**
 * The entry fee exactly as Competios priced it. A zero-amount offer is free;
 * anything else is rendered in its own currency. There is no default and no
 * fallback — an unreadable offer yields `undefined` so the renderer omits the
 * whole "Entry Fee" cell rather than showing a made-up price.
 */
export function entryFeeLabel(tournament: CompetiosTournament): string | undefined {
  const price = tournament.price;
  if (!price || typeof price.amountMinor !== 'number') return undefined;
  if (price.amountMinor === 0) return 'Free';
  if (!price.currency) return undefined;
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: price.currency })
      .format(price.amountMinor / 100);
  } catch {
    return undefined;
  }
}

/**
 * What the venue calls the game.
 *
 * Competios classifies an Event by sport key, with `otherSport` carrying the
 * free-text name for anything outside its sport vocabulary — which is where a
 * board game or TCG lands. Neither is invented if both are absent.
 */
export function gameTitleFor(event: CompetiosEvent): string {
  return event.otherSport?.trim() || event.sport?.trim() || '';
}

/**
 * Maps one Competios Tournament onto the CompetitionItem the portal renders.
 *
 * Deliberately absent, because Competios does not carry them and GameTable
 * must not invent them:
 *   - `prizePool`  — no prize concept exists in the Competios projection.
 *   - `tier`       — no sanctioning tier exists either.
 *   - `allocatedTables` — physical table allocation is GameTable's own job and
 *     is not done yet (the-gathering-pilot task-11); an empty string is honest
 *     and the Competitions tab does not render this field.
 *   - `dateSchedule` — a Tournament summary carries no times. Only the
 *     per-tournament detail read exposes contest `scheduledAt`, so the list
 *     says the schedule is not published rather than guessing one.
 */
export function toCompetitionItem(event: CompetiosEvent, tournament: CompetiosTournament): CompetitionItem {
  const status = STATUS_BY_COMPETIOS_STATUS[tournament.status] ?? 'upcoming';
  return {
    id: tournament.canonicalPath,
    title: tournament.name,
    gameTitle: gameTitleFor(event),
    format: formatLabel(tournament.format),
    stage: STAGE_BY_COMPETIOS_STATUS[tournament.status] ?? tournament.status,
    status,
    dateSchedule: 'Schedule not published',
    registeredPlayers: tournament.enrolledCount ?? 0,
    maxPlayers: tournament.capacity ?? 0,
    allocatedTables: '',
    entryFee: entryFeeLabel(tournament),
    description: tournament.description || event.description || '',
  };
}

/** Every Tournament under an Event, as portal-renderable items. */
export function eventToCompetitionItems(event: CompetiosEvent): CompetitionItem[] {
  return (event.tournaments ?? []).map((tournament) => toCompetitionItem(event, tournament));
}

/**
 * Reads this venue's competitions from Competios.
 *
 * One unreachable or deleted Event must not blank out the others, so each read
 * is settled independently and failures are reported alongside whatever did
 * load. A caller that gets `competitions: []` with a non-empty `errors` is
 * looking at a fetch problem, not at a venue with no competitions — the two
 * render differently and must not be conflated.
 */
export async function loadVenueCompetitions(
  venueSlug: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ competitions: CompetitionItem[]; errors: string[] }> {
  const paths = getVenueCompetiosPaths(venueSlug);
  if (paths.length === 0) return { competitions: [], errors: [] };

  const settled = await Promise.allSettled(paths.map((path) => fetchPublicEvent(path, fetchImpl)));
  const competitions: CompetitionItem[] = [];
  const errors: string[] = [];
  settled.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      competitions.push(...eventToCompetitionItems(result.value));
    } else {
      errors.push(`${paths[index]}: ${String(result.reason?.message ?? result.reason)}`);
    }
  });
  return { competitions, errors };
}

// --- Rendering the tab synchronously ----------------------------------------

const VENUE_COMPETIOS_CACHE_PREFIX = 'gametable_competios_items_';

/**
 * The last Competios read for this venue.
 *
 * The portal renders from a synchronous template, so something has to be
 * available before the network answers. This cache is a *hint* that keeps a
 * repeat visit from flashing an empty tab — never a source of truth. It is
 * written only from a successful read and is replaced wholesale, so a
 * competition removed in Competios disappears here on the next load rather
 * than lingering.
 */
export function getCachedVenueCompetitions(venueSlug: string): CompetitionItem[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`${VENUE_COMPETIOS_CACHE_PREFIX}${venueSlug}`);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CompetitionItem[]) : [];
  } catch {
    return [];
  }
}

export function cacheVenueCompetitions(venueSlug: string, competitions: CompetitionItem[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`${VENUE_COMPETIOS_CACHE_PREFIX}${venueSlug}`, JSON.stringify(competitions));
  } catch {
    // A full or disabled localStorage costs a flash of empty tab, nothing more.
  }
}

/**
 * What the public venue portal shows before any network read completes.
 *
 * Competios-backed items win: they are the live entity. Operator-entered items
 * still stored locally are shown for a venue whose competitions have not moved
 * to Competios yet. The demo seed in data.ts is deliberately not reachable from
 * here — see getStoredVenueCompetitions.
 */
export function getPublicVenueCompetitions(venueSlug: string, stored: CompetitionItem[] | null): CompetitionItem[] {
  const fromCompetios = getCachedVenueCompetitions(venueSlug);
  if (fromCompetios.length > 0) return fromCompetios;
  return stored ?? [];
}

/**
 * Refreshes a venue's competitions from Competios and hands back what the tab
 * should now show. Returns null when the venue has no linked Competios Events
 * at all, so a caller can leave a locally-stored list untouched instead of
 * blanking it.
 */
export async function hydrateVenueCompetitions(
  venueSlug: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ competitions: CompetitionItem[]; errors: string[] } | null> {
  if (getVenueCompetiosPaths(venueSlug).length === 0) return null;
  const result = await loadVenueCompetitions(venueSlug, fetchImpl);
  // Only a clean read replaces the cache. A partial read still renders, but it
  // must not be able to evict competitions that merely failed to load.
  if (result.errors.length === 0) {
    cacheVenueCompetitions(venueSlug, result.competitions);
  }
  return result;
}
