// The operator console's Telegram venue bot panel.
//
// WHAT THIS PANEL USED TO SAY, AND WHY IT IS GONE
// -----------------------------------------------
// Until now this panel could not report a failure at all. It rendered from
// three separate fabrications:
//
//   * `getTelegramBotStatusViaApi` ended in a hardcoded object that claimed
//     `connected: true` and `@TheGatheringVenueBot` for ANY space id, so every
//     venue on the site was told it had The Gathering's bot attached;
//   * `disconnectTelegramBotViaApi` reported success unconditionally, whatever
//     the backend did or did not do with the request;
//   * the panel itself defaulted to "connected" when this browser held no
//     cached status, which was the usual case.
//
// None of those routes has ever worked from a browser: the handlers wrote their
// success responses without `Access-Control-Allow-Origin` and the extension
// registers no `OPTIONS`, so a browser cannot read a success and a preflighted
// POST never reaches the handler. Every operator was therefore looking at the
// fallbacks, and the fallbacks all said "connected".
//
// So the honest states below are what an operator will actually see until the
// hardened backend is tagged, pinned and deployed. That is the point: an
// unreachable service must read as unreachable.
//
// Everything here is either a pure function of state or a string render, which
// is what lets the panel's rules be asserted in vitest's default node
// environment — this repo runs no jsdom, deliberately.

import { escapeText } from '../plan-editor/index.ts';
import {
  connectTelegramBotViaApi,
  disconnectTelegramBotViaApi,
  getTelegramBotStatusViaApi,
  type TelegramBotStatusResponse,
} from '../api/sneat-api.ts';
import { resolveVenueSpaceId, type VenueSpaceResolution } from '../venue-space.ts';

/** The container the console renders the panel into and the handlers re-render. */
export const TELEGRAM_BOT_PANEL_ID = 'telegram-bot-panel';

/**
 * What is known about this venue's bot. There is no sixth state that means
 * "probably connected" — that was the defect.
 */
export type BotPanelState =
  | { kind: 'loading' }
  | { kind: 'connected'; status: TelegramBotStatusResponse }
  | { kind: 'disconnected' }
  /** No real backend Space id for this venue, so no bot question can be asked. */
  | { kind: 'unresolved'; message: string }
  /** The bot service did not answer in a way this browser can read. */
  | { kind: 'unavailable'; message: string };

/** A one-line result of the operator's last action, shown under the form. */
export interface BotPanelFeedback {
  tone: 'ok' | 'error' | 'info';
  text: string;
}

/**
 * The honest unavailable message.
 *
 * It states the CONSEQUENCE and not a cause. A missing route, a CORS rejection,
 * a 401 and a dead network all reach the browser as the same opaque failure,
 * and naming one of them would be a guess presented as a diagnosis.
 */
export function botServiceUnavailableState(err: unknown): BotPanelState {
  const detail = err instanceof Error ? err.message : String(err);
  return {
    kind: 'unavailable',
    message:
      'The venue bot service is not reachable from this browser, so this venue’s bot ' +
      `connection cannot be read or changed right now. (${detail})`,
  };
}

/** A resolution that did not produce a real backend Space id. */
export type UnresolvedVenueSpace = Exclude<VenueSpaceResolution, { kind: 'resolved' }>;

/**
 * Turns a failed space-id resolution into the panel state that says so.
 *
 * Both failures land here and both keep their own message, because they are
 * different facts: "this venue is not registered" and "I could not check which
 * venues you manage" are not interchangeable, and neither of them is evidence
 * about a bot.
 *
 * The reason the resolver is involved at all mirrors the floor plan editor:
 * `getActiveSpace().id` hands out browser-minted `space-${slug}` values that no
 * backend has heard of. Sending one to the bot routes could only 404 — and once
 * membership is enforced it would 403 an operator who really does own the
 * venue, which is a worse failure than saying "not registered".
 */
export function botPanelStateForResolution(resolution: UnresolvedVenueSpace): BotPanelState {
  return { kind: 'unresolved', message: resolution.message };
}

/** What a status response means for the panel. The backend decides, not us. */
export function botPanelStateForStatus(status: TelegramBotStatusResponse): BotPanelState {
  return status.connected ? { kind: 'connected', status } : { kind: 'disconnected' };
}

/** The bot's handle as the panel shows it, or an empty string when unnamed. */
export function botHandle(status: TelegramBotStatusResponse): string {
  if (status.username) return `@${status.username}`;
  return status.botId ? `@${status.botId}` : '';
}

const STATUS_PILL: Record<BotPanelState['kind'], { text: string; className: string }> = {
  loading: { text: 'Checking…', className: 'status-pill' },
  connected: { text: 'Active · Connected', className: 'status-pill status-available' },
  disconnected: { text: 'Not connected', className: 'status-pill status-closed' },
  unresolved: { text: 'Unknown', className: 'status-pill status-closed' },
  unavailable: { text: 'Unknown', className: 'status-pill status-closed' },
};

/** The whole panel, as a string, for one state. */
export function renderTelegramBotPanelHtml(
  venueName: string,
  state: BotPanelState,
  feedback?: BotPanelFeedback,
): string {
  const pill = STATUS_PILL[state.kind];
  const botSuggestion = escapeText(venueName.replace(/\s+/g, ''));

  return `
    <div style="background: var(--bg-card); border: 1px solid var(--border-active); border-radius: 16px; padding: 2rem;">
      <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 1.25rem; flex-wrap: wrap; gap: 0.75rem;">
        <div>
          <div class="glow-badge" style="margin-bottom: 0.5rem; background: rgba(56, 189, 248, 0.1); border-color: rgba(56, 189, 248, 0.3); color: var(--accent-cyan);">
            🤖 Standalone Telegram Venue Bot
          </div>
          <h2 style="font-size: 1.4rem; font-weight: 800; color: #fff; margin: 0;">Connect Your Venue Bot</h2>
          <p style="font-size: 0.85rem; color: var(--text-dim); margin-top: 0.35rem; max-width: 600px;">
            Every GameTable space connects its own branded Telegram bot (e.g. <code>@${botSuggestion}Bot</code>). Customers interact directly with your venue bot for table cards, 4-step /book reservations, and RSVP invites.
          </p>
        </div>
        <span id="bot-status-badge" class="${pill.className}">${pill.text}</span>
      </div>

      ${bodyHtml(state)}
      ${canAskTheBackend(state) ? connectFormHtml() : ''}
      ${feedbackHtml(feedback)}
    </div>
  `;
}

/**
 * Whether the connect / disconnect controls are shown at all.
 *
 * They are shown only when this browser holds a real Space id AND the backend
 * has answered, because those are the only states in which pressing a button
 * could do what its label says. Offering a Connect button that cannot connect
 * is the same class of defect as reporting a success that did not happen.
 */
export function canAskTheBackend(state: BotPanelState): boolean {
  return state.kind === 'connected' || state.kind === 'disconnected';
}

function bodyHtml(state: BotPanelState): string {
  switch (state.kind) {
    case 'loading':
      return notice('Checking this venue’s bot connection…', 'var(--text-dim)');
    case 'connected':
      return connectedHtml(state.status);
    case 'disconnected':
      return `
        <div style="background: rgba(15, 23, 42, 0.4); border: 1px dashed var(--border-active); border-radius: 12px; padding: 1.25rem; margin-bottom: 1.5rem; text-align: center;">
          <div style="font-size: 1.5rem; margin-bottom: 0.35rem;">⚪</div>
          <div style="font-weight: 700; color: #fff; font-size: 0.95rem;">No Telegram Bot Currently Connected</div>
          <div style="font-size: 0.8rem; color: var(--text-dim); margin-top: 0.25rem;">
            Connect your venue's branded Telegram bot below to enable automated table status and player /book commands.
          </div>
        </div>`;
    case 'unresolved':
    case 'unavailable':
      return notice(escapeText(state.message), '#f87171');
  }
}

function notice(text: string, color: string): string {
  return `
        <div data-bot-panel-notice style="background: rgba(15, 23, 42, 0.4); border: 1px dashed var(--border-active); border-radius: 12px; padding: 1.25rem; margin-bottom: 1.5rem; font-size: 0.85rem; color: ${color}; line-height: 1.5;">
          ${text}
        </div>`;
}

function connectedHtml(status: TelegramBotStatusResponse): string {
  const handle = botHandle(status);
  const link = status.username ? `https://t.me/${encodeURIComponent(status.username)}` : '';

  return `
        <div style="background: #0c101c; border: 1px solid var(--border-subtle); border-radius: 12px; padding: 1.25rem; margin-bottom: 1.5rem;">
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 1.25rem;">
            <div style="min-width: 0;">
              <div style="font-size: 0.75rem; color: var(--text-dim); text-transform: uppercase; font-family: var(--font-mono); font-weight: 700;">Bot Username</div>
              <div style="font-weight: 700; font-size: 1.05rem; margin-top: 0.2rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" id="bot-display-handle">
                ${link ? `<a href="${link}" target="_blank" style="color: var(--accent-cyan); text-decoration: underline; text-underline-offset: 3px;">${escapeText(handle)} ↗</a>` : escapeText(handle || 'Connected')}
              </div>
            </div>
            <div style="min-width: 0;">
              <div style="font-size: 0.75rem; color: var(--text-dim); text-transform: uppercase; font-family: var(--font-mono); font-weight: 700;">Webhook State</div>
              <div style="font-weight: 700; font-size: 0.95rem; color: var(--accent-green); margin-top: 0.2rem;" id="bot-webhook-status">${status.webhookActive ? '🟢 Verified &amp; Synced' : '🟡 Not set'}</div>
            </div>
            <div style="min-width: 0;">
              <div style="font-size: 0.75rem; color: var(--text-dim); text-transform: uppercase; font-family: var(--font-mono); font-weight: 700;">Encrypted Token Ref</div>
              <div style="font-family: var(--font-mono); font-size: 0.85rem; color: var(--text-muted); margin-top: 0.2rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" id="bot-masked-token">${escapeText(status.maskedToken || '—')}</div>
            </div>
          </div>
          ${status.lastError ? `<div style="margin-top: 1rem; font-size: 0.8rem; color: #f87171;" data-bot-last-error>Last error reported by the bot service: ${escapeText(status.lastError)}</div>` : ''}
          <div style="display: flex; gap: 0.75rem; margin-top: 1.25rem; flex-wrap: wrap;">
            ${link ? `<a href="${link}" target="_blank" class="btn btn-primary btn-sm" style="display: flex; align-items: center; gap: 0.4rem; font-size: 0.85rem;"><span>💬 Open Bot in Telegram</span></a>` : ''}
            <button id="disconnect-bot-btn" class="btn btn-secondary btn-sm" style="font-size: 0.85rem; color: #f87171; border-color: rgba(239,68,68,0.3);">
              Disconnect Bot
            </button>
          </div>
        </div>`;
}

function connectFormHtml(): string {
  return `
      <div style="border-top: 1px solid var(--border-subtle); padding-top: 1.5rem;">
        <h4 style="font-size: 0.95rem; font-weight: 700; color: #fff; margin-bottom: 0.4rem;">Connect or Reconnect Bot Token</h4>
        <div style="font-size: 0.8rem; color: var(--text-dim); margin-bottom: 1rem; line-height: 1.5;">
          <strong>How to create your bot:</strong><br/>
          1. Open Telegram and message <a href="https://t.me/BotFather" target="_blank" style="color: var(--accent-cyan); text-decoration: underline;">@BotFather</a>.<br/>
          2. Send <code>/newbot</code>, choose a display name and username ending in <code>Bot</code>.<br/>
          3. Copy the HTTP API token from BotFather and paste it below:
        </div>

        <div style="display: flex; gap: 0.75rem; flex-wrap: wrap;">
          <input type="password" id="bot-token-input" placeholder="e.g. 123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ..." class="form-input" style="flex: 1; min-width: 280px; background: #0c101c; border: 1px solid var(--border-active); color: #fff; padding: 0.6rem 1rem; border-radius: 8px; font-family: var(--font-mono); font-size: 0.85rem;" />
          <button id="connect-bot-btn" class="btn btn-primary" style="padding: 0.6rem 1.25rem; font-size: 0.85rem; white-space: nowrap;">
            Connect Bot
          </button>
        </div>
      </div>`;
}

const FEEDBACK_COLOR: Record<BotPanelFeedback['tone'], string> = {
  ok: 'var(--accent-green)',
  error: '#f87171',
  info: 'var(--accent-cyan)',
};

function feedbackHtml(feedback?: BotPanelFeedback): string {
  if (!feedback) return '';
  return `
      <div id="bot-connect-feedback" data-bot-feedback="${feedback.tone}" style="margin-top: 0.75rem; font-size: 0.85rem; color: ${FEEDBACK_COLOR[feedback.tone]};">${escapeText(feedback.text)}</div>`;
}

// ---------------------------------------------------------------------------
// DOM wiring. Everything above is testable; everything below is "find the node,
// write the string, add a listener", which is the part no test in this repo's
// node environment could cover anyway.
// ---------------------------------------------------------------------------

/**
 * What the resolver answered, per venue slug, for this page load.
 *
 * `attachOperatorEvents` is re-invoked from a dozen places in the console, and
 * without this every one of them would fire a `list_manageable` request.
 */
const resolutions = new Map<string, VenueSpaceResolution>();

/** The panel node, but ONLY when it is still this venue's panel. */
function panelFor(slug: string): HTMLElement | null {
  const found = document.getElementById(TELEGRAM_BOT_PANEL_ID);
  return found && found.dataset.venueSlug === slug ? found : null;
}

function resolveOnce(slug: string, name: string): Promise<VenueSpaceResolution> {
  const cached = resolutions.get(slug);
  if (cached) return Promise.resolve(cached);
  return resolveVenueSpaceId(slug, name).then((resolution) => {
    resolutions.set(slug, resolution);
    return resolution;
  });
}

/**
 * Renders the panel and wires its buttons.
 *
 * Every DOM write re-checks the slug stamped on the node: the console
 * re-renders from a dozen places and lets the operator switch venue while a
 * request is in flight, so without that check one venue's answer could land in
 * another venue's panel — labelled as that venue's bot.
 */
export function attachTelegramBotPanel(space: { slug: string; name: string }): Promise<void> {
  if (!panelFor(space.slug)) return Promise.resolve();

  // The resolved id, and the state on screen. Both live in this closure rather
  // than in the DOM, so a re-render never has to reconstruct what it just drew.
  let spaceId = '';
  let state: BotPanelState = { kind: 'loading' };

  const paint = (next: BotPanelState, feedback?: BotPanelFeedback): void => {
    state = next;
    const panel = panelFor(space.slug);
    if (!panel) return;
    panel.innerHTML = renderTelegramBotPanelHtml(space.name, next, feedback);
    if (spaceId) wireButtons(panel);
  };

  const wireButtons = (panel: HTMLElement): void => {
    const tokenInput = panel.querySelector<HTMLInputElement>('#bot-token-input');

    panel.querySelector('#connect-bot-btn')?.addEventListener('click', () => {
      const token = tokenInput?.value?.trim();
      if (!token) {
        paint(state, { tone: 'error', text: 'Please enter a BotFather HTTP API token.' });
        return;
      }
      const before = state;
      paint(before, { tone: 'info', text: 'Sending the token to the venue bot service…' });
      void connectTelegramBotViaApi(spaceId, token).then(
        (status) => paint(botPanelStateForStatus(status), connectOutcome(status)),
        // A failed connect leaves the panel exactly as it was. It does NOT flip
        // to "connected": that claim is the backend's to make.
        (err: unknown) => paint(before, { tone: 'error', text: message(err) }),
      );
    });

    panel.querySelector('#disconnect-bot-btn')?.addEventListener('click', () => {
      if (!confirm('Are you sure you want to disconnect this Telegram bot?')) return;
      const before = state;
      paint(before, { tone: 'info', text: 'Asking the venue bot service to disconnect…' });
      void disconnectTelegramBotViaApi(spaceId).then(
        () => paint({ kind: 'disconnected' }, { tone: 'ok', text: 'Telegram bot disconnected.' }),
        // Same rule in the other direction: a disconnect that failed must not
        // render as disconnected. It used to, unconditionally.
        (err: unknown) => paint(before, { tone: 'error', text: message(err) }),
      );
    });
  };

  paint({ kind: 'loading' });

  return resolveOnce(space.slug, space.name)
    .then((resolution) => {
      if (resolution.kind === 'resolved') {
        spaceId = resolution.spaceId;
        return getTelegramBotStatusViaApi(spaceId).then(
          (status) => paint(botPanelStateForStatus(status)),
          (err: unknown) => paint(botServiceUnavailableState(err)),
        );
      }
      paint(botPanelStateForResolution(resolution));
      return undefined;
    })
    .catch((err: unknown) => {
      // `resolveVenueSpaceId` turns every KNOWN outcome into a resolution, so
      // only a genuine programming error reaches here. It is still rendered
      // rather than swallowed: a silent panel is how the old defect survived.
      paint(botServiceUnavailableState(err));
    });
}

/**
 * What to say after a connect the backend accepted.
 *
 * It reports what the RESPONSE says, including the case where the service
 * accepted the request but did not report the bot as connected — which is a
 * real answer and used to be impossible to see.
 */
export function connectOutcome(status: TelegramBotStatusResponse): BotPanelFeedback {
  if (!status.connected) {
    return {
      tone: 'error',
      text: `The venue bot service accepted the request but reports the bot as ${status.status || 'not connected'}.${status.lastError ? ` (${status.lastError})` : ''}`,
    };
  }
  const handle = botHandle(status);
  return { tone: 'ok', text: `Connected ${handle || 'the venue bot'}. Webhook and commands are active.` };
}

function message(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
