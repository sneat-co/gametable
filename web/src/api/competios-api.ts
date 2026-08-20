// Competios public read client for GameTable.space.
//
// Competios owns competition state — Entries, fixtures, progression, standings
// and audit (spec/plans/the-gathering-pilot.md, founder decision 2). GameTable
// never mirrors or re-derives any of it: it stores an opaque canonical path per
// venue and reads the projection back through the routes below.
//
// Verified against LIVE production on 2026-08-20:
//
//   GET https://api.sneat.cloud/v0/api4competios/v1/public/events
//     -> 200 []
//   GET .../v1/public/events/sport-descriptors
//     -> 200 [{"key":"chess",...}, ...]
//   GET .../v1/public/events/activity-descriptors
//     -> 200 [{"key":"organiser-scored",...}]
//   GET .../v1/public/catalogue
//     -> 200 {"revision":"v0","series":[],"competitions":[]}
//
// The host mounts Competios at /v0/api4competios and STRIPS that prefix;
// Competios then requires the remainder to begin /v1/public for an
// unauthenticated read. Two gotchas are load-bearing here and are enforced by
// this module rather than left to callers:
//
//  1. A non-empty query string 404s every public route — servePublic rejects a
//     request whose RawQuery is not empty. So no cache-busting parameter, ever.
//  2. OPTIONS is answered 405 by Competios itself. The GameTable origin is on
//     the host mount's allowlist (sneat-go pkg/modules/competios/environment.go),
//     and these are simple GETs with no custom headers, so no preflight is
//     issued — but adding a custom request header here would provoke one and
//     break every read.
//
// Distinguishing a wrong path from an unmounted module: Competios answers
// {"error":{"code":"not_found"}}, while the Go host answers a plain
// "404 page not found".

import { getSneatApiBaseUrl } from './sneat-api.ts';

/** Mount point of the Competios module inside the Sneat Go host. */
export const COMPETIOS_API_PREFIX = '/v0/api4competios';

/** Every route below is unauthenticated and shared-cacheable. */
export const COMPETIOS_PUBLIC_PREFIX = `${COMPETIOS_API_PREFIX}/v1/public`;

// --- Wire types. These mirror competios/backend/api4competios DTOs exactly. ---

export interface CompetiosParticipationPrice {
  offerID: string;
  offerVersion: number;
  amountMinor: number;
  currency: string;
  chargeBasis: string;
  offerChecksum: string;
  fulfilmentMode: string;
}

export interface CompetiosTournament {
  slug: string;
  canonicalPath: string;
  name: string;
  description?: string;
  activityKey: string;
  entryKind: string;
  format: string;
  capacity: number;
  admission: string;
  lifecycle: string;
  status: string;
  version: number;
  competitionVersion: number;
  enrolledCount: number;
  waitlistedCount: number;
  price: CompetiosParticipationPrice;
}

export interface CompetiosEvent {
  slug: string;
  canonicalPath: string;
  name: string;
  description?: string;
  kind: string;
  sport?: string;
  otherSport?: string;
  tags?: string[];
  status: string;
  version: number;
  tournaments: CompetiosTournament[];
}

export interface CompetiosMatchParticipant {
  displayName: string;
  rank?: number;
  result?: string;
  advanced?: boolean;
}

export interface CompetiosMatch {
  round: number;
  roundName: string;
  position: number;
  status: string;
  schedulingStatus: string;
  scheduledAt?: string;
  participants: CompetiosMatchParticipant[];
}

export interface CompetiosStanding {
  rank: number;
  displayName: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  points: number;
}

export interface CompetiosTournamentDetail {
  eventCanonicalPath: string;
  tournament: CompetiosTournament;
  matches: CompetiosMatch[];
  standings?: CompetiosStanding[];
  champion?: string;
}

/** Raised for any non-2xx or unreadable Competios response. */
export class CompetiosReadError extends Error {
  constructor(
    readonly url: string,
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'CompetiosReadError';
  }
}

/**
 * A canonical path is Competios' own public address for an Event or Tournament
 * — `/events/{eventSlug}` for a one-off, `/events/{seriesSlug}/{...}` once the
 * Event is attached to a series, and `{eventPath}/tournaments/{slug}` for a
 * Tournament beneath it. It carries no Space, Competition or receipt identity,
 * which is exactly why GameTable is allowed to store it verbatim.
 *
 * It is validated rather than constructed here: GameTable must never derive a
 * Competios address from a venue slug or a competition name, only replay the
 * one Competios handed back.
 */
export function isCompetiosCanonicalPath(value: string): boolean {
  if (!value.startsWith('/events/')) return false;
  const segments = value.slice(1).split('/');
  if (segments.length < 2 || segments.length > 7) return false;
  return segments.every((segment) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(segment));
}

function competiosUrl(path: string): string {
  return `${getSneatApiBaseUrl()}${COMPETIOS_PUBLIC_PREFIX}${path}`;
}

async function readJson<T>(path: string, fetchImpl: typeof fetch): Promise<T> {
  const url = competiosUrl(path);
  let response: Response;
  try {
    response = await fetchImpl(url, { method: 'GET', headers: { Accept: 'application/json' } });
  } catch (cause) {
    throw new CompetiosReadError(url, 0, `Competios is unreachable: ${String(cause)}`);
  }
  if (!response.ok) {
    throw new CompetiosReadError(url, response.status, `Competios answered ${response.status} for ${path}`);
  }
  return (await response.json()) as T;
}

/** Every published Event across Competios. Carries no Space identity, so it
 *  cannot be filtered to one venue — see venue-competitions.ts for how a venue's
 *  own competitions are addressed. */
export function fetchPublicEvents(fetchImpl: typeof fetch = fetch): Promise<CompetiosEvent[]> {
  return readJson<CompetiosEvent[]>('/events', fetchImpl);
}

/** One Event at the exact canonical path Competios issued for it. */
export function fetchPublicEvent(canonicalPath: string, fetchImpl: typeof fetch = fetch): Promise<CompetiosEvent> {
  if (!isCompetiosCanonicalPath(canonicalPath)) {
    return Promise.reject(new CompetiosReadError(canonicalPath, 0, `not a Competios canonical path: ${canonicalPath}`));
  }
  return readJson<CompetiosEvent>(canonicalPath, fetchImpl);
}

/** One Tournament with its fixtures, standings and champion. */
export function fetchPublicTournament(
  canonicalPath: string,
  fetchImpl: typeof fetch = fetch,
): Promise<CompetiosTournamentDetail> {
  if (!isCompetiosCanonicalPath(canonicalPath)) {
    return Promise.reject(new CompetiosReadError(canonicalPath, 0, `not a Competios canonical path: ${canonicalPath}`));
  }
  return readJson<CompetiosTournamentDetail>(canonicalPath, fetchImpl);
}
