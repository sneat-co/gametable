// The venue bot transport, which used to answer without the backend.
//
// Every test here exists because the helper it covers once had a fallback that
// invented a result: a hardcoded connected bot for any space, an unconditional
// disconnect success, and a browser-side Telegram `getMe` standing in for a
// connection nothing had stored.

import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import {
  connectTelegramBotViaApi,
  disconnectTelegramBotViaApi,
  getTelegramBotStatusViaApi,
} from './sneat-api.ts';

// vitest's default 'node' environment has no localStorage, and buildAuthHeaders
// reads the signed-in user through it. Same minimal stand-in the other suites
// in this repo use — no jsdom, no new devDependency, no lockfile churn.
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

const originalFetch = globalThis.fetch;

interface SeenRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: string;
}

let seen: SeenRequest[] = [];

function stubFetch(respond: () => Response | never): void {
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries((init?.headers ?? {}) as Record<string, string>)) headers[k] = v;
    seen.push({ url: String(input), method: init?.method ?? 'GET', headers, body: init?.body as string | undefined });
    return respond();
  }) as typeof fetch;
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

beforeEach(() => {
  seen = [];
  localStorage.clear();
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  localStorage.clear();
});

/** Makes getSneatAuthUser() answer, which only buildAuthHeaders consults. */
function signIn(uid: string): void {
  localStorage.setItem(
    'sneat_gametable_auth_user',
    JSON.stringify({ uid, email: 'op@example.com', displayName: 'Op', role: 'operator', spaceIds: [] }),
  );
}

describe('the three venue bot helpers share the platform auth headers', () => {
  // They used to hand-roll headers carrying only X-Sneat-User-ID, which the
  // backend does not trust. Once the routes require authentication, a client
  // that keeps doing that can only be refused — so they go through
  // buildAuthHeaders() like every other call in this module.
  it('sends JSON headers and the signed-in user through buildAuthHeaders', async () => {
    signIn('user-operator-1');
    stubFetch(() => jsonResponse(200, { connected: false, status: 'disabled', webhookActive: false }));

    await getTelegramBotStatusViaApi('real_space_1');
    await connectTelegramBotViaApi('real_space_1', '123:ABC');
    await disconnectTelegramBotViaApi('real_space_1');

    expect(seen).toHaveLength(3);
    for (const request of seen) {
      expect(request.headers['Content-Type']).toBe('application/json');
      expect(request.headers['X-Sneat-User-ID']).toBe('user-operator-1');
    }
  });

  it('addresses each route under the space id it was given', async () => {
    stubFetch(() => jsonResponse(200, { connected: false, status: 'disabled', webhookActive: false }));

    await getTelegramBotStatusViaApi('real_space_1');
    await connectTelegramBotViaApi('real_space_1', '123:ABC');
    await disconnectTelegramBotViaApi('real_space_1');

    expect(seen.map((r) => `${r.method} ${new URL(r.url).pathname}`)).toEqual([
      'GET /v0/gametable/spaces/real_space_1/telegram_bot/status',
      'POST /v0/gametable/spaces/real_space_1/telegram_bot/connect',
      'POST /v0/gametable/spaces/real_space_1/telegram_bot/disconnect',
    ]);
  });
});

describe('getTelegramBotStatusViaApi', () => {
  it('returns exactly what the backend said', async () => {
    stubFetch(() => jsonResponse(200, { connected: true, status: 'active', username: 'DiceMeepleBot', webhookActive: true }));
    await expect(getTelegramBotStatusViaApi('real_space_1')).resolves.toMatchObject({
      connected: true,
      username: 'DiceMeepleBot',
    });
  });

  // The primary lie: this used to end in a hardcoded connected bot named
  // @TheGatheringVenueBot, returned for ANY space id and after ANY failure.
  it('throws rather than inventing a connected bot when the route refuses', async () => {
    stubFetch(() => jsonResponse(403, { error: 'not a member' }));
    await expect(getTelegramBotStatusViaApi('someone_elses_space')).rejects.toThrow(/403/);
  });

  it('throws rather than inventing a connected bot when the network fails', async () => {
    stubFetch(() => {
      throw new TypeError('Failed to fetch');
    });
    await expect(getTelegramBotStatusViaApi('real_space_1')).rejects.toThrow(/Failed to fetch/);
  });
});

describe('connectTelegramBotViaApi', () => {
  it('posts the token and returns the backend’s answer', async () => {
    stubFetch(() => jsonResponse(200, { connected: true, status: 'active', username: 'DiceMeepleBot', webhookActive: true }));
    await expect(connectTelegramBotViaApi('real_space_1', '123:ABC')).resolves.toMatchObject({ connected: true });
    expect(seen[0].body).toBe(JSON.stringify({ botToken: '123:ABC' }));
  });

  // It used to fall back to calling Telegram's own getMe from the browser and
  // returning connected:true on the strength of a token nothing had stored.
  it('never reports a connection the backend did not make', async () => {
    stubFetch(() => jsonResponse(401, { error: 'unauthenticated' }));
    await expect(connectTelegramBotViaApi('real_space_1', '123:ABC')).rejects.toThrow(/401/);
    expect(seen).toHaveLength(1);
    expect(seen[0].url).not.toContain('api.telegram.org');
  });
});

describe('disconnectTelegramBotViaApi', () => {
  it('resolves when the backend accepted the disconnect', async () => {
    stubFetch(() => new Response('', { status: 200 }));
    await expect(disconnectTelegramBotViaApi('real_space_1')).resolves.toBeUndefined();
  });

  // It used to swallow every failure and report success unconditionally.
  it('reports a refused disconnect as a failure', async () => {
    stubFetch(() => jsonResponse(403, { error: 'not a member' }));
    await expect(disconnectTelegramBotViaApi('real_space_1')).rejects.toThrow(/403/);
  });

  it('reports a dead network as a failure too', async () => {
    stubFetch(() => {
      throw new TypeError('Failed to fetch');
    });
    await expect(disconnectTelegramBotViaApi('real_space_1')).rejects.toThrow(/Failed to fetch/);
  });
});
