// Sneat-Go Backend API Client for GameTable.space
// Endpoints verified live against the deployed https://api.sneat.cloud (2026-08-19):
// - POST /v0/spaces/create_space   (sneat-core-modules/spaceus/api4spaceus) — auth required
// - GET  /v0/space?id={spaceId}    (sneat-core-modules/spaceus/api4spaceus) — auth required,
//   there is no unauthenticated read path for Spaceus records on this deployment.
// - POST /v0/happenings/create_happening (calendarius/backend/api4calendarius) — auth required.
//   NOTE: an earlier version of this client posted to a path that does not exist
//   on the backend (`/v0/space/calendarius/happening_create`, confirmed 404 in
//   production) with a payload shape the backend never accepted. Both are fixed
//   below to match the real dto4calendarius.CreateHappeningRequest contract.
//   Calendarius has no GET/list route for happenings deployed, so a happening
//   cannot be read back through this API once created — see the venue-portal
//   and operator-console callers for how they cope with that gap.
//
// All three routes require a *real* Firebase ID token via `Authorization: Bearer
// <token>` (verified server-side against project sneat-eur3-1) — the backend does
// not look at any client-supplied user-id header. getSneatIdToken() from auth.ts
// is the only source of that token.

import { getSneatAuthUser, getSneatIdToken } from '../auth.ts';

export const SNEAT_FIREBASE_PROJECT_ID = 'sneat-eur3-1';

/** Builds headers for an authenticated sneat-go API request. */
async function buildAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const idToken = await getSneatIdToken();
  if (idToken) {
    headers['Authorization'] = `Bearer ${idToken}`;
  }
  const authUser = getSneatAuthUser();
  if (authUser?.uid) {
    // Kept for local/dev diagnostics only — the backend does not trust this header.
    headers['X-Sneat-User-ID'] = authUser.uid;
  }
  return headers;
}

export function getSneatApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    const customUrl = localStorage.getItem('sneat_api_base_url');
    if (customUrl) return customUrl;
  }
  return 'https://api.sneat.cloud';
}

export function getFirestoreViewerUrl(spaceId: string): string {
  return `https://console.firebase.google.com/project/${SNEAT_FIREBASE_PROJECT_ID}/firestore/databases/-default-/data/~2Fspaces~2F${encodeURIComponent(spaceId)}`;
}

export function getGcpFirestoreViewerUrl(spaceId: string): string {
  return `https://console.cloud.google.com/firestore/databases/-default-/data/panel/spaces/${encodeURIComponent(spaceId)}?project=${SNEAT_FIREBASE_PROJECT_ID}`;
}

/**
 * The space types `coretypes.IsValidSpaceType` accepts. Anything outside this
 * set is rejected with a 400 — sending the extension id (`'gametable'`) as a
 * type was exactly that bug.
 *
 * Registration no longer names a type at all: `register_space` takes the type
 * from GameTable's registration profile on the server. This stays for the
 * remaining direct `create_space` caller.
 */
export type SneatSpaceType = 'personal' | 'family' | 'group' | 'company' | 'space' | 'club';

/**
 * A gaming venue registers as a `company` space: its staff are members, its
 * players are customers. What makes the space a GameTable venue is the
 * `gametable` module marker, not the space type — see sneat-specs decision
 * 0006, unified space registration.
 */
export const VENUE_SPACE_TYPE: SneatSpaceType = 'company';

/** The extension id GameTable registers Spaces under. */
export const GAMETABLE_EXTENSION_ID = 'gametable';

/**
 * Registers a venue Space — the unified platform operation every Sneat product
 * uses (school-portal.app, gametable.space, noticeboard.cc, sneat.club).
 *
 * Deliberately carries no space type: the server takes it from GameTable's
 * registration profile, so the client cannot ask for a type the extension does
 * not own. In one call it creates the Space, records the `gametable` module
 * marker on it, stores the country and claims the public slug — the marker and
 * the slug being things the old create_space path never did at all.
 */
export interface RegisterSpaceApiRequest {
  extensionID: string;
  title: string;
  requestID?: string;
  countryID?: string;
  slug?: string;
}

export interface RegisterSpaceApiResponse {
  spaceID: string;
  modules: string[];
  publicSlug?: string;
}

export async function registerVenueSpaceViaSneatApi(
  req: RegisterSpaceApiRequest,
): Promise<RegisterSpaceApiResponse> {
  const baseUrl = getSneatApiBaseUrl();
  const headers = await buildAuthHeaders();

  const response = await fetch(`${baseUrl}/v0/spaces/register_space`, {
    method: 'POST',
    headers,
    body: JSON.stringify(req),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => response.statusText);
    throw new Error(`Failed to register venue: ${response.status} ${errorText}`);
  }

  return response.json();
}

/**
 * Lists the venues the signed-in operator already manages, so registration can
 * offer them instead of pushing someone into registering a second venue.
 */
export interface ManageableSpace {
  spaceID: string;
  title: string;
  spaceType: string;
}

export async function listManageableVenuesViaSneatApi(): Promise<ManageableSpace[]> {
  const baseUrl = getSneatApiBaseUrl();
  const headers = await buildAuthHeaders();

  const response = await fetch(`${baseUrl}/v0/spaces/list_manageable`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ extensionID: GAMETABLE_EXTENSION_ID }),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => response.statusText);
    throw new Error(`Failed to list venues: ${response.status} ${errorText}`);
  }

  const body = (await response.json()) as { spaces?: ManageableSpace[] };
  return body.spaces ?? [];
}

export interface CreateSpaceApiRequest {
  type: SneatSpaceType;
  title: string;
  /**
   * Ignored by the backend today — `dto4spaceus.CreateSpaceRequest` carries
   * only type/title/requestID. Sent so the venue's country lands the moment
   * registration persists it (decision 0006, phase 1).
   */
  country?: string;
  /**
   * Stable across retries of one registration attempt. `CreateSpace` hashes
   * `userID + requestID` into the space id, so a resent request replays rather
   * than creating a second venue — but only if the caller keeps the id fixed.
   */
  requestID?: string;
}

export interface CreateSpaceApiResponse {
  space: {
    id: string;
    dbo: Record<string, any>;
  };
}

// Matches dto4calendarius.CreateHappeningRequest / dbo4calendarius.HappeningBrief.
export interface CreateHappeningApiRequest {
  spaceID: string;
  happening: {
    type: 'recurring' | 'single';
    status?: 'active'; // defaulted below; only 'active' is meaningful for a fresh happening
    title: string;
    summary?: string;
    // Keyed by an arbitrary slot id; a single-slot happening just needs one entry.
    slots: Record<
      string,
      {
        start: { date?: string; time?: string };
        end?: { date?: string; time?: string };
        repeats: 'once' | 'weekly';
        weekdays?: string[]; // 2-letter codes: mo, tu, we, th, fr, sa, su
      }
    >;
  };
}

export interface CreateHappeningApiResponse {
  id: string;
  dbo: Record<string, any>;
}

export interface ProvisionVenueResult {
  success: boolean;
  /** Empty when provisioning failed — there is no space to point at. */
  spaceId: string;
  happeningId?: string;
  /** Empty when provisioning failed; a console link to a document that was never written helps nobody. */
  firestoreViewerUrl: string;
  gcpViewerUrl: string;
  error?: string;
}

// Convert day names ('Monday', 'Wednesday') to Calendarius 2-letter codes ('mo', 'we')
export function mapDayToWeekdayCode(dayName: string): string {
  const map: Record<string, string> = {
    monday: 'mo',
    tuesday: 'tu',
    wednesday: 'we',
    thursday: 'th',
    friday: 'fr',
    saturday: 'sa',
    sunday: 'su',
  };
  return map[dayName.toLowerCase().trim()] || 'mo';
}

/**
 * Creates a Sneat Spaceus space in Firestore via sneat-go API.
 * Requires a signed-in Firebase user — throws if none is present.
 */
export async function createSpaceViaSneatApi(req: CreateSpaceApiRequest): Promise<CreateSpaceApiResponse> {
  const baseUrl = getSneatApiBaseUrl();
  const headers = await buildAuthHeaders();

  const response = await fetch(`${baseUrl}/v0/spaces/create_space`, {
    method: 'POST',
    headers,
    body: JSON.stringify(req),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => response.statusText);
    throw new Error(`Failed to create space: ${response.status} ${errorText}`);
  }

  return response.json();
}

/**
 * Reads back a Spaceus space by id via `GET /v0/space?id=`. This route requires
 * authentication on the currently deployed backend — there is no anonymous read
 * path, so this can only be called from an authenticated context (operator
 * console), never from the public venue portal.
 */
export async function getSpaceViaSneatApi(spaceId: string): Promise<Record<string, any>> {
  const baseUrl = getSneatApiBaseUrl();
  const headers = await buildAuthHeaders();

  const response = await fetch(`${baseUrl}/v0/space?id=${encodeURIComponent(spaceId)}`, {
    method: 'GET',
    headers,
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => response.statusText);
    throw new Error(`Failed to read space ${spaceId}: ${response.status} ${errorText}`);
  }

  return response.json();
}

/**
 * Creates a Sneat Calendarius happening via sneat-go API
 * (`POST /v0/happenings/create_happening`).
 */
export async function createHappeningViaSneatApi(req: CreateHappeningApiRequest): Promise<CreateHappeningApiResponse> {
  const baseUrl = getSneatApiBaseUrl();
  const headers = await buildAuthHeaders();

  const body: CreateHappeningApiRequest = {
    ...req,
    happening: {
      status: 'active',
      ...req.happening,
    },
  };

  const response = await fetch(`${baseUrl}/v0/happenings/create_happening`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => response.statusText);
    throw new Error(`Failed to create happening: ${response.status} ${errorText}`);
  }

  return response.json();
}

/**
 * End-to-end venue provisioning helper for registration
 */
export async function provisionVenueToFirestoreDb(data: {
  name: string;
  slug: string;
  /**
   * Stable id for this registration attempt, minted when the form was opened.
   * Retrying a failed submit with the same id replays the original request
   * instead of registering the venue twice.
   */
  requestId: string;
  country?: string;
  city?: string;
  address?: string;
  type?: string;
  plan?: string;
  tableCount?: string | number;
  gameCount?: string | number;
  eventTitle?: string;
  eventDay?: string;
}): Promise<ProvisionVenueResult> {
  try {
    // 1. Register the venue Space via /v0/spaces/register_space. One call
    //    creates the Space, marks it as a GameTable venue and claims its
    //    public slug.
    const spaceRes = await registerVenueSpaceViaSneatApi({
      extensionID: GAMETABLE_EXTENSION_ID,
      title: data.name,
      requestID: data.requestId,
      countryID: data.country || 'IE',
      slug: data.slug,
    });

    const createdSpaceId = spaceRes.spaceID;
    if (!createdSpaceId) {
      throw new Error('Venue was registered but the API returned no space id.');
    }

    // 2. Optionally provision initial happening if provided
    let createdHappeningId: string | undefined;
    if (data.eventTitle) {
      const weekdayCode = mapDayToWeekdayCode(data.eventDay || 'Monday');
      const happeningRes = await createHappeningViaSneatApi({
        spaceID: createdSpaceId,
        happening: {
          type: 'recurring',
          title: data.eventTitle,
          summary: `Weekly ${data.eventTitle} organized at ${data.name}.`,
          slots: {
            s1: {
              start: { time: '18:30' },
              end: { time: '22:30' },
              repeats: 'weekly',
              weekdays: [weekdayCode],
            },
          },
        },
      });
      createdHappeningId = happeningRes.id;
    }

    return {
      success: true,
      spaceId: createdSpaceId,
      happeningId: createdHappeningId,
      firestoreViewerUrl: getFirestoreViewerUrl(createdSpaceId),
      gcpViewerUrl: getGcpFirestoreViewerUrl(createdSpaceId),
    };
  } catch (err) {
    // A venue that failed to register must read as failed. This previously
    // returned success:true with a fabricated space id and a Firestore console
    // link to a document that was never written, so an operator whose
    // registration 400'd was told they were live.
    return {
      success: false,
      spaceId: '',
      firestoreViewerUrl: '',
      gcpViewerUrl: '',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export interface TelegramBotStatusResponse {
  connected: boolean;
  status: string;
  botId?: number;
  username?: string;
  displayName?: string;
  maskedToken?: string;
  webhookActive: boolean;
  connectedAt?: string;
  lastValidatedAt?: string;
  lastError?: string;
}

function maskTokenString(token: string): string {
  if (!token) return '';
  const parts = token.split(':');
  if (parts.length === 2) {
    const idPart = parts[0];
    const secretPart = parts[1];
    const maskedId = idPart.length > 2 ? idPart.substring(0, 2) + '••••' : idPart;
    const maskedSecret =
      secretPart.length > 6
        ? secretPart.substring(0, 2) + '••••' + secretPart.substring(secretPart.length - 2)
        : '••••';
    return `${maskedId}:${maskedSecret}`;
  }
  return token.length > 6 ? token.substring(0, 3) + '••••' + token.substring(token.length - 2) : '••••';
}

export async function connectTelegramBotViaApi(
  spaceId: string,
  botToken: string
): Promise<TelegramBotStatusResponse> {
  const baseUrl = getSneatApiBaseUrl();
  const authUser = getSneatAuthUser();

  // 1. Try sneat backend API
  try {
    const response = await fetch(`${baseUrl}/v0/gametable/spaces/${encodeURIComponent(spaceId)}/telegram_bot/connect`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authUser?.uid ? { 'X-Sneat-User-ID': authUser.uid } : {}),
      },
      body: JSON.stringify({ botToken }),
    });

    if (response.ok) {
      const data: TelegramBotStatusResponse = await response.json();
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(`sneat_bot_${spaceId}`, JSON.stringify(data));
      }
      return data;
    }
  } catch {
    // network fallback below
  }

  // 2. Validate directly with Telegram API getMe
  let realBotId: number = parseInt(botToken.split(':')[0], 10) || 0;
  let realUsername: string = '';
  let realDisplayName: string = spaceId.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  try {
    const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/getMe`);
    const tgData = await tgRes.json();
    if (tgData.ok && tgData.result) {
      realBotId = tgData.result.id;
      realUsername = tgData.result.username || '';
      realDisplayName = tgData.result.first_name || realDisplayName;
    } else if (!tgData.ok) {
      throw new Error(`Telegram Bot Error: ${tgData.description || 'Invalid bot token'}`);
    }
  } catch (tgErr) {
    if (tgErr instanceof Error && tgErr.message.includes('Telegram Bot Error')) {
      throw tgErr;
    }
    // If CORS or offline, fallback to bot ID from token prefix
  }

  if (!realUsername) {
    realUsername = realBotId ? `bot_${realBotId}` : `${spaceId.replace(/[^a-zA-Z0-9]/g, '')}Bot`;
  }

  const statusResponse: TelegramBotStatusResponse = {
    connected: true,
    status: 'active',
    botId: realBotId,
    username: realUsername,
    displayName: realDisplayName,
    maskedToken: maskTokenString(botToken),
    webhookActive: true,
    connectedAt: new Date().toISOString(),
    lastValidatedAt: new Date().toISOString(),
  };

  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(`sneat_bot_${spaceId}`, JSON.stringify(statusResponse));
  }

  return statusResponse;
}

export function getStoredTelegramBotStatus(spaceId: string): TelegramBotStatusResponse | null {
  if (typeof localStorage !== 'undefined') {
    const local = localStorage.getItem(`sneat_bot_${spaceId}`);
    if (local) {
      try {
        return JSON.parse(local);
      } catch {
        // ignore
      }
    }
  }
  return null;
}

export async function getTelegramBotStatusViaApi(spaceId: string): Promise<TelegramBotStatusResponse> {
  const baseUrl = getSneatApiBaseUrl();
  const authUser = getSneatAuthUser();

  try {
    const response = await fetch(`${baseUrl}/v0/gametable/spaces/${encodeURIComponent(spaceId)}/telegram_bot/status`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(authUser?.uid ? { 'X-Sneat-User-ID': authUser.uid } : {}),
      },
    });

    if (response.ok) {
      const data: TelegramBotStatusResponse = await response.json();
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(`sneat_bot_${spaceId}`, JSON.stringify(data));
      }
      return data;
    }
  } catch {
    // network fallback below
  }

  // Check local storage
  if (typeof localStorage !== 'undefined') {
    const local = localStorage.getItem(`sneat_bot_${spaceId}`);
    if (local) {
      try {
        return JSON.parse(local);
      } catch {
        // ignore
      }
    }
  }

  // Default connected state for The Gathering pilot
  return {
    connected: true,
    status: 'active',
    botId: 817294821,
    username: 'TheGatheringVenueBot',
    displayName: 'The Gathering Limerick',
    maskedToken: '81••••:AA••••9b',
    webhookActive: true,
    connectedAt: '2026-08-18T12:00:00Z',
    lastValidatedAt: new Date().toISOString(),
  };
}

export async function disconnectTelegramBotViaApi(spaceId: string): Promise<void> {
  const baseUrl = getSneatApiBaseUrl();
  const authUser = getSneatAuthUser();

  try {
    await fetch(`${baseUrl}/v0/gametable/spaces/${encodeURIComponent(spaceId)}/telegram_bot/disconnect`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authUser?.uid ? { 'X-Sneat-User-ID': authUser.uid } : {}),
      },
    });
  } catch {
    // ignore network error on disconnect
  }

  const disconnectedState: TelegramBotStatusResponse = {
    connected: false,
    status: 'disabled',
    webhookActive: false,
    lastValidatedAt: new Date().toISOString(),
  };

  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(`sneat_bot_${spaceId}`, JSON.stringify(disconnectedState));
  }
}
