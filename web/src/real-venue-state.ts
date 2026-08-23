// Real-backend state for The Gathering pilot (task-4/5/6 of
// spec/plans/the-gathering-pilot.md). This module is the seam between the
// UI (operator console, public portal) and the actually-deployed Sneat APIs:
// it provisions the venue as a real Spaceus Space and publishes its real
// recurring schedule as real Calendarius happenings — replacing the
// `localStorage`-backed fabrication in venue-registry.ts / data.ts.
//
// A browser-local cache is still used here, but only as a *hint* to avoid
// re-submitting create requests on every page view — never as the source of
// truth. The source of truth is whatever `create_space` /
// `create_happening` returned from the live backend.

import {
  createSpaceViaSneatApi,
  createHappeningViaSneatApi,
  getSpaceViaSneatApi,
  mapDayToWeekdayCode,
  VENUE_SPACE_TYPE,
} from './api/sneat-api.ts';

const REAL_SPACE_CACHE_PREFIX = 'gametable_real_space_';
const REAL_HAPPENINGS_CACHE_PREFIX = 'gametable_real_happenings_';
const TOGETHERED_SPOT_CACHE_PREFIX = 'gametable_togd_spot_';

export interface RealHappeningSourceEntry {
  /** Stable local key — not a backend id, just how this module tracks "already published". */
  key: string;
  title: string;
  summary: string;
  genre: 'Board Games' | 'Wargaming' | 'TCG';
  dayLabel: string; // e.g. "Every Monday" — for display only
  weekday: string; // 2-letter Calendarius code, or day name accepted by mapDayToWeekdayCode
  /** 24h "HH:MM" start time. Sourced from the venue's own published schedule. */
  startTime: string;
  /** Where the start time was verified. No end time is published there, so none is fabricated here. */
  sourceUrl: string;
}

// Sourced 2026-08-19 from https://www.gathering.ie/the-club — the venue's own
// published weekly club-night schedule. Only start times are published on that
// page; end times are not stated anywhere on the venue's site, so they are
// deliberately omitted here rather than invented (per task-5 constraint).
export const THE_GATHERING_REAL_SCHEDULE: RealHappeningSourceEntry[] = [
  {
    key: 'board-games-monday',
    title: 'Board Games Monday',
    summary: 'Weekly open board gaming night at The Gathering, Limerick.',
    genre: 'Board Games',
    dayLabel: 'Every Monday',
    weekday: 'monday',
    startTime: '18:00',
    sourceUrl: 'https://www.gathering.ie/the-club',
  },
  {
    key: 'killteam-wednesday',
    title: 'Warhammer 40K Killteam Campaign',
    summary: 'Weekly Kill Team campaign night at The Gathering, Limerick.',
    genre: 'Wargaming',
    dayLabel: 'Every Wednesday',
    weekday: 'wednesday',
    startTime: '18:00',
    sourceUrl: 'https://www.gathering.ie/the-club',
  },
  {
    key: 'yugioh-thursday',
    title: 'Yu-Gi-Oh Thursday Locals',
    summary: 'Weekly Yu-Gi-Oh locals night at The Gathering, Limerick.',
    genre: 'TCG',
    dayLabel: 'Every Thursday',
    weekday: 'thursday',
    startTime: '18:30',
    sourceUrl: 'https://www.gathering.ie/the-club',
  },
  {
    key: 'mtg-thursday',
    title: 'Magic at The Gathering - Thursday Evenings',
    summary: 'Weekly Magic: The Gathering evening at The Gathering, Limerick.',
    genre: 'TCG',
    dayLabel: 'Every Thursday',
    weekday: 'thursday',
    startTime: '18:30',
    sourceUrl: 'https://www.gathering.ie/the-club',
  },
  {
    key: 'mtg-sunday',
    title: 'Magic at The Gathering - Sunday',
    summary: 'Weekly Sunday Magic: The Gathering session at The Gathering, Limerick.',
    genre: 'TCG',
    dayLabel: 'Every Sunday',
    weekday: 'sunday',
    startTime: '14:00',
    sourceUrl: 'https://www.gathering.ie/the-club',
  },
  {
    key: '40k-aos-saturday',
    title: 'Warhammer 40,000 & Age of Sigmar - Saturday',
    summary: 'Weekly Saturday Warhammer 40,000 and Age of Sigmar tables at The Gathering, Limerick.',
    genre: 'Wargaming',
    dayLabel: 'Every Saturday',
    weekday: 'saturday',
    startTime: '14:30',
    sourceUrl: 'https://www.gathering.ie/the-club',
  },
  {
    key: 'pokemon-saturday',
    title: 'Pokemon League & Official Play',
    summary: 'Weekly Pokemon League (Juniors/Seniors) and Official Play at The Gathering, Limerick.',
    genre: 'TCG',
    dayLabel: 'Every Saturday',
    weekday: 'saturday',
    startTime: '12:00',
    sourceUrl: 'https://www.gathering.ie/the-club',
  },
];

export interface RealSpaceRecord {
  spaceId: string;
  provisionedAt: string;
}

function safeLocalStorage(): Storage | null {
  return typeof localStorage !== 'undefined' ? localStorage : null;
}

export function getCachedRealSpace(slug: string): RealSpaceRecord | null {
  const ls = safeLocalStorage();
  if (!ls) return null;
  const raw = ls.getItem(REAL_SPACE_CACHE_PREFIX + slug);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as RealSpaceRecord;
  } catch {
    return null;
  }
}

function setCachedRealSpace(slug: string, record: RealSpaceRecord): void {
  const ls = safeLocalStorage();
  if (!ls) return;
  ls.setItem(REAL_SPACE_CACHE_PREFIX + slug, JSON.stringify(record));
}

export interface RealHappeningRecord {
  key: string;
  happeningId: string;
  publishedAt: string;
}

export function getCachedRealHappenings(slug: string): RealHappeningRecord[] {
  const ls = safeLocalStorage();
  if (!ls) return [];
  const raw = ls.getItem(REAL_HAPPENINGS_CACHE_PREFIX + slug);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as RealHappeningRecord[];
  } catch {
    return [];
  }
}

function addCachedRealHappening(slug: string, record: RealHappeningRecord): void {
  const ls = safeLocalStorage();
  if (!ls) return;
  const existing = getCachedRealHappenings(slug).filter((r) => r.key !== record.key);
  existing.push(record);
  ls.setItem(REAL_HAPPENINGS_CACHE_PREFIX + slug, JSON.stringify(existing));
}

/**
 * Provisions (idempotently, per signed-in user) a real Spaceus Space for the
 * venue via `create_space`, or returns the previously-provisioned spaceId
 * from cache without a second network call.
 *
 * Idempotency here relies on the backend's own `requestID` replay handling
 * (facade4spaceus.CreateSpace hashes `userID + requestID`) — a stable
 * requestID means calling this twice for the same signed-in user resolves to
 * the same Space rather than creating a duplicate.
 */
export async function provisionRealVenueSpace(slug: string, title: string): Promise<RealSpaceRecord> {
  const cached = getCachedRealSpace(slug);
  if (cached) return cached;

  const res = await createSpaceViaSneatApi({
    type: VENUE_SPACE_TYPE,
    title,
    country: 'IE',
    requestID: `gametable-venue-${slug}-v1`,
  });

  const record: RealSpaceRecord = {
    spaceId: res.space.id,
    provisionedAt: new Date().toISOString(),
  };
  setCachedRealSpace(slug, record);
  return record;
}

/**
 * Re-reads the Space back from Spaceus by id, proving it actually exists in
 * Firestore rather than trusting the local cache. Requires an authenticated
 * caller — see getSpaceViaSneatApi's doc comment for why this cannot be
 * called from the public portal.
 */
export async function readBackRealVenueSpace(spaceId: string): Promise<Record<string, any>> {
  return getSpaceViaSneatApi(spaceId);
}

export interface PublishScheduleResult {
  key: string;
  title: string;
  status: 'published' | 'already-published' | 'failed';
  happeningId?: string;
  error?: string;
}

/**
 * Publishes every not-yet-published entry of THE_GATHERING_REAL_SCHEDULE as a
 * real recurring Calendarius happening via `create_happening`. Each call is
 * a genuine network write — this only skips entries this browser has already
 * confirmed a backend id for (Calendarius has no idempotency key and no read
 * endpoint, so cross-device de-duplication is not possible from web/ alone;
 * see the code comment on createHappeningViaSneatApi).
 */
export async function publishGatheringSchedule(slug: string, spaceId: string): Promise<PublishScheduleResult[]> {
  const already = getCachedRealHappenings(slug);
  const results: PublishScheduleResult[] = [];

  for (const entry of THE_GATHERING_REAL_SCHEDULE) {
    const existing = already.find((r) => r.key === entry.key);
    if (existing) {
      results.push({ key: entry.key, title: entry.title, status: 'already-published', happeningId: existing.happeningId });
      continue;
    }

    try {
      const res = await createHappeningViaSneatApi({
        spaceID: spaceId,
        happening: {
          type: 'recurring',
          title: entry.title,
          summary: entry.summary,
          slots: {
            s1: {
              start: { time: entry.startTime },
              repeats: 'weekly',
              weekdays: [mapDayToWeekdayCode(entry.weekday)],
            },
          },
        },
      });
      addCachedRealHappening(slug, { key: entry.key, happeningId: res.id, publishedAt: new Date().toISOString() });
      results.push({ key: entry.key, title: entry.title, status: 'published', happeningId: res.id });
    } catch (err) {
      results.push({
        key: entry.key,
        title: entry.title,
        status: 'failed',
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return results;
}

// ---------------------------------------------------------------------------
// ToGethered spot — task-6.
//
// There is currently NO HTTP API to create a ToGethered "spot"; the only code
// path that calls facade4togd.CreateSpot lives in the Telegram bot layer
// (sneat-co/togethered backend/bot4togd/service.go). GameTable's web app
// cannot mint a real spotID on its own. The operator console therefore asks
// the operator to paste in the real spotID once the venue's ToGethered spot
// has been created via the bot, rather than fabricating one.
// ---------------------------------------------------------------------------

export function getCachedTogetheredSpotId(slug: string): string | null {
  const ls = safeLocalStorage();
  return ls ? ls.getItem(TOGETHERED_SPOT_CACHE_PREFIX + slug) : null;
}

export function setCachedTogetheredSpotId(slug: string, spotId: string): void {
  const ls = safeLocalStorage();
  if (!ls) return;
  const trimmed = spotId.trim();
  if (trimmed) {
    ls.setItem(TOGETHERED_SPOT_CACHE_PREFIX + slug, trimmed);
  } else {
    ls.removeItem(TOGETHERED_SPOT_CACHE_PREFIX + slug);
  }
}
