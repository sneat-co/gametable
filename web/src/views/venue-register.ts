// Venue Registration Page for GameTable.space
// Route: /register, /register-venue, /venues/register
// Gated by Sneat Unified Identity — requires authentication before creating space in Firestore DB.

import { createVenueRecordFromRegistration, registerVenue } from '../venue-registry.ts';
import { provisionVenueToFirestoreDb, getFirestoreViewerUrl } from '../api/sneat-api.ts';
import {
  isSneatAuthenticated,
  getSneatAuthUser,
  renderSneatLoginView,
  attachSneatLoginEvents,
  logoutSneatUser,
} from '../auth.ts';
import { renderPublicHeaderHtml, renderPublicFooterHtml } from '../components/layout.ts';
import { MONTHLY_REFUND_DAYS, ANNUAL_REFUND_DAYS, annualOfferLine, monthlyPriceLabel } from '../pricing.ts';

const DRAFT_STORAGE_KEY = 'gametable_reg_form_draft';

interface RegFormDraft {
  name?: string;
  slug?: string;
  country?: string;
  city?: string;
  address?: string;
  type?: string;
  plan?: 'community_free' | 'founding_pilot';
  tableCount?: string;
  tableFormat?: string;
  gameCount?: string;
  /** See ensureRegistrationRequestId. */
  requestId?: string;
}

/**
 * The id that makes one registration attempt idempotent. It is minted once when
 * the operator opens the form and kept in the draft, so a retry after a network
 * error — or after a reload — resends the *same* id and replays the original
 * request instead of registering a second venue. Minting it at submit time (as
 * `req-venue-${Date.now()}` did) makes every attempt a new registration.
 */
function ensureRegistrationRequestId(): string {
  const draft = loadFormDraft();
  if (draft.requestId) return draft.requestId;
  const requestId = `gt-venue-${globalThis.crypto.randomUUID()}`;
  saveFormDraft({ ...draft, requestId });
  return requestId;
}

function loadFormDraft(): RegFormDraft {
  if (typeof sessionStorage === 'undefined') return {};
  try {
    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as RegFormDraft) : {};
  } catch {
    return {};
  }
}

function saveFormDraft(draft: RegFormDraft): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // ignore
  }
}

function clearFormDraft(): void {
  if (typeof sessionStorage === 'undefined') return;
  sessionStorage.removeItem(DRAFT_STORAGE_KEY);
}

export function renderVenueRegistrationView(): string {
  // Step 1: Require Sneat Authentication
  if (!isSneatAuthenticated()) {
    return `
      ${renderPublicHeaderHtml()}
      ${renderSneatLoginView({
        badge: 'Step 1 of 2: Sneat Identity',
        title: 'Sign in to Register Your Venue',
        subtitle: 'Authenticate with your Sneat ID to create and own your venue space record in Firestore DB.',
        redirectPath: '/register',
      })}
      ${renderPublicFooterHtml()}
    `;
  }

  const authUser = getSneatAuthUser()!;
  const draft = loadFormDraft();

  const defaultCountry = draft.country || 'IE';
  const defaultPlan = draft.plan || 'founding_pilot';
  const defaultTableCount = draft.tableCount || (defaultPlan === 'community_free' ? '1' : '8');

  return `
    ${renderPublicHeaderHtml()}
    <div class="register-page-wrapper" style="padding: 3.5rem 0 5rem;">
      <div class="container">
        
        <!-- Authenticated Operator Identity Banner -->
        <div style="max-width: 780px; margin: 0 auto 2rem; background: rgba(16, 185, 129, 0.08); border: 1px solid var(--border-active); border-radius: 12px; padding: 0.85rem 1.25rem; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.75rem;">
          <div style="display: flex; align-items: center; gap: 0.75rem;">
            <div style="width: 32px; height: 32px; background: rgba(16, 185, 129, 0.2); border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 0.9rem; color: var(--accent-green);">
              👤
            </div>
            <div>
              <span style="font-size: 0.75rem; color: var(--text-dim); text-transform: uppercase; font-family: var(--font-mono); font-weight: 700;">Signed in as Space Owner</span>
              <div style="font-size: 0.9rem; font-weight: 700; color: #fff;">
                ${authUser.displayName} <span style="font-size: 0.8rem; font-weight: 400; color: var(--text-muted);">(${authUser.email})</span>
              </div>
            </div>
          </div>
          <button id="reg-auth-signout-btn" class="btn btn-secondary btn-sm" style="font-size: 0.75rem; padding: 0.35rem 0.75rem;">
            Switch / Sign Out
          </button>
        </div>

        <!-- Header -->
        <div style="text-align: center; max-width: 780px; margin: 0 auto 3rem;">
          <div class="glow-badge" style="margin-bottom: 1rem;">
            Step 2 of 2: Space Details
          </div>
          <h1 style="font-size: 2.75rem; font-weight: 900; letter-spacing: -0.02em; margin-bottom: 0.75rem;">
            Register Your Gaming Venue
          </h1>
          <p style="color: var(--text-muted); font-size: 1.1rem; line-height: 1.5;">
            Provision your game store, board game café, or tabletop club space in Sneat Firestore DB with table layouts, digital QR companions, and game library tracking in 2 minutes.
          </p>
        </div>

        <div id="register-content-grid" style="display: grid; grid-template-columns: 1.4fr 1fr; gap: 2.5rem; align-items: start;">
          <!-- Left Column: Registration Form -->
          <div style="background: var(--bg-card); border: 1px solid var(--border-active); border-radius: 16px; padding: 2.5rem; box-shadow: 0 10px 30px rgba(0,0,0,0.3);">
            
            <!-- Error Banner (Hidden by default) -->
            <div id="reg-error-banner" style="display: none; background: rgba(239, 68, 68, 0.1); border: 1px solid #ef4444; border-radius: 8px; padding: 1rem; margin-bottom: 1.5rem; color: #fca5a5; font-size: 0.9rem;">
              <strong style="color: #fff;">Error:</strong> <span id="reg-error-message"></span>
            </div>

            <form id="venue-reg-form">
              
              <!-- Section 1: Venue Identity & Location -->
              <div style="margin-bottom: 2rem; padding-bottom: 1.5rem; border-bottom: 1px solid var(--border-subtle);">
                <div style="display: flex; align-items: center; gap: 0.6rem; margin-bottom: 1.25rem;">
                  <span style="background: var(--accent-green); color: #000; font-weight: 800; font-size: 0.8rem; width: 24px; height: 24px; border-radius: 50%; display: flex; align-items: center; justify-content: center;">1</span>
                  <h3 style="font-size: 1.25rem; font-weight: 700; margin: 0;">Venue & Space Identity</h3>
                </div>

                <div style="display: flex; flex-direction: column; gap: 1.25rem;">
                  <div>
                    <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.4rem;">
                      Venue Name *
                    </label>
                    <input
                      type="text"
                      id="reg-venue-name"
                      required
                      value="${draft.name || ''}"
                      placeholder="e.g. The Gaming Guild"
                      style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.75rem 1rem; border-radius: 8px; font-size: 0.95rem;"
                    />
                  </div>

                  <div>
                    <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.4rem;">
                      Space Slug (URL identifier) *
                    </label>
                    <div style="display: flex; align-items: center; background: #090d16; border: 1px solid var(--border-subtle); border-radius: 8px; padding: 0 1rem;">
                      <span style="color: var(--text-dim); font-family: var(--font-mono); font-size: 0.85rem;">gametable.space/v/</span>
                      <input
                        type="text"
                        id="reg-venue-slug"
                        required
                        value="${draft.slug || ''}"
                        placeholder="the-gaming-guild"
                        style="flex: 1; background: transparent; border: none; color: var(--accent-cyan); padding: 0.75rem 0.5rem; font-family: var(--font-mono); font-size: 0.95rem; outline: none;"
                      />
                    </div>
                  </div>

                  <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;">
                    <div>
                      <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.4rem;">
                        Country *
                      </label>
                      <select
                        id="reg-venue-country"
                        style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.75rem 1rem; border-radius: 8px; font-size: 0.95rem;"
                      >
                        <option value="IE" ${defaultCountry === 'IE' ? 'selected' : ''}>🇮🇪 Ireland</option>
                        <option value="GB" ${defaultCountry === 'GB' ? 'selected' : ''}>🇬🇧 United Kingdom</option>
                        <option value="US" ${defaultCountry === 'US' ? 'selected' : ''}>🇺🇸 United States</option>
                        <option value="DE" ${defaultCountry === 'DE' ? 'selected' : ''}>🇩🇪 Germany</option>
                        <option value="FR" ${defaultCountry === 'FR' ? 'selected' : ''}>🇫🇷 France</option>
                        <option value="CA" ${defaultCountry === 'CA' ? 'selected' : ''}>🇨🇦 Canada</option>
                        <option value="AU" ${defaultCountry === 'AU' ? 'selected' : ''}>🇦🇺 Australia</option>
                        <option value="NL" ${defaultCountry === 'NL' ? 'selected' : ''}>🇳🇱 Netherlands</option>
                        <option value="ES" ${defaultCountry === 'ES' ? 'selected' : ''}>🇪🇸 Spain</option>
                        <option value="OTHER" ${defaultCountry === 'OTHER' ? 'selected' : ''}>🌍 Other</option>
                      </select>
                    </div>

                    <div>
                      <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.4rem;">
                        City *
                      </label>
                      <input
                        type="text"
                        id="reg-venue-city"
                        required
                        value="${draft.city || ''}"
                        placeholder="e.g. Limerick"
                        style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.75rem 1rem; border-radius: 8px; font-size: 0.95rem;"
                      />
                    </div>
                  </div>

                  <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;">
                    <div>
                      <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.4rem;">
                        Venue Type
                      </label>
                      <select
                        id="reg-venue-type"
                        style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.75rem 1rem; border-radius: 8px; font-size: 0.95rem;"
                      >
                        <option value="FLGS & Board Game Café">FLGS & Board Game Café</option>
                        <option value="TCG & Hobby Shop">TCG & Hobby Shop</option>
                        <option value="Tabletop & Wargaming Club">Tabletop & Wargaming Club</option>
                        <option value="Community / Pop-up Gaming Space">Community / Pop-up Gaming Space</option>
                      </select>
                    </div>

                    <div>
                      <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.4rem;">
                        Street Address
                      </label>
                      <input
                        type="text"
                        id="reg-venue-address"
                        value="${draft.address || ''}"
                        placeholder="e.g. 100 O’Connell St"
                        style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.75rem 1rem; border-radius: 8px; font-size: 0.95rem;"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <!-- Section 2: Physical Tables & Formats -->
              <div style="margin-bottom: 2rem; padding-bottom: 1.5rem; border-bottom: 1px solid var(--border-subtle);">
                <div style="display: flex; align-items: center; gap: 0.6rem; margin-bottom: 1.25rem;">
                  <span style="background: var(--accent-green); color: #000; font-weight: 800; font-size: 0.8rem; width: 24px; height: 24px; border-radius: 50%; display: flex; align-items: center; justify-content: center;">2</span>
                  <h3 style="font-size: 1.25rem; font-weight: 700; margin: 0;">Physical Tables & Equipment</h3>
                </div>

                <div style="display: flex; flex-direction: column; gap: 1.25rem;">
                  <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;">
                    <div>
                      <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.4rem;">
                        Total Gaming Tables *
                      </label>
                      <input
                        type="number"
                        id="reg-table-count"
                        required
                        min="1"
                        max="100"
                        value="${defaultTableCount}"
                        style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.75rem 1rem; border-radius: 8px; font-size: 0.95rem;"
                      />
                    </div>

                    <div>
                      <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.4rem;">
                        Primary Table Formats
                      </label>
                      <select
                        id="reg-table-format"
                        style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.75rem 1rem; border-radius: 8px; font-size: 0.95rem;"
                      >
                        <option value="mixed">Mixed (4x4 Board Game + 6x4 Wargaming)</option>
                        <option value="boardgame">Standard Board Game (4x4)</option>
                        <option value="wargaming">Dedicated 6x4 Wargaming Terrain</option>
                        <option value="card_play">Long Rows for Card Tournaments</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.5rem;">
                      Table Features & Amenities Included
                    </label>
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; font-size: 0.85rem; color: var(--text-muted);">
                      <label style="display: flex; align-items: center; gap: 0.5rem; cursor: pointer;">
                        <input type="checkbox" checked style="accent-color: var(--accent-green);" />
                        <span>Neoprene Playmats</span>
                      </label>
                      <label style="display: flex; align-items: center; gap: 0.5rem; cursor: pointer;">
                        <input type="checkbox" checked style="accent-color: var(--accent-green);" />
                        <span>40k Ruined City Terrain</span>
                      </label>
                      <label style="display: flex; align-items: center; gap: 0.5rem; cursor: pointer;">
                        <input type="checkbox" checked style="accent-color: var(--accent-green);" />
                        <span>DM Screen Mounts</span>
                      </label>
                      <label style="display: flex; align-items: center; gap: 0.5rem; cursor: pointer;">
                        <input type="checkbox" checked style="accent-color: var(--accent-green);" />
                        <span>Dice Rolling Trays</span>
                      </label>
                    </div>
                  </div>
                </div>
              </div>

              <!-- Section 3: Game Library & Inventory -->
              <div style="margin-bottom: 2rem; padding-bottom: 1.5rem; border-bottom: 1px solid var(--border-subtle);">
                <div style="display: flex; align-items: center; gap: 0.6rem; margin-bottom: 1.25rem;">
                  <span style="background: var(--accent-green); color: #000; font-weight: 800; font-size: 0.8rem; width: 24px; height: 24px; border-radius: 50%; display: flex; align-items: center; justify-content: center;">3</span>
                  <h3 style="font-size: 1.25rem; font-weight: 700; margin: 0;">Game Library & Inventory</h3>
                </div>

                <div style="display: flex; flex-direction: column; gap: 1.25rem;">
                  <div>
                    <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.4rem;">
                      Store / Club Game Library Size
                    </label>
                    <select
                      id="reg-game-count"
                      style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.75rem 1rem; border-radius: 8px; font-size: 0.95rem;"
                    >
                      <option value="0">No Store Library (Players bring own games)</option>
                      <option value="25">25+ Board Games</option>
                      <option value="50">50+ Board Games</option>
                      <option value="150" selected>150+ Board Games (Standard FLGS)</option>
                      <option value="250">250+ Board Games (The Gathering tier)</option>
                      <option value="500">500+ Giant Library (Knavecon tier)</option>
                    </select>
                  </div>

                  <div style="background: rgba(6, 182, 212, 0.08); border: 1px solid rgba(6, 182, 212, 0.25); border-radius: 8px; padding: 0.85rem 1rem; font-size: 0.85rem; color: #94a3b8;">
                    ℹ️ <strong>Event & Calendar Scheduling:</strong> Weekly game nights, recurring leagues, and tournaments can be scheduled directly from the <strong>Calendar & Happenings</strong> module in your Ionic Dashboard once registered.
                  </div>
                </div>
              </div>

              <!-- Section 4: Plan Selection -->
              <div style="margin-bottom: 2rem;">
                <div style="display: flex; align-items: center; gap: 0.6rem; margin-bottom: 1rem;">
                  <span style="background: var(--accent-green); color: #000; font-weight: 800; font-size: 0.8rem; width: 24px; height: 24px; border-radius: 50%; display: flex; align-items: center; justify-content: center;">4</span>
                  <h3 style="font-size: 1.25rem; font-weight: 700; margin: 0;">Choose Your Space Plan</h3>
                </div>

                <div style="display: flex; flex-direction: column; gap: 1rem;">
                  
                  <!-- Plan Option 1: Community (Single Table) - Free -->
                  <label id="plan-card-community" style="display: flex; justify-content: space-between; align-items: center; padding: 1.25rem; background: ${defaultPlan === 'community_free' ? 'rgba(16, 185, 129, 0.08)' : 'rgba(15, 23, 42, 0.6)'}; border: 2px solid ${defaultPlan === 'community_free' ? 'var(--accent-green)' : 'var(--border-subtle)'}; border-radius: 12px; cursor: pointer; transition: all 0.2s ease;">
                    <div style="display: flex; align-items: flex-start; gap: 0.85rem;">
                      <input
                        type="radio"
                        name="reg-plan"
                        value="community_free"
                        id="plan-radio-community"
                        ${defaultPlan === 'community_free' ? 'checked' : ''}
                        style="accent-color: var(--accent-green); margin-top: 0.25rem;"
                      />
                      <div>
                        <div style="display: flex; align-items: center; gap: 0.5rem;">
                          <span style="font-weight: 800; font-size: 1.05rem; color: #fff;">Community (Single Table)</span>
                          <span class="status-pill status-available" style="font-size: 0.7rem; padding: 0.15rem 0.5rem;">Free Forever</span>
                        </div>
                        <p style="font-size: 0.85rem; color: var(--text-muted); margin: 0.35rem 0 0; line-height: 1.4;">
                          Ideal for pop-up groups, local clubs, or home gaming hosts managing 1 dedicated table with QR companion and open-play check-in.
                        </p>
                      </div>
                    </div>
                    <div style="text-align: right; min-width: 80px;">
                      <span style="font-size: 1.6rem; font-weight: 900; color: #fff;">$0</span>
                      <span style="font-size: 0.85rem; color: var(--text-dim);">/mo</span>
                    </div>
                  </label>

                  <!-- Plan Option 2: Business -->
                  <label id="plan-card-pilot" style="display: flex; justify-content: space-between; align-items: center; padding: 1.25rem; background: ${defaultPlan === 'founding_pilot' ? 'rgba(16, 185, 129, 0.08)' : 'rgba(15, 23, 42, 0.6)'}; border: 2px solid ${defaultPlan === 'founding_pilot' ? 'var(--accent-green)' : 'var(--border-subtle)'}; border-radius: 12px; cursor: pointer; transition: all 0.2s ease;">
                    <div style="display: flex; align-items: flex-start; gap: 0.85rem;">
                      <input
                        type="radio"
                        name="reg-plan"
                        value="founding_pilot"
                        id="plan-radio-pilot"
                        ${defaultPlan === 'founding_pilot' ? 'checked' : ''}
                        style="accent-color: var(--accent-green); margin-top: 0.25rem;"
                      />
                      <div>
                        <div style="display: flex; align-items: center; gap: 0.5rem;">
                          <span style="font-weight: 800; font-size: 1.05rem; color: #fff;">Business</span>
                          <span class="glow-badge" style="font-size: 0.65rem; padding: 0.15rem 0.45rem;">Setup Concierge</span>
                        </div>
                        <p style="font-size: 0.85rem; color: var(--text-muted); margin: 0.35rem 0 0; line-height: 1.4;">
                          Full FLGS package: Unlimited multi-table layouts, printed tent cards, 250+ game library tracking, tournament brackets, WhatsApp/Telegram/Discord dispatch, and concierge onboarding. ${annualOfferLine()}. Money back within ${MONTHLY_REFUND_DAYS} days monthly, ${ANNUAL_REFUND_DAYS} days annual.
                        </p>
                      </div>
                    </div>
                    <div style="text-align: right; min-width: 80px;">
                      <span style="font-size: 1.6rem; font-weight: 900; color: var(--accent-green);">${monthlyPriceLabel()}</span>
                      <span style="font-size: 0.85rem; color: var(--text-dim);">/mo</span>
                    </div>
                  </label>
                </div>
              </div>

              <!-- Submit Button -->
              <button
                type="submit"
                id="reg-submit-btn"
                class="btn btn-primary"
                style="width: 100%; padding: 1rem; font-size: 1.1rem; font-weight: 800; border-radius: 10px; cursor: pointer; box-shadow: 0 4px 20px rgba(34, 197, 94, 0.3);"
              >
                Save & Provision Venue Space in Firestore →
              </button>
            </form>
          </div>

          <!-- Right Column: Live Sticky Preview Card -->
          <div style="position: sticky; top: 100px;">
            <div style="background: var(--bg-card); border: 1px solid var(--border-active); border-radius: 16px; overflow: hidden; box-shadow: 0 15px 35px rgba(0,0,0,0.4);">
              <div style="padding: 1.25rem; background: linear-gradient(180deg, #111726, #0c101c); border-bottom: 1px solid var(--border-subtle); display: flex; justify-content: space-between; align-items: center;">
                <span class="status-pill status-available" style="font-size: 0.75rem;">🟢 Live Portal Preview</span>
                <span id="prev-plan-badge" style="font-size: 0.75rem; color: var(--accent-green); font-family: var(--font-mono); font-weight: 700;">
                  ${defaultPlan === 'community_free' ? 'FREE COMMUNITY' : 'BUSINESS'}
                </span>
              </div>

              <div style="padding: 1.75rem;">
                <div style="margin-bottom: 1.25rem;">
                  <span id="prev-type-city" style="font-family: var(--font-mono); font-size: 0.75rem; color: var(--accent-cyan); text-transform: uppercase; font-weight: 700;">
                    ${draft.city ? draft.city.toUpperCase() : 'LIMERICK'}, ${defaultCountry.toUpperCase()} · FLGS & BOARD GAME CAFÉ
                  </span>
                  <h2 id="prev-venue-name" style="font-size: 1.65rem; font-weight: 800; color: #fff; margin-top: 0.2rem;">
                    ${draft.name || 'The Gaming Guild'}
                  </h2>
                  <div id="prev-venue-url" style="font-family: var(--font-mono); font-size: 0.8rem; color: var(--accent-green); margin-top: 0.25rem;">
                    https://gametable.space/venue/${draft.slug || 'the-gaming-guild'}
                  </div>
                </div>

                <!-- Stats summary -->
                <div style="display: flex; gap: 1rem; padding: 1rem 0; border-top: 1px solid var(--border-subtle); border-bottom: 1px solid var(--border-subtle); margin-bottom: 1.25rem; font-size: 0.85rem;">
                  <div><strong id="prev-tables-count">🪑 ${defaultTableCount}</strong> Table${defaultTableCount === '1' ? '' : 's'}</div>
                  <div><strong id="prev-games-count">📦 ${draft.gameCount || '150'}+</strong> Games</div>
                  <div><strong>📱 QR Stand</strong> Included</div>
                </div>

                <!-- Live Capabilities Preview List -->
                <div style="background: rgba(15, 23, 42, 0.6); border: 1px solid var(--border-subtle); border-radius: 10px; padding: 1rem; margin-bottom: 1.25rem; font-size: 0.85rem;">
                  <div style="font-size: 0.7rem; font-weight: 700; color: var(--accent-green); text-transform: uppercase; margin-bottom: 0.5rem;">
                    Included Modules
                  </div>
                  <div style="display: flex; flex-direction: column; gap: 0.4rem; color: #cbd5e1;">
                    <div>🪑 <strong>Floorplan:</strong> Walk-in tracking & table statuses</div>
                    <div>📦 <strong>Assetus:</strong> Game library catalog & checkouts</div>
                    <div>📅 <strong>Calendarius:</strong> Configurable in Ionic App</div>
                    <div>🏆 <strong>Competios:</strong> Knockout & Swiss tournaments</div>
                  </div>
                </div>

                <!-- Mini Table QR Card Preview -->
                <div style="background: #000; border: 1px dashed var(--accent-green); border-radius: 8px; padding: 0.85rem; display: flex; align-items: center; gap: 0.85rem;">
                  <div style="background: #fff; width: 44px; height: 44px; border-radius: 4px; display: flex; align-items: center; justify-content: center; font-size: 1.4rem;">
                    🎲
                  </div>
                  <div style="font-size: 0.8rem;">
                    <div style="color: #fff; font-weight: 700;">Table 1 Digital Companion</div>
                    <div style="color: var(--text-dim); font-family: var(--font-mono); font-size: 0.75rem;">gametable.space/venue/slug/t/t1</div>
                  </div>
                </div>
              </div>

              <div style="padding: 1rem 1.75rem; background: rgba(9, 13, 22, 0.5); border-top: 1px solid var(--border-subtle); font-size: 0.8rem; color: var(--text-dim); text-align: center;">
                ⚡ Powered by Sneat Space tenancy & Go backend facades.
              </div>
            </div>
          </div>
        </div>

        <!-- Success Modal / Launchpad (Hidden by default) -->
        <div id="register-success-view" style="display: none; max-width: 720px; margin: 2rem auto; background: var(--bg-card); border: 2px solid var(--accent-green); border-radius: 20px; padding: 3rem; text-align: center; box-shadow: 0 20px 50px rgba(0,0,0,0.5);">
          <div style="font-size: 3.5rem; margin-bottom: 1rem;">🎉</div>
          <div class="glow-badge" style="margin-bottom: 1rem;">Registration Complete</div>
          <h2 id="success-venue-title" style="font-size: 2.25rem; font-weight: 900; margin-bottom: 0.5rem; color: #fff;">
            The Gaming Guild is Live!
          </h2>
          <p style="color: var(--text-muted); font-size: 1rem; margin-bottom: 1.5rem; line-height: 1.5;">
            Your venue space has been provisioned on Sneat Space architecture and stored in Firestore DB. Your public portal and table QR companions are ready for player check-ins.
          </p>

          <!-- Firestore DB Console Link Badge -->
          <div style="margin-bottom: 1.75rem; padding: 0.85rem 1.25rem; background: rgba(16, 185, 129, 0.08); border: 1px solid rgba(16, 185, 129, 0.3); border-radius: 10px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.75rem;">
            <div style="text-align: left;">
              <div style="font-size: 0.75rem; color: var(--text-dim); text-transform: uppercase; font-family: var(--font-mono); font-weight: 700;">Firestore Database Space Record</div>
              <div id="success-firestore-path" style="font-family: var(--font-mono); font-size: 0.85rem; color: var(--accent-cyan); font-weight: 600;">/spaces/space-gathering-limerick</div>
            </div>
            <a id="success-firestore-link" href="#" target="_blank" rel="noopener" class="btn btn-secondary btn-sm" style="font-size: 0.75rem;">
              🔥 View in Firestore Console ↗
            </a>
          </div>

          <a id="success-subscribe-link" href="/register/subscribe" class="btn btn-primary" style="display: flex; width: 100%; padding: 1rem; font-weight: 800; margin-bottom: 1rem;" hidden>
            Set up billing →
          </a>

          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-bottom: 2rem;">
            <a id="success-portal-link" href="/venue/the-gathering" class="btn btn-secondary" style="padding: 0.85rem; font-weight: 700;">
              Visit Venue Portal →
            </a>
            <a id="success-manage-link" href="/manage/venue/the-gathering" class="btn btn-secondary" style="padding: 0.85rem; font-weight: 700;">
              Open venue console
            </a>
            <a id="success-qr-link" href="/venue/the-gathering/t/t1" class="btn btn-secondary" style="padding: 0.85rem;">
              📱 Test Table 1 QR View
            </a>
            <a id="success-print-link" href="/venue/the-gathering/print-tables" class="btn btn-secondary" style="padding: 0.85rem;">
              🖨️ Print Table Cards (PDF)
            </a>
          </div>

          <div style="background: #090d16; border: 1px solid var(--border-subtle); border-radius: 12px; padding: 1.25rem; text-align: left;">
            <div style="font-size: 0.85rem; font-weight: 700; color: #fff; margin-bottom: 0.5rem;">
              📢 WhatsApp, Telegram & Discord Announcement Text
            </div>
            <pre id="success-announcement-text" style="font-family: var(--font-mono); font-size: 0.8rem; color: var(--accent-green); background: transparent; margin: 0; white-space: pre-wrap; word-break: break-word;"></pre>
          </div>
        </div>
      </div>
    </div>
    ${renderPublicFooterHtml()}
  `;
}

export function attachVenueRegisterEvents(): void {
  // If user is not authenticated, attach Sneat sign-in handlers
  if (!isSneatAuthenticated()) {
    attachSneatLoginEvents(() => {
      const appRoot = document.getElementById('app-root');
      if (appRoot) {
        appRoot.innerHTML = renderVenueRegistrationView();
        attachVenueRegisterEvents();
      }
    });
    return;
  }

  // Sign out button
  document.getElementById('reg-auth-signout-btn')?.addEventListener('click', () => {
    logoutSneatUser();
    const appRoot = document.getElementById('app-root');
    if (appRoot) {
      appRoot.innerHTML = renderVenueRegistrationView();
      attachVenueRegisterEvents();
    }
  });

  const form = document.getElementById('venue-reg-form') as HTMLFormElement;
  const nameInput = document.getElementById('reg-venue-name') as HTMLInputElement;
  const slugInput = document.getElementById('reg-venue-slug') as HTMLInputElement;
  const countrySelect = document.getElementById('reg-venue-country') as HTMLSelectElement;
  const typeSelect = document.getElementById('reg-venue-type') as HTMLSelectElement;
  const cityInput = document.getElementById('reg-venue-city') as HTMLInputElement;
  const addressInput = document.getElementById('reg-venue-address') as HTMLInputElement;
  const tableInput = document.getElementById('reg-table-count') as HTMLInputElement;
  const gameSelect = document.getElementById('reg-game-count') as HTMLSelectElement;

  const planRadioCommunity = document.getElementById('plan-radio-community') as HTMLInputElement;
  const planRadioPilot = document.getElementById('plan-radio-pilot') as HTMLInputElement;
  const planCardCommunity = document.getElementById('plan-card-community') as HTMLElement;
  const planCardPilot = document.getElementById('plan-card-pilot') as HTMLElement;

  const prevVenueName = document.getElementById('prev-venue-name');
  const prevTypeCity = document.getElementById('prev-type-city');
  const prevVenueUrl = document.getElementById('prev-venue-url');
  const prevTablesCount = document.getElementById('prev-tables-count');
  const prevGamesCount = document.getElementById('prev-games-count');
  const prevPlanBadge = document.getElementById('prev-plan-badge');

  function getSelectedPlan(): 'community_free' | 'founding_pilot' {
    return planRadioCommunity?.checked ? 'community_free' : 'founding_pilot';
  }

  function slugify(text: string): string {
    return text
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function updatePlanStyles(): void {
    const isCommunity = planRadioCommunity?.checked;
    if (isCommunity) {
      if (planCardCommunity) {
        planCardCommunity.style.borderColor = 'var(--accent-green)';
        planCardCommunity.style.background = 'rgba(16, 185, 129, 0.08)';
      }
      if (planCardPilot) {
        planCardPilot.style.borderColor = 'var(--border-subtle)';
        planCardPilot.style.background = 'rgba(15, 23, 42, 0.6)';
      }
      if (prevPlanBadge) {
        prevPlanBadge.textContent = 'FREE COMMUNITY';
        prevPlanBadge.style.color = '#fff';
      }
      if (tableInput && (!tableInput.value || tableInput.value === '8')) {
        tableInput.value = '1';
      }
    } else {
      if (planCardPilot) {
        planCardPilot.style.borderColor = 'var(--accent-green)';
        planCardPilot.style.background = 'rgba(16, 185, 129, 0.08)';
      }
      if (planCardCommunity) {
        planCardCommunity.style.borderColor = 'var(--border-subtle)';
        planCardCommunity.style.background = 'rgba(15, 23, 42, 0.6)';
      }
      if (prevPlanBadge) {
        prevPlanBadge.textContent = 'BUSINESS';
        prevPlanBadge.style.color = 'var(--accent-green)';
      }
      if (tableInput && tableInput.value === '1') {
        tableInput.value = '8';
      }
    }
  }

  function saveCurrentDraft(): void {
    saveFormDraft({
      name: nameInput?.value,
      slug: slugInput?.value,
      country: countrySelect?.value,
      city: cityInput?.value,
      address: addressInput?.value,
      type: typeSelect?.value,
      plan: getSelectedPlan(),
      tableCount: tableInput?.value,
      gameCount: gameSelect?.value,
    });
  }

  function updateLivePreview(): void {
    const name = nameInput?.value || 'The Gaming Guild';
    const slug = slugInput?.value || slugify(name);
    const country = countrySelect?.options[countrySelect.selectedIndex]?.text?.replace(/^[^\w\s]+\s*/, '') || 'Ireland';
    const city = cityInput?.value || 'Limerick';
    const type = typeSelect?.value || 'FLGS & Board Game Café';
    const tables = tableInput?.value || (getSelectedPlan() === 'community_free' ? '1' : '8');
    const games = gameSelect?.value || '150';

    if (prevVenueName) prevVenueName.textContent = name;
    if (prevTypeCity) prevTypeCity.textContent = `${city.toUpperCase()}, ${country.toUpperCase()} · ${type.toUpperCase()}`;
    if (prevVenueUrl) prevVenueUrl.textContent = `https://gametable.space/v/${slug}`;
    if (prevTablesCount) prevTablesCount.innerHTML = `🪑 ${tables}</strong> Table${tables === '1' ? '' : 's'}`;
    if (prevGamesCount) prevGamesCount.innerHTML = `📦 ${games}${games === '0' ? '' : '+'}</strong> Games`;

    saveCurrentDraft();
  }

  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const prefillSlug = params.get('slug');
    if (prefillSlug && slugInput && nameInput && !nameInput.value) {
      slugInput.value = prefillSlug;
      nameInput.value = prefillSlug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      updateLivePreview();
    }
  }

  nameInput?.addEventListener('input', () => {
    if (slugInput) {
      slugInput.value = slugify(nameInput.value);
    }
    updateLivePreview();
  });

  slugInput?.addEventListener('input', updateLivePreview);
  countrySelect?.addEventListener('change', updateLivePreview);
  typeSelect?.addEventListener('change', updateLivePreview);
  cityInput?.addEventListener('input', updateLivePreview);
  addressInput?.addEventListener('input', updateLivePreview);
  tableInput?.addEventListener('input', updateLivePreview);
  gameSelect?.addEventListener('change', updateLivePreview);

  planRadioCommunity?.addEventListener('change', () => {
    updatePlanStyles();
    updateLivePreview();
  });

  planRadioPilot?.addEventListener('change', () => {
    updatePlanStyles();
    updateLivePreview();
  });

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const errorBanner = document.getElementById('reg-error-banner');
    const errorMessage = document.getElementById('reg-error-message');
    if (errorBanner) errorBanner.style.display = 'none';

    const name = nameInput.value;
    const slug = slugInput.value || slugify(name);
    const country = countrySelect?.value || 'IE';
    const city = cityInput.value;
    const plan = getSelectedPlan();
    const address = addressInput?.value || `${city}, ${country}`;

    const submitBtn = document.getElementById('reg-submit-btn') as HTMLButtonElement;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = '⚡ Provisioning Space in Firestore DB via sneat-go API...';
    }

    // 1. Provision via sneat-go API (POST /v0/spaces/create_space) with Authenticated Sneat Context
    const apiResult = await provisionVenueToFirestoreDb({
      name,
      slug,
      requestId: ensureRegistrationRequestId(),
      country,
      city,
      address,
      type: typeSelect.value,
      plan,
      tableCount: tableInput.value,
      gameCount: gameSelect.value,
    });

    if (!apiResult.success) {
      if (errorBanner && errorMessage) {
        errorBanner.style.display = 'block';
        errorMessage.textContent =
          apiResult.error || 'We could not register your venue. Please try again.';
      }
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Save & Provision Venue Space in Firestore →';
      }
      return;
    }

    // 2. Register into in-memory active registry for immediate UI routing
    const venueRecord = createVenueRecordFromRegistration({
      name,
      slug,
      country,
      city,
      address,
      type: typeSelect.value,
      plan,
      tableCount: tableInput.value,
      gameCount: gameSelect.value,
    });
    registerVenue(venueRecord);
    clearFormDraft();

    const contentGrid = document.getElementById('register-content-grid');
    const successView = document.getElementById('register-success-view');
    const successVenueTitle = document.getElementById('success-venue-title');
    const successPortalLink = document.getElementById('success-portal-link') as HTMLAnchorElement;
    const successQrLink = document.getElementById('success-qr-link') as HTMLAnchorElement;
    const successPrintLink = document.getElementById('success-print-link') as HTMLAnchorElement;
    const successAnnouncement = document.getElementById('success-announcement-text');
    const successFirestorePath = document.getElementById('success-firestore-path');
    const successFirestoreLink = document.getElementById('success-firestore-link') as HTMLAnchorElement;

    if (contentGrid) contentGrid.style.display = 'none';
    if (successView) successView.style.display = 'block';

    if (successVenueTitle) successVenueTitle.textContent = `${name} is Live!`;
    if (successPortalLink) successPortalLink.href = `/v/${slug}`;
    if (successQrLink) successQrLink.href = `/v/${slug}/t/t1`;
    if (successPrintLink) successPrintLink.href = `/v/${slug}/print-tables`;
    if (successFirestorePath) successFirestorePath.textContent = `/spaces/${apiResult.spaceId}`;
    if (successFirestoreLink) successFirestoreLink.href = apiResult.firestoreViewerUrl || getFirestoreViewerUrl(apiResult.spaceId);

    // A paid plan still has to be paid for. Send them straight on to the
    // billing step rather than leaving it to be discovered later — they can
    // still choose to set up first and pay later once there.
    if (plan !== 'community_free') {
      const subscribeLink = document.getElementById('success-subscribe-link') as HTMLAnchorElement | null;
      if (subscribeLink) {
        subscribeLink.href = `/register/subscribe?venue=${encodeURIComponent(slug)}`;
        subscribeLink.hidden = false;
      }
    }

    if (successAnnouncement) {
      successAnnouncement.textContent = `🎲 *${name}* is now live on GameTable.space!\n\n📍 ${city}\n🪑 Check live tables & digital companion: https://gametable.space/v/${slug}`;
    }

    window.scrollTo(0, 0);
  });
}
