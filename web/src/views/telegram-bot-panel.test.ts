import { describe, it, expect } from 'vitest';
import {
  botHandle,
  botPanelStateForResolution,
  botPanelStateForStatus,
  botServiceUnavailableState,
  canAskTheBackend,
  connectOutcome,
  renderTelegramBotPanelHtml,
  type BotPanelState,
} from './telegram-bot-panel.ts';
import { UNREGISTERED_VENUE_MESSAGE } from '../venue-space.ts';
import type { TelegramBotStatusResponse } from '../api/sneat-api.ts';

function status(overrides: Partial<TelegramBotStatusResponse> = {}): TelegramBotStatusResponse {
  return {
    connected: true,
    status: 'active',
    botId: 12345,
    username: 'GatheringLimerickBot',
    displayName: 'The Gathering',
    maskedToken: '123:ABC••••xyz',
    webhookActive: true,
    ...overrides,
  };
}

const EVERY_STATE: BotPanelState[] = [
  { kind: 'loading' },
  { kind: 'connected', status: status() },
  { kind: 'disconnected' },
  { kind: 'unresolved', message: UNREGISTERED_VENUE_MESSAGE },
  { kind: 'unavailable', message: 'not reachable (Failed to fetch)' },
];

describe('the fabrications this panel used to render', () => {
  // The regression guard for the whole stream. `getTelegramBotStatusViaApi`
  // ended in a hardcoded object claiming The Gathering's bot was connected —
  // for ANY space id — and the panel defaulted to "connected" whenever this
  // browser held no cached status, which was the usual case.
  it('names no bot, no token and no venue that the backend did not name', () => {
    for (const state of EVERY_STATE) {
      const html = renderTelegramBotPanelHtml('Dice & Meeple', state);
      expect(html).not.toContain('TheGatheringVenueBot');
      expect(html).not.toContain('81••••:AA••••9b');
      expect(html).not.toContain('817294821');
      if (state.kind !== 'connected') {
        expect(html).not.toContain('GatheringLimerickBot');
      }
    }
  });

  it('claims a connection in exactly one state', () => {
    const connected = EVERY_STATE.filter((state) =>
      renderTelegramBotPanelHtml('Dice & Meeple', state).includes('Active · Connected'),
    );
    expect(connected.map((s) => s.kind)).toEqual(['connected']);
  });
});

describe('renderTelegramBotPanelHtml', () => {
  it('says it is still checking rather than guessing, before an answer arrives', () => {
    const html = renderTelegramBotPanelHtml('The Gathering', { kind: 'loading' });
    expect(html).toContain('Checking');
    expect(html).not.toContain('connect-bot-btn');
    expect(html).not.toContain('disconnect-bot-btn');
  });

  it('shows what the backend said about a connected bot, and the way to it', () => {
    const html = renderTelegramBotPanelHtml('The Gathering', { kind: 'connected', status: status() });
    expect(html).toContain('@GatheringLimerickBot');
    expect(html).toContain('123:ABC••••xyz');
    expect(html).toContain('https://t.me/GatheringLimerickBot');
    expect(html).toContain('disconnect-bot-btn');
  });

  it('reports an error the bot service attached to a connected bot', () => {
    const html = renderTelegramBotPanelHtml('x', {
      kind: 'connected',
      status: status({ lastError: 'webhook rejected: 401' }),
    });
    expect(html).toContain('webhook rejected: 401');
  });

  it('offers the token form when the venue has no bot', () => {
    const html = renderTelegramBotPanelHtml('The Gathering', { kind: 'disconnected' });
    expect(html).toContain('No Telegram Bot Currently Connected');
    expect(html).toContain('connect-bot-btn');
    expect(html).toContain('bot-token-input');
  });

  // An unregistered venue has no backend Space id, so there is nothing to
  // connect a bot TO. A Connect button there would promise what it cannot do.
  it('states the resolver’s own message and offers no controls when no Space id resolved', () => {
    const html = renderTelegramBotPanelHtml('The Gathering', {
      kind: 'unresolved',
      message: UNREGISTERED_VENUE_MESSAGE,
    });
    expect(html).toContain(UNREGISTERED_VENUE_MESSAGE);
    expect(html).not.toContain('connect-bot-btn');
    expect(html).not.toContain('bot-token-input');
  });

  it('states the consequence, and offers no controls, when the service is unreachable', () => {
    const state = botServiceUnavailableState(new TypeError('Failed to fetch'));
    const html = renderTelegramBotPanelHtml('The Gathering', state);
    expect(html).toContain('not reachable');
    expect(html).toContain('Failed to fetch');
    expect(html).not.toContain('connect-bot-btn');
  });

  it('escapes everything the backend and the venue name supply', () => {
    const html = renderTelegramBotPanelHtml('<script>alert(1)</script>', {
      kind: 'connected',
      status: status({ maskedToken: '<img onerror=alert(1)>', lastError: '<b>boom</b>' }),
    });
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).not.toContain('<img onerror');
    expect(html).not.toContain('<b>boom</b>');
  });

  it('shows the operator’s last action under the panel, in its own tone', () => {
    const html = renderTelegramBotPanelHtml('x', { kind: 'disconnected' }, { tone: 'error', text: '401 not signed in' });
    expect(html).toContain('data-bot-feedback="error"');
    expect(html).toContain('401 not signed in');
  });
});

describe('botPanelStateForResolution', () => {
  // Two different facts, and neither of them is evidence about a bot.
  it('keeps each failure’s own message', () => {
    expect(botPanelStateForResolution({ kind: 'unregistered', message: UNREGISTERED_VENUE_MESSAGE })).toEqual({
      kind: 'unresolved',
      message: UNREGISTERED_VENUE_MESSAGE,
    });
    expect(botPanelStateForResolution({ kind: 'lookup-failed', message: 'Could not check: 401' })).toEqual({
      kind: 'unresolved',
      message: 'Could not check: 401',
    });
  });

  it('never mints a space id from the slug', () => {
    const state = botPanelStateForResolution({ kind: 'unregistered', message: UNREGISTERED_VENUE_MESSAGE });
    expect(JSON.stringify(state)).not.toContain('space-the-gathering');
  });
});

describe('botPanelStateForStatus', () => {
  it('lets the backend decide whether a bot is connected', () => {
    expect(botPanelStateForStatus(status()).kind).toBe('connected');
    expect(botPanelStateForStatus(status({ connected: false })).kind).toBe('disconnected');
  });
});

describe('canAskTheBackend', () => {
  it('is true only where a request could do what its button says', () => {
    expect(EVERY_STATE.filter(canAskTheBackend).map((s) => s.kind)).toEqual(['connected', 'disconnected']);
  });
});

describe('connectOutcome', () => {
  it('reports the bot the backend actually connected', () => {
    expect(connectOutcome(status())).toEqual({
      tone: 'ok',
      text: 'Connected @GatheringLimerickBot. Webhook and commands are active.',
    });
  });

  // The case the old client could not express: the request was accepted and the
  // bot is still not connected.
  it('reports an accepted request that did not connect as a failure', () => {
    const outcome = connectOutcome(status({ connected: false, status: 'pending_validation', lastError: 'getMe 401' }));
    expect(outcome.tone).toBe('error');
    expect(outcome.text).toContain('pending_validation');
    expect(outcome.text).toContain('getMe 401');
  });
});

describe('botHandle', () => {
  it('prefers the username, falls back to the id, and invents neither', () => {
    expect(botHandle(status())).toBe('@GatheringLimerickBot');
    expect(botHandle(status({ username: undefined }))).toBe('@12345');
    expect(botHandle(status({ username: undefined, botId: undefined }))).toBe('');
  });
});

describe('botServiceUnavailableState', () => {
  // A missing route, a CORS rejection, a 401 and a dead network are the same
  // opaque failure in a browser. The panel states the consequence instead.
  it('says what cannot be done, not what went wrong', () => {
    const state = botServiceUnavailableState(new Error('Failed to read the venue bot status: 404 not found'));
    expect(state.kind).toBe('unavailable');
    expect(state.kind === 'unavailable' && state.message).toContain('cannot be read or changed');
    expect(state.kind === 'unavailable' && state.message).toContain('404 not found');
  });

  it('copes with something thrown that is not an Error', () => {
    const state = botServiceUnavailableState('nope');
    expect(state.kind === 'unavailable' && state.message).toContain('nope');
  });
});
