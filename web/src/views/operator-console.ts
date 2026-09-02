// Full Ionic-Style Operator & Venue Member App for GameTable.space
// Modeled after sneat-apps (Ionic/Angular standalone components architecture)
// Filtered strictly to spaces of spaceType: 'gametable'
// Requires Sneat Authentication to access Dashboard
// Route: /operator, /app, /dashboard, or /space/:spaceId

import { Table, GameItem, GamingEvent, CompetitionItem } from '../data.ts';
import { exportToTRF } from '../contracts/competios.ts';
import {
  renderLocalFloorPlanPreviewHtml,
  storedPlanPanelAction,
  type StoredPlanRead,
} from './floor-plan-preview.ts';
import { FloorPlanUnreadableError, fetchVenueFloorPlan } from '../api/floor-plan-api.ts';
import { resolveVenueSpaceId } from '../venue-space.ts';
import { formatWhatsAppShareText, formatDiscordShareMarkdown } from '../contracts/dispatch.ts';
import {
  getAllVenues,
  getVenueBySlug,
  getVenueTables,
  saveVenueTables,
  addVenueTable,
  archiveVenueTable,
  restoreVenueTable,
  updateVenueTable,
  getVenueGames,
  getVenueCompetitions,
} from '../venue-registry.ts';
import {
  connectTelegramBotViaApi,
  getTelegramBotStatusViaApi,
  disconnectTelegramBotViaApi,
  getStoredTelegramBotStatus,
} from '../api/sneat-api.ts';
import {
  THE_GATHERING_REAL_SCHEDULE,
  getCachedRealSpace,
  provisionRealVenueSpace,
  readBackRealVenueSpace,
  publishGatheringSchedule,
  getCachedRealHappenings,
  getCachedTogetheredSpotId,
  setCachedTogetheredSpotId,
} from '../real-venue-state.ts';
import { publicNightChoices } from '../togethered-link.ts';
import { renderSubscriptionBannerHtml, confirmEditWhilstUnpaid } from '../components/subscription-banner.ts';
import type { VenueSubscription } from '../subscription.ts';
import {
  getSneatAuthUser,
  isSneatAuthenticated,
  logoutSneatUser,
  renderSneatLoginView,
  attachSneatLoginEvents,
} from '../auth.ts';

/** The Tables-tab container the stored-plan render swaps into. */
const FLOOR_PLAN_PANEL_ID = 'floor-plan-panel';

export interface SpaceItem {
  id: string;
  name: string;
  city: string;
  slug: string;
  spaceType: 'gametable' | 'family' | 'work' | 'personal' | 'club';
  address: string;
  tablesCount: number;
  gamesCount: number;
  tagline: string;
  activeEventsCount: number;
  isRegistered?: boolean;
}

// Non-gaming spaces in user account to test/verify spaceType filtering
export const NON_GAMING_USER_SPACES: SpaceItem[] = [
  {
    id: 'space-family-home',
    name: 'Murphy Family Home',
    city: 'Limerick',
    slug: 'murphy-family',
    spaceType: 'family',
    address: 'Castletroy, Limerick',
    tablesCount: 0,
    gamesCount: 0,
    tagline: 'Family Space',
    activeEventsCount: 0,
  },
  {
    id: 'space-work-dev',
    name: 'Acme Software Team',
    city: 'Dublin',
    slug: 'acme-team',
    spaceType: 'work',
    address: 'Grand Canal Dock, Dublin',
    tablesCount: 0,
    gamesCount: 0,
    tagline: 'Engineering Team Space',
    activeEventsCount: 0,
  },
  {
    id: 'space-personal-notes',
    name: 'Personal Space',
    city: 'Private',
    slug: 'my-personal',
    spaceType: 'personal',
    address: 'Private',
    tablesCount: 0,
    gamesCount: 0,
    tagline: 'Personal Planner',
    activeEventsCount: 0,
  },
];

// In-memory state for active space & mutable tables/events/games
let currentSpaceId = 'space-gathering-limerick';
let currentActiveTab = 'overview';
let timerIntervalId: number | undefined;

export function getGametableSpaces(): SpaceItem[] {
  const venues = getAllVenues();
  const venueSpaces: SpaceItem[] = venues.map((v) => ({
    id: v.spaceId,
    name: v.name,
    city: v.city,
    slug: v.slug,
    spaceType: 'gametable',
    address: v.address,
    tablesCount: v.tableCount,
    gamesCount: v.gameCount,
    tagline: v.tagline,
    activeEventsCount: v.happenings.length,
    isRegistered: v.isRegistered,
  }));

  const allSpaces = [...venueSpaces, ...NON_GAMING_USER_SPACES];
  // CRITICAL RULE: Strictly filter spaces by spaceType === 'gametable'
  return allSpaces.filter((s) => s.spaceType === 'gametable');
}

export function setActiveSpace(spaceIdOrSlug: string): void {
  const venues = getAllVenues();
  const found = venues.find(
    (v) => v.spaceId === spaceIdOrSlug || v.slug.toLowerCase() === spaceIdOrSlug.toLowerCase()
  );
  if (found) {
    currentSpaceId = found.spaceId;
  } else {
    currentSpaceId = spaceIdOrSlug;
  }
}

export function setActiveTab(tabId: string): void {
  currentActiveTab = tabId || 'overview';
}

export function getActiveSpace(): SpaceItem {
  const spaces = getGametableSpaces();
  const current = spaces.find((s) => s.id === currentSpaceId || s.slug === currentSpaceId);
  return (
    current ||
    spaces[0] || {
      id: 'space-gathering-limerick',
      name: 'The Gathering',
      city: 'Limerick',
      slug: 'the-gathering',
      spaceType: 'gametable',
      address: '13 Thomas St, Limerick',
      tablesCount: 8,
      gamesCount: 250,
      tagline: "Ireland's Longest Running Organised Play & Games Club",
      activeEventsCount: 6,
    }
  );
}

function formatRemainingTime(untilStr?: string): string {
  if (!untilStr) return '⏳ Active Session';
  const diffMs = new Date(untilStr).getTime() - Date.now();
  if (diffMs <= 0) return '⚠️ Time Expired';
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  const mins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
  const secs = Math.floor((diffMs % (1000 * 60)) / 1000);
  if (hours > 0) {
    return `⏳ ${hours}h ${mins}m ${secs}s left`;
  }
  return `⏳ ${mins}m ${secs}s left`;
}

function formatTimeOnly(untilStr?: string): string {
  if (!untilStr) return '';
  try {
    const d = new Date(untilStr);
    if (!isNaN(d.getTime())) {
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return untilStr;
  } catch {
    return untilStr;
  }
}

function getNowTimePlusHours(hours = 2): string {
  const d = new Date(Date.now() + Math.round(hours * 60 * 60 * 1000));
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function startSessionCountdownTimerTicker(): void {
  if (typeof window === 'undefined') return;
  if (timerIntervalId) {
    clearInterval(timerIntervalId);
  }
  const tick = () => {
    const pills = document.querySelectorAll<HTMLElement>('.session-timer-pill');
    pills.forEach((pill) => {
      const untilStr = pill.getAttribute('data-until');
      if (untilStr) {
        pill.textContent = formatRemainingTime(untilStr);
      }
    });
  };
  tick();
  timerIntervalId = window.setInterval(tick, 1000);
}

function getTodayDateString(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function renderOperatorConsoleView(venueSlugOrSpaceId?: string, tabId?: string): string {
  if (venueSlugOrSpaceId) {
    setActiveSpace(venueSlugOrSpaceId);
  }
  if (tabId) {
    setActiveTab(tabId);
  }

  const activeSpace = getActiveSpace();

  // Check Sneat Authentication
  if (!isSneatAuthenticated()) {
    return renderSneatLoginView(
      `/manage/venue/${activeSpace.slug}${currentActiveTab !== 'overview' ? `/${currentActiveTab}` : ''}`
    );
  }

  const authUser = getSneatAuthUser();
  const venueRecord = getVenueBySlug(activeSpace.slug);
  const gametableSpaces = getGametableSpaces();
  const hiddenNonGamingCount = NON_GAMING_USER_SPACES.length;

  // Read persisted tables from space asset repository / DB
  const tables: Table[] = getVenueTables(activeSpace.slug, false);
  const allTables: Table[] = getVenueTables(activeSpace.slug, true);
  const archivedTables: Table[] = allTables.filter((t) => t.isArchived);

  const games: GameItem[] = getVenueGames(activeSpace.slug);
  const events: GamingEvent[] = venueRecord?.happenings || [];
  const competitions: CompetitionItem[] = getVenueCompetitions(activeSpace.slug);

  const activeTablesCount = tables.filter((t) => t.status === 'in_play' || t.status === 'reserved').length;
  const totalSeats = tables.reduce((acc, t) => acc + t.capacity, 0);
  const seatedPlayers = tables.reduce((acc, t) => acc + (t.playersSeated || 0), 0);

  return `
    <div class="sneat-ionic-app" style="background: var(--bg-dark); min-height: 100vh; display: flex; flex-direction: column;">
      <!-- Ionic App Header (ion-header) -->
      <header class="ion-header ion-no-border" style="position: sticky; top: 0; z-index: 100; background: #090d16; border-bottom: 1px solid var(--border-active); box-shadow: 0 4px 20px rgba(0,0,0,0.4);">
        <div class="ion-toolbar" style="padding: 0.5rem 1.5rem; display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap;">
          
          <!-- Left: Brand & Space Selector -->
          <div style="display: flex; align-items: center; gap: 1.25rem;">
            <div style="display: flex; align-items: center; gap: 0.6rem;">
              <div class="logo-icon" style="width: 32px; height: 32px; font-size: 1rem;">🎲</div>
              <span style="font-weight: 900; font-size: 1.15rem; letter-spacing: -0.02em; color: #fff;">GameTable<span style="color: var(--accent-green);">.space</span></span>
            </div>

            <div style="height: 24px; width: 1px; background: var(--border-active);"></div>

            <!-- Space Selector (Filtered strictly to spaceType: 'gametable') -->
            <div style="position: relative;">
              <button id="space-selector-btn" class="btn btn-secondary btn-sm" style="display: flex; align-items: center; gap: 0.6rem; background: #111726; border: 1px solid var(--accent-green); padding: 0.4rem 0.85rem; border-radius: 8px;">
                <span class="glow-badge" style="font-size: 0.65rem; padding: 0.15rem 0.45rem;">gametable</span>
                <strong style="color: #fff; font-size: 0.9rem;" id="active-space-name-label">${activeSpace.name}</strong>
                <span style="color: var(--text-dim); font-size: 0.75rem;">(${activeSpace.city})</span>
                <span style="font-size: 0.7rem; color: var(--accent-green);">▼</span>
              </button>

              <!-- Space Dropdown Modal -->
              <div id="space-dropdown-menu" style="display: none; position: absolute; top: calc(100% + 8px); left: 0; width: 340px; background: #111726; border: 1px solid var(--border-active); border-radius: 12px; box-shadow: 0 15px 35px rgba(0,0,0,0.6); z-index: 200; overflow: hidden;">
                <div style="padding: 0.75rem 1rem; background: #0c101c; border-bottom: 1px solid var(--border-subtle); display: flex; justify-content: space-between; align-items: center;">
                  <span style="font-size: 0.75rem; font-weight: 700; text-transform: uppercase; color: var(--accent-cyan); font-family: var(--font-mono);">
                    Your Gaming Venues (${gametableSpaces.length})
                  </span>
                  <span style="font-size: 0.7rem; color: var(--accent-green); font-family: var(--font-mono);">spaceType: gametable</span>
                </div>

                <div style="max-height: 240px; overflow-y: auto;">
                  ${gametableSpaces
                    .map(
                      (space) => `
                    <div class="space-select-option" data-space-id="${space.id}" data-space-slug="${space.slug}" style="padding: 0.75rem 1rem; border-bottom: 1px solid rgba(255,255,255,0.05); cursor: pointer; display: flex; justify-content: space-between; align-items: center; background: ${space.id === activeSpace.id ? 'rgba(16, 185, 129, 0.1)' : 'transparent'};">
                      <div>
                        <div style="font-weight: 700; font-size: 0.9rem; color: ${space.id === activeSpace.id ? 'var(--accent-green)' : '#fff'};">${space.name}</div>
                        <div style="font-size: 0.75rem; color: var(--text-dim);">📍 ${space.city} · 🪑 ${space.tablesCount} Tables</div>
                      </div>
                      ${space.id === activeSpace.id ? '<span style="color: var(--accent-green); font-weight: 800;">✓</span>' : ''}
                    </div>
                  `
                    )
                    .join('')}
                </div>

                <div style="padding: 0.75rem 1rem; background: #090d16; border-top: 1px solid var(--border-subtle); font-size: 0.75rem; color: var(--text-dim);">
                  <div>🔒 Filtered by <code>spaceType: 'gametable'</code></div>
                  <div style="color: #64748b; font-size: 0.7rem; margin-top: 0.2rem;">(${hiddenNonGamingCount} non-gaming spaces hidden: Family, Work, Personal)</div>
                  <a href="/app/register" class="btn btn-primary btn-sm" style="width: 100%; margin-top: 0.6rem; text-align: center; justify-content: center; font-size: 0.75rem;">
                    + Register Another Venue Space
                  </a>
                </div>
              </div>
            </div>
          </div>

          <!-- Right: App Actions & Authenticated Member Profile -->
          <div style="display: flex; align-items: center; gap: 0.75rem;">
            <a href="/venue/${activeSpace.slug}" target="_blank" class="btn btn-secondary btn-sm" style="font-size: 0.8rem; display: flex; align-items: center; gap: 0.4rem;">
              <span>🌐 Public Portal</span>
            </a>
            <div style="background: rgba(30, 41, 59, 0.6); padding: 0.35rem 0.75rem; border-radius: 9999px; border: 1px solid var(--border-subtle); font-size: 0.8rem; color: #cbd5e1; display: flex; align-items: center; gap: 0.4rem;">
              <span>👤</span>
              <span style="font-weight: 600;">${authUser?.displayName || 'Sneat Member'}</span>
              <span style="background: var(--accent-green); width: 6px; height: 6px; border-radius: 50%;"></span>
            </div>
            <button id="sneat-logout-btn" class="btn btn-secondary btn-sm" style="font-size: 0.75rem; color: var(--text-dim);">
              Sign Out
            </button>
          </div>
        </div>

        <!-- Ionic Segment Bar (ion-segment) & Contextual Management Actions -->
        <div style="background: #0d1322; border-top: 1px solid var(--border-subtle); padding: 0.4rem 1.5rem; display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap;">
          <div style="overflow-x: auto; display: flex; gap: 0.5rem; flex: 1;">
            <button class="ionic-tab-btn ${currentActiveTab === 'overview' ? 'active' : ''}" data-tab="overview">
              🪑 Dashboard (<span id="tab-active-table-count">${activeTablesCount}</span>/${tables.length})
            </button>
            <button class="ionic-tab-btn ${currentActiveTab === 'calendar' ? 'active' : ''}" data-tab="calendar">
              📅 Calendar (${events.length})
            </button>
            <button class="ionic-tab-btn ${currentActiveTab === 'tables' ? 'active' : ''}" data-tab="tables">
              📐 Tables (${tables.length})
            </button>
            <button class="ionic-tab-btn ${currentActiveTab === 'library' ? 'active' : ''}" data-tab="library">
              📦 Library (${games.length})
            </button>
            <button class="ionic-tab-btn ${currentActiveTab === 'tournaments' ? 'active' : ''}" data-tab="tournaments">
              🏆 Competitions (${competitions.length})
            </button>
            <button class="ionic-tab-btn ${currentActiveTab === 'settings' ? 'active' : ''}" data-tab="settings">
              ⚙️ Venue Settings
            </button>
          </div>

          <!-- Contextual Action Buttons per Active Tab -->
          <div id="tab-contextual-actions">
            <!-- Tables Tab Actions -->
            <div id="actions-tab-tables" class="tab-action-group" style="display: ${currentActiveTab === 'tables' ? 'flex' : 'none'}; gap: 0.6rem; align-items: center;">
              <button id="btn-show-add-table" class="btn btn-primary btn-sm" style="font-size: 0.8rem; padding: 0.4rem 0.8rem; white-space: nowrap;">
                + Add Gaming Table
              </button>
              <a href="/manage/venue/${activeSpace.slug}/floor-plan" class="btn btn-secondary btn-sm" style="font-size: 0.8rem; padding: 0.4rem 0.8rem; white-space: nowrap;">
                📐 Floor Plan Editor
              </a>
              <a href="/venue/${activeSpace.slug}/print-tables" class="btn btn-secondary btn-sm" style="font-size: 0.8rem; padding: 0.4rem 0.8rem; white-space: nowrap;">
                🖨️ Print QR Table Stands
              </a>
            </div>

            <!-- Calendar Tab Actions -->
            <div id="actions-tab-calendar" class="tab-action-group" style="display: ${currentActiveTab === 'calendar' ? 'flex' : 'none'}; gap: 0.6rem; align-items: center;">
              <button id="btn-show-add-event" class="btn btn-primary btn-sm" style="font-size: 0.8rem; padding: 0.4rem 0.8rem; white-space: nowrap;">
                + New Event
              </button>
            </div>

            <!-- Library / Games Tab Actions -->
            <div id="actions-tab-library" class="tab-action-group" style="display: ${currentActiveTab === 'library' ? 'flex' : 'none'}; gap: 0.6rem; align-items: center;">
              <a href="/manage/venue/${activeSpace.slug}/new-game" id="btn-show-add-game" class="btn btn-primary btn-sm" style="font-size: 0.8rem; padding: 0.4rem 0.8rem; white-space: nowrap;">
                + New Game
              </a>
            </div>

            <!-- Tournaments Tab Actions -->
            <div id="actions-tab-tournaments" class="tab-action-group" style="display: ${currentActiveTab === 'tournaments' ? 'flex' : 'none'}; gap: 0.6rem; align-items: center;">
              <button id="btn-export-trf" class="btn btn-secondary btn-sm" style="font-size: 0.8rem; padding: 0.4rem 0.8rem; white-space: nowrap;">
                📄 Export TRF Report
              </button>
            </div>
          </div>
        </div>
      </header>

      <!-- Ionic Content (ion-content) -->
      <main class="ion-content" style="flex: 1; padding: 2rem 1.5rem; width: 100%;">
        ${renderSubscriptionBannerHtml({
          slug: activeSpace.slug,
          plan: venueRecord?.plan,
          subscription: venueRecord?.subscription,
        })}
        
        <!-- ==================== TAB 1: DASHBOARD & FLOORPLAN ==================== -->
        <div id="tab-content-overview" class="app-tab-panel ${currentActiveTab === 'overview' ? 'active' : ''}">
          <!-- Key Metric Summary Cards -->
          <ion-grid class="ion-no-padding" style="margin-bottom: 2rem;">
            <ion-row>
              <ion-col size="12" size-sm="6" size-lg="3">
                <ion-card class="table-ion-card" style="padding: 1.25rem;">
                  <div style="font-size: 0.8rem; color: var(--text-dim); text-transform: uppercase; font-family: var(--font-mono); font-weight: 700;">Active Tables</div>
                  <div style="font-size: 2rem; font-weight: 900; color: var(--accent-green); margin: 0.25rem 0;" id="metric-active-tables">${activeTablesCount} / ${tables.length}</div>
                  <div style="font-size: 0.75rem; color: var(--text-muted);">Occupied or Reserved</div>
                </ion-card>
              </ion-col>
              <ion-col size="12" size-sm="6" size-lg="3">
                <ion-card class="table-ion-card" style="padding: 1.25rem;">
                  <div style="font-size: 0.8rem; color: var(--text-dim); text-transform: uppercase; font-family: var(--font-mono); font-weight: 700;">Live Occupancy</div>
                  <div style="font-size: 2rem; font-weight: 900; color: #fff; margin: 0.25rem 0;" id="metric-occupancy-rate">${(seatedPlayers/totalSeats * 100).toFixed(0)}%</div>
                  <div style="font-size: 0.75rem; color: var(--accent-cyan);">${seatedPlayers} players currently seated</div>
                </ion-card>
              </ion-col>
              <ion-col size="12" size-sm="6" size-lg="3">
                <ion-card class="table-ion-card" style="padding: 1.25rem;">
                  <div style="font-size: 0.8rem; color: var(--text-dim); text-transform: uppercase; font-family: var(--font-mono); font-weight: 700;">Game Library</div>
                  <div style="font-size: 2rem; font-weight: 900; color: #fff; margin: 0.25rem 0;">${games.length}</div>
                  <div style="font-size: 0.75rem; color: var(--text-muted);">${games.filter((g) => g.availableCopies < g.copies).length} in active play</div>
                </ion-card>
              </ion-col>
              <ion-col size="12" size-sm="6" size-lg="3">
                <ion-card class="table-ion-card" style="padding: 1.25rem;">
                  <div style="font-size: 0.8rem; color: var(--text-dim); text-transform: uppercase; font-family: var(--font-mono); font-weight: 700;">Happenings This Week</div>
                  <div style="font-size: 2rem; font-weight: 900; color: var(--accent-amber); margin: 0.25rem 0;">${events.length}</div>
                  <div style="font-size: 0.75rem; color: var(--text-muted);">Weekly regular nights</div>
                </ion-card>
              </ion-col>
            </ion-row>
          </ion-grid>

          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.25rem; flex-wrap: wrap; gap: 0.5rem;">
            <h2 style="font-size: 1.25rem; font-weight: 800; color: #fff;">Live Floorplan & Active Sessions</h2>
            <div style="font-size: 0.8rem; color: var(--text-dim); display: flex; gap: 1rem; align-items: center;">
              <span>🟢 In Play: <strong>${tables.filter((t) => t.status === 'in_play').length}</strong></span>
              <span>🟡 Reserved: <strong>${tables.filter((t) => t.status === 'reserved').length}</strong></span>
              <span>⚪ Available: <strong>${tables.filter((t) => t.status === 'available').length}</strong></span>
            </div>
          </div>

          <div id="app-dashboard-tables-grid">
            ${renderDashboardTablesGridHtml(tables, activeSpace.slug)}
          </div>
        </div>

        <!-- ==================== TAB 2: HAPPENINGS & SCHEDULES ==================== -->
        <div id="tab-content-calendar" class="app-tab-panel ${currentActiveTab === 'calendar' ? 'active' : ''}">
          <!-- Add Happening Form (Hidden by default) -->
          <div id="add-event-form-container" style="display: none; background: var(--bg-card); border: 1px solid var(--accent-cyan); border-radius: 12px; padding: 1.5rem; margin-bottom: 2rem;">
            <h3 style="font-size: 1.1rem; font-weight: 800; margin-bottom: 1rem; color: #fff;">📅 Schedule New Gaming Happening</h3>
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 1rem; margin-bottom: 1.25rem;">
              <div>
                <label style="display: block; font-size: 0.8rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.3rem;">Event Title *</label>
                <input type="text" id="new-evt-title" placeholder="e.g. Warhammer 40k Club Night" style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.6rem 0.8rem; border-radius: 6px; font-size: 0.9rem;" />
              </div>
              <div>
                <label style="display: block; font-size: 0.8rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.3rem;">Day of Week / Schedule</label>
                <select id="new-evt-day" style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.6rem 0.8rem; border-radius: 6px; font-size: 0.9rem;">
                  <option value="Monday">Every Monday</option>
                  <option value="Tuesday">Every Tuesday</option>
                  <option value="Wednesday">Every Wednesday</option>
                  <option value="Thursday">Every Thursday</option>
                  <option value="Friday">Every Friday</option>
                  <option value="Saturday">Every Saturday</option>
                  <option value="Sunday">Every Sunday</option>
                </select>
              </div>
              <div>
                <label style="display: block; font-size: 0.8rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.3rem;">Time Slot</label>
                <input type="text" id="new-evt-time" placeholder="e.g. 18:00 - 22:30" value="18:30 - 22:00" style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.6rem 0.8rem; border-radius: 6px; font-size: 0.9rem;" />
              </div>
              <div>
                <label style="display: block; font-size: 0.8rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.3rem;">Game System / Category</label>
                <input type="text" id="new-evt-game" placeholder="e.g. MTG, Warhammer, Board Games" style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.6rem 0.8rem; border-radius: 6px; font-size: 0.9rem;" />
              </div>
            </div>
            <div style="display: flex; gap: 0.75rem; justify-content: flex-end;">
              <button id="cancel-add-event-btn" class="btn btn-secondary btn-sm">Cancel</button>
              <button id="save-new-event-btn" class="btn btn-primary btn-sm">Save Happening</button>
            </div>
          </div>

          <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 1rem;">
            ${events.map((evt) => `
              <div style="background: var(--bg-card); border: 1px solid var(--border-subtle); border-radius: 12px; padding: 1.25rem; display: flex; flex-direction: column; justify-content: space-between;">
                <div>
                  <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 0.5rem;">
                    <span class="glow-badge" style="font-size: 0.7rem; border-color: var(--accent-cyan); color: var(--accent-cyan);">${evt.dayOfWeek}</span>
                    <span style="font-size: 0.75rem; color: var(--text-dim); font-family: var(--font-mono);">${evt.time}</span>
                  </div>
                  <h3 style="font-size: 1.05rem; font-weight: 700; color: #fff; margin-bottom: 0.35rem;">
                    <a href="/venue/${activeSpace.slug}" style="color: #fff; text-decoration: none; transition: color 0.2s ease;" onmouseover="this.style.color='var(--accent-cyan)'" onmouseout="this.style.color='#fff'">${evt.title}</a>
                  </h3>
                  <p style="font-size: 0.8rem; color: var(--text-dim); margin-bottom: 0.75rem;">${evt.description}</p>
                </div>

                <div style="display: flex; gap: 0.5rem;">
                  <button class="btn btn-secondary btn-sm copy-wa-btn" data-title="${evt.title}" data-day="${evt.dayOfWeek}">
                    📱 WhatsApp Card
                  </button>
                  <button class="btn btn-secondary btn-sm copy-discord-btn" data-title="${evt.title}">
                    💬 Discord Post
                  </button>
                </div>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- ==================== TAB 3: TABLES & PHYSICAL ASSETS ==================== -->
        <div id="tab-content-tables" class="app-tab-panel ${currentActiveTab === 'tables' ? 'active' : ''}">
          <!-- Add Table Inline Form (Hidden by default) -->
          <div id="add-table-form-container" style="display: none; background: var(--bg-card); border: 1px solid var(--accent-cyan); border-radius: 12px; padding: 1.5rem; margin-bottom: 2rem;">
            <h3 style="font-size: 1.1rem; font-weight: 800; margin-bottom: 1rem; color: #fff;">➕ Add New Gaming Table Asset</h3>
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 1rem; margin-bottom: 1.25rem;">
              <div>
                <label style="display: block; font-size: 0.8rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.3rem;">Table Name *</label>
                <input type="text" id="new-tbl-name" placeholder="e.g. Table ${allTables.length + 1}" value="Table ${allTables.length + 1}" style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.6rem 0.8rem; border-radius: 6px; font-size: 0.9rem;" />
              </div>
              <div>
                <label style="display: block; font-size: 0.8rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.3rem;">Room / Area</label>
                <input type="text" id="new-tbl-room" placeholder="e.g. Main Hall, Mezzanine" value="Main Hall" style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.6rem 0.8rem; border-radius: 6px; font-size: 0.9rem;" />
              </div>
              <div>
                <label style="display: block; font-size: 0.8rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.3rem;">Table Type</label>
                <select id="new-tbl-type" style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.6rem 0.8rem; border-radius: 6px; font-size: 0.9rem;">
                  <option value="standard_4x4">Standard Board Game (4x4)</option>
                  <option value="wargame_6x4">Wargaming Terrain (6x4)</option>
                  <option value="rpg_round">RPG Round (5ft)</option>
                  <option value="booth_6top">Booth 6-Top</option>
                </select>
              </div>
              <div>
                <label style="display: block; font-size: 0.8rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.3rem;">Dimensions</label>
                <input type="text" id="new-tbl-dims" value="4ft x 4ft" style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.6rem 0.8rem; border-radius: 6px; font-size: 0.9rem;" />
              </div>
              <div>
                <label style="display: block; font-size: 0.8rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.3rem;">Player Capacity</label>
                <input type="number" id="new-tbl-capacity" value="4" min="1" max="20" style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.6rem 0.8rem; border-radius: 6px; font-size: 0.9rem;" />
              </div>
              <div>
                <label style="display: block; font-size: 0.8rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.3rem;">Condition</label>
                <select id="new-tbl-condition" style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.6rem 0.8rem; border-radius: 6px; font-size: 0.9rem;">
                  <option value="Mint">Mint (Like New)</option>
                  <option value="Good">Good (Minor Wear)</option>
                  <option value="Worn">Worn (Well Played)</option>
                </select>
              </div>
            </div>
            <div style="display: flex; gap: 0.6rem; justify-content: flex-end;">
              <button id="cancel-add-table-btn" class="btn btn-secondary btn-sm">Cancel</button>
              <button id="save-new-table-btn" class="btn btn-primary btn-sm">Save Table to Space Assets</button>
            </div>
          </div>

          <!-- Floor plan. Rendered from this browser's table list and labelled
               as such, then REPLACED by the venue's stored plan if
               refreshStoredFloorPlan manages to read one. The first paint never
               waits on a network call, and never claims to be the venue's real
               layout before it is. The editor behind the button is the only
               thing that writes a layout to the backend record. -->
          <div id="${FLOOR_PLAN_PANEL_ID}" data-venue-slug="${activeSpace.slug}">
            ${renderLocalFloorPlanPreviewHtml(tables, activeSpace.slug)}
          </div>

          <!-- Active Table Assets Grid -->
          <div id="table-assets-grid" style="margin-bottom: 2.5rem;">
            ${renderTableAssetsGridHtml(tables, activeSpace.slug)}
          </div>

          <!-- Archived Tables Section (if any) -->
          ${archivedTables.length > 0 ? `
            <div style="border-top: 1px solid var(--border-subtle); padding-top: 2rem;">
              <div style="display: flex; align-items: center; gap: 0.6rem; margin-bottom: 1rem;">
                <span class="glow-badge" style="background: rgba(148, 163, 184, 0.1); border-color: rgba(148, 163, 184, 0.3); color: var(--text-dim);">📦 Archived (${archivedTables.length})</span>
                <h3 style="font-size: 1.15rem; font-weight: 700; color: #cbd5e1; margin: 0;">Archived Table Assets</h3>
              </div>
              ${renderArchivedTablesListHtml(archivedTables)}
            </div>
          ` : ''}
        </div>

        <!-- ==================== TAB 4: GAME LIBRARY ==================== -->
        <div id="tab-content-library" class="app-tab-panel ${currentActiveTab === 'library' ? 'active' : ''}">
          <ion-grid class="ion-no-padding">
            <ion-row>
              ${games
                .map(
                  (g) => `
                <ion-col size="12" size-sm="6" size-lg="4" size-xl="3">
                  <ion-card class="table-ion-card" style="padding: 1.25rem;">
                    <div style="display: flex; gap: 1rem; align-items: flex-start;">
                      <img src="${g.imageUrl}" alt="${g.title}" style="width: 64px; height: 64px; object-fit: cover; border-radius: 8px; border: 1px solid var(--border-subtle);" onerror="this.src='https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?auto=format&fit=crop&w=600&q=80'" />
                      <div style="flex: 1; min-width: 0;">
                        <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.3rem;">
                          <h3 style="font-size: 1.05rem; font-weight: 700; margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                            <a href="/manage/venue/${activeSpace.slug}/game/${g.id}" style="color: #fff; text-decoration: none; transition: color 0.2s ease;" onmouseover="this.style.color='var(--accent-cyan)'" onmouseout="this.style.color='#fff'">${g.title}</a>
                          </h3>
                          <span class="status-pill ${g.availableCopies > 0 ? 'status-available' : 'status-in_play'}" style="font-size: 0.7rem; white-space: nowrap;">
                            ${g.availableCopies}/${g.copies} Ready
                          </span>
                        </div>
                        <div style="font-size: 0.75rem; color: var(--accent-cyan); margin: 0.2rem 0;">📍 Shelf: ${g.shelf} · ✨ ${g.condition}</div>
                        <div style="font-size: 0.8rem; color: var(--text-dim);">👥 ${g.minPlayers}–${g.maxPlayers}p · ⏱️ ${g.playTimeMinutes}m · 🧠 ${g.complexity}</div>
                      </div>
                    </div>
                  </ion-card>
                </ion-col>
              `
                )
                .join('')}
            </ion-row>
          </ion-grid>
        </div>

        <!-- ==================== TAB 5: COMPETITIONS & TOURNAMENTS ==================== -->
        <div id="tab-content-tournaments" class="app-tab-panel ${currentActiveTab === 'tournaments' ? 'active' : ''}">
          <ion-grid class="ion-no-padding">
            <ion-row>
              ${competitions.map((comp) => `
                <ion-col size="12" size-lg="6" size-xl="4">
                  <ion-card class="table-ion-card" style="padding: 1.5rem; height: 100%; display: flex; flex-direction: column; justify-content: space-between;">
                    <div>
                      <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem; margin-bottom: 0.75rem;">
                        <span class="glow-badge" style="font-size: 0.7rem; border-color: var(--accent-cyan); color: var(--accent-cyan);">
                          ${comp.tier || 'Sanctioned Tournament'}
                        </span>
                        <span class="status-pill ${comp.status === 'in_progress' ? 'status-available' : comp.status === 'upcoming' ? 'status-reserved' : 'status-in_play'}" style="font-size: 0.75rem; white-space: nowrap;">
                          ${comp.stage}
                        </span>
                      </div>

                      <h3 style="font-size: 1.2rem; font-weight: 800; color: #fff; margin: 0 0 0.35rem;">
                        <a href="/venue/${activeSpace.slug}" style="color: #fff; text-decoration: none; transition: color 0.2s ease;" onmouseover="this.style.color='var(--accent-cyan)'" onmouseout="this.style.color='#fff'">${comp.title}</a>
                      </h3>

                      <div style="font-size: 0.85rem; color: var(--accent-cyan); font-weight: 600; margin-bottom: 0.6rem;">
                        🎲 ${comp.gameTitle} · ${comp.format}
                      </div>

                      <p style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 1rem; line-height: 1.4;">
                        ${comp.description || ''}
                      </p>

                      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; background: rgba(15, 23, 42, 0.5); padding: 0.75rem 1rem; border-radius: 8px; border: 1px solid var(--border-subtle); font-size: 0.8rem; margin-bottom: 1rem;">
                        <div>
                          <div style="color: var(--text-dim); font-size: 0.7rem; text-transform: uppercase; font-family: var(--font-mono);">Schedule</div>
                          <div style="color: #fff; font-weight: 600; margin-top: 0.15rem;">🕒 ${comp.dateSchedule}</div>
                        </div>
                        <div>
                          <div style="color: var(--text-dim); font-size: 0.7rem; text-transform: uppercase; font-family: var(--font-mono);">Entrants</div>
                          <div style="color: var(--accent-green); font-weight: 700; margin-top: 0.15rem;">👥 ${comp.registeredPlayers}/${comp.maxPlayers} Players</div>
                        </div>
                        <div>
                          <div style="color: var(--text-dim); font-size: 0.7rem; text-transform: uppercase; font-family: var(--font-mono);">Allocated Tables</div>
                          <div style="color: #cbd5e1; font-weight: 600; margin-top: 0.15rem;">🪑 ${comp.allocatedTables}</div>
                        </div>
                        <div>
                          <div style="color: var(--text-dim); font-size: 0.7rem; text-transform: uppercase; font-family: var(--font-mono);">Prize Pool / Fee</div>
                          <div style="color: var(--accent-amber); font-weight: 600; margin-top: 0.15rem;">🏆 ${comp.prizePool || comp.entryFee || 'Free'}</div>
                        </div>
                      </div>
                    </div>

                    <div style="display: flex; gap: 0.6rem; justify-content: flex-end; align-items: center; border-top: 1px solid rgba(255,255,255,0.05); padding-top: 0.75rem;">
                      <button class="btn btn-secondary btn-sm btn-export-trf" data-comp-id="${comp.id}" style="font-size: 0.75rem;">
                        📄 Export TRF
                      </button>
                    </div>
                  </ion-card>
                </ion-col>
              `).join('')}
            </ion-row>
          </ion-grid>
        </div>

        <!-- ==================== TAB 6: VENUE SETTINGS & TELEGRAM BOT ==================== -->
        <div id="tab-content-settings" class="app-tab-panel ${currentActiveTab === 'settings' ? 'active' : ''}">
          <div style="width: 100%; display: flex; flex-direction: column; gap: 1.75rem;">
            
            <!-- 1. Standalone Telegram Venue Bot Card -->
            ${(() => {
              const storedBot = getStoredTelegramBotStatus(activeSpace.id);
              const isBotConnected = storedBot ? storedBot.connected : true;
              const botHandle = storedBot?.username ? `@${storedBot.username}` : '@TheGatheringVenueBot';
              const botMaskedToken = storedBot?.maskedToken || '81••••:AA••••9b';
              const botWebhookText = storedBot?.webhookActive ? '🟢 Verified & Synced' : '🟡 Pending Sync';

              return `
                <div style="background: var(--bg-card); border: 1px solid var(--border-active); border-radius: 16px; padding: 2rem;">
                  <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 1.25rem; flex-wrap: wrap; gap: 0.75rem;">
                    <div>
                      <div class="glow-badge" style="margin-bottom: 0.5rem; background: rgba(56, 189, 248, 0.1); border-color: rgba(56, 189, 248, 0.3); color: var(--accent-cyan);">
                        🤖 Standalone Telegram Venue Bot
                      </div>
                      <h2 style="font-size: 1.4rem; font-weight: 800; color: #fff; margin: 0;">Connect Your Venue Bot</h2>
                      <p style="font-size: 0.85rem; color: var(--text-dim); margin-top: 0.35rem; max-width: 600px;">
                        Every GameTable space connects its own branded Telegram bot (e.g. <code>@${activeSpace.name.replace(/\s+/g, '')}Bot</code>). Customers interact directly with your venue bot for table cards, 4-step /book reservations, and RSVP invites.
                      </p>
                    </div>
                    <span id="bot-status-badge" class="status-pill ${isBotConnected ? 'status-available' : 'status-closed'}">
                      ${isBotConnected ? 'Active · Connected' : 'Disconnected'}
                    </span>
                  </div>

                  <!-- Active Connected Bot Info Panel -->
                  <div id="bot-connected-panel" style="display: ${isBotConnected ? 'block' : 'none'}; background: #0c101c; border: 1px solid var(--border-subtle); border-radius: 12px; padding: 1.25rem; margin-bottom: 1.5rem;">
                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 1.25rem;">
                      <div style="min-width: 0;">
                        <div style="font-size: 0.75rem; color: var(--text-dim); text-transform: uppercase; font-family: var(--font-mono); font-weight: 700;">Bot Username</div>
                        <div style="font-weight: 700; font-size: 1.05rem; margin-top: 0.2rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                          <a id="bot-display-handle-link" href="https://t.me/${botHandle.replace('@', '')}" target="_blank" style="color: var(--accent-cyan); text-decoration: underline; text-underline-offset: 3px; display: inline-flex; align-items: center; gap: 0.3rem;">
                            <span id="bot-display-handle">${botHandle}</span>
                            <span style="font-size: 0.8rem; text-decoration: none;">↗</span>
                          </a>
                        </div>
                      </div>
                      <div style="min-width: 0;">
                        <div style="font-size: 0.75rem; color: var(--text-dim); text-transform: uppercase; font-family: var(--font-mono); font-weight: 700;">Webhook State</div>
                        <div style="font-weight: 700; font-size: 0.95rem; color: var(--accent-green); margin-top: 0.2rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" id="bot-webhook-status">${botWebhookText}</div>
                      </div>
                      <div style="min-width: 0;">
                        <div style="font-size: 0.75rem; color: var(--text-dim); text-transform: uppercase; font-family: var(--font-mono); font-weight: 700;">Encrypted Token Ref</div>
                        <div style="font-family: var(--font-mono); font-size: 0.85rem; color: var(--text-muted); margin-top: 0.2rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" id="bot-masked-token">${botMaskedToken}</div>
                      </div>
                    </div>

                    <div style="display: flex; gap: 0.75rem; margin-top: 1.25rem; flex-wrap: wrap;">
                      <a id="open-telegram-bot-link" href="https://t.me/${botHandle.replace('@', '')}" target="_blank" class="btn btn-primary btn-sm" style="display: flex; align-items: center; gap: 0.4rem; font-size: 0.85rem;">
                        <span>💬 Open Bot in Telegram</span>
                      </a>
                      <button id="disconnect-bot-btn" class="btn btn-secondary btn-sm" style="font-size: 0.85rem; color: #f87171; border-color: rgba(239,68,68,0.3);">
                        Disconnect Bot
                      </button>
                    </div>
                  </div>

                  <!-- Disconnected Bot Info Panel -->
                  <div id="bot-disconnected-panel" style="display: ${isBotConnected ? 'none' : 'block'}; background: rgba(15, 23, 42, 0.4); border: 1px dashed var(--border-active); border-radius: 12px; padding: 1.25rem; margin-bottom: 1.5rem; text-align: center;">
                    <div style="font-size: 1.5rem; margin-bottom: 0.35rem;">⚪</div>
                    <div style="font-weight: 700; color: #fff; font-size: 0.95rem;">No Telegram Bot Currently Connected</div>
                    <div style="font-size: 0.8rem; color: var(--text-dim); margin-top: 0.25rem;">
                      Connect your venue's branded Telegram bot below to enable automated table status and player /book commands.
                    </div>
                  </div>

                  <!-- Connect New / Update Bot Token Form -->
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
                    <div id="bot-connect-feedback" style="margin-top: 0.75rem; font-size: 0.85rem; display: none;"></div>
                  </div>
                </div>
              `;
            })()}

            <!-- 2. Space Tenancy Card -->
            <div style="background: var(--bg-card); border: 1px solid var(--border-subtle); border-radius: 16px; padding: 2rem;">
              <div class="glow-badge" style="margin-bottom: 1rem;">Space Tenancy Metadata</div>
              <h3 style="font-size: 1.3rem; font-weight: 800; color: #fff; margin-bottom: 1rem;">${activeSpace.name} Spaceus Config</h3>

              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; margin-bottom: 1.5rem;">
                <div>
                  <label style="display: block; font-size: 0.8rem; color: var(--text-dim); text-transform: uppercase;">Space ID (Firestore)</label>
                  <div style="font-family: var(--font-mono); font-size: 0.9rem; color: var(--accent-cyan); font-weight: 700;">/spaces/${activeSpace.id}</div>
                </div>
                <div>
                  <label style="display: block; font-size: 0.8rem; color: var(--text-dim); text-transform: uppercase;">Space Type</label>
                  <div style="font-family: var(--font-mono); font-size: 0.9rem; color: var(--accent-green); font-weight: 700;">${activeSpace.spaceType}</div>
                </div>
                <div>
                  <label style="display: block; font-size: 0.8rem; color: var(--text-dim); text-transform: uppercase;">Address & Location</label>
                  <div style="font-size: 0.9rem; color: #fff;">${activeSpace.address}</div>
                </div>
                <div>
                  <label style="display: block; font-size: 0.8rem; color: var(--text-dim); text-transform: uppercase;">Public Web Portal</label>
                  <a href="/venue/${activeSpace.slug}" target="_blank" style="color: var(--accent-green); font-size: 0.9rem;">https://gametable.space/venue/${activeSpace.slug}</a>
                </div>
              </div>
            </div>

            <!-- 3. Real Sneat Space provisioning (task-4) -->
            <div style="background: var(--bg-card); border: 1px solid var(--border-subtle); border-radius: 16px; padding: 2rem;">
              <div class="glow-badge" style="margin-bottom: 0.5rem;">Real Backend State — Spaceus</div>
              <h3 style="font-size: 1.3rem; font-weight: 800; color: #fff; margin-bottom: 0.5rem;">Provision as a real Sneat Space</h3>
              <p style="font-size: 0.85rem; color: var(--text-dim); margin-bottom: 1rem; max-width: 640px;">
                Creates this venue as a real Space in Spaceus (api.sneat.cloud, project sneat-eur3-1) instead of only living in this browser's storage. Requires you to be signed in — the create call is idempotent per signed-in user, so this is safe to run more than once.
              </p>
              ${(() => {
                const cachedSpace = getCachedRealSpace(activeSpace.slug);
                return `<div id="real-space-status" style="font-size: 0.85rem; color: ${cachedSpace ? 'var(--accent-green)' : 'var(--text-dim)'}; margin-bottom: 1rem; font-family: var(--font-mono);">${cachedSpace ? `✅ spaceId: ${cachedSpace.spaceId} (provisioned ${cachedSpace.provisionedAt})` : 'Not yet provisioned in this browser.'}</div>`;
              })()}
              <div style="display: flex; gap: 0.75rem; flex-wrap: wrap;">
                <button id="provision-real-space-btn" class="btn btn-primary btn-sm">☁️ Provision real Space</button>
                <button id="readback-real-space-btn" class="btn btn-secondary btn-sm" style="display: ${getCachedRealSpace(activeSpace.slug) ? 'inline-flex' : 'none'};">🔄 Read back from Spaceus</button>
              </div>
              <div id="real-space-feedback" style="margin-top: 0.75rem; font-size: 0.8rem; display: none;"></div>
            </div>

            <!-- 4. Real Calendarius schedule (task-5) -->
            <div style="background: var(--bg-card); border: 1px solid var(--border-subtle); border-radius: 16px; padding: 2rem;">
              <div class="glow-badge" style="margin-bottom: 0.5rem;">Real Backend State — Calendarius</div>
              <h3 style="font-size: 1.3rem; font-weight: 800; color: #fff; margin-bottom: 0.5rem;">Publish the real weekly schedule</h3>
              <p style="font-size: 0.85rem; color: var(--text-dim); margin-bottom: 1rem; max-width: 640px;">
                Publishes ${THE_GATHERING_REAL_SCHEDULE.length} recurring happenings sourced from the venue's own published schedule (gathering.ie/the-club) as real Calendarius happenings. Requires the Space to be provisioned first. Calendarius has no read/list API yet, so this button also doubles as this browser's only source of truth for "already published" — publishing again is safe (skips entries already confirmed) but a second device cannot see this state.
              </p>
              <div id="schedule-publish-list" style="display: flex; flex-direction: column; gap: 0.4rem; margin-bottom: 1rem;">
                ${THE_GATHERING_REAL_SCHEDULE.map((e) => `
                  <div class="schedule-publish-row" data-key="${e.key}" style="display: flex; justify-content: space-between; font-size: 0.8rem; color: var(--text-dim); padding: 0.3rem 0; border-bottom: 1px solid var(--border-subtle);">
                    <span>${e.title} · ${e.dayLabel} ${e.startTime}</span>
                    <span class="schedule-publish-status">${getCachedRealHappenings(activeSpace.slug).some((r) => r.key === e.key) ? '✅ Published' : '—'}</span>
                  </div>
                `).join('')}
              </div>
              <button id="publish-schedule-btn" class="btn btn-primary btn-sm">📅 Publish real schedule to Calendarius</button>
              <div id="schedule-publish-feedback" style="margin-top: 0.75rem; font-size: 0.8rem; display: none;"></div>
            </div>

            <!-- 5. ToGethered night link (task-6) -->
            <div style="background: var(--bg-card); border: 1px solid var(--border-subtle); border-radius: 16px; padding: 2rem;">
              <div class="glow-badge" style="margin-bottom: 0.5rem;">Real Backend State — ToGethered</div>
              <h3 style="font-size: 1.3rem; font-weight: 800; color: #fff; margin-bottom: 0.5rem;">ToGethered game night link</h3>
              <p style="font-size: 0.85rem; color: var(--text-dim); margin-bottom: 1rem; max-width: 640px;">
                ToGethered — not GameTable — owns RSVP. There is currently no API to create a ToGethered "spot" for this venue; a spot is only created via ToGethered's own Telegram bot. Once the venue's spot exists, paste its Spot ID below to mint the same public link the bot hands out (<code>https://togethered.app/nights/{spotID}/{date}</code>).
              </p>
              <div style="display: flex; gap: 0.75rem; flex-wrap: wrap; align-items: center;">
                <input type="text" id="togethered-spot-input" placeholder="ToGethered Spot ID (from the bot)" value="${getCachedTogetheredSpotId(activeSpace.slug) || ''}" class="form-input" style="flex: 1; min-width: 240px; background: #0c101c; border: 1px solid var(--border-active); color: #fff; padding: 0.55rem 0.9rem; border-radius: 8px; font-family: var(--font-mono); font-size: 0.85rem;" />
                <button id="save-togethered-spot-btn" class="btn btn-secondary btn-sm">Save</button>
              </div>
              <div id="togethered-link-actions" style="display: ${getCachedTogetheredSpotId(activeSpace.slug) ? 'flex' : 'none'}; gap: 0.6rem; margin-top: 1rem; flex-wrap: wrap;">
                <button id="copy-night-link-today-btn" class="btn btn-primary btn-sm">🔗 Copy tonight's link</button>
                <button id="copy-night-link-tomorrow-btn" class="btn btn-secondary btn-sm">🔗 Copy tomorrow's link</button>
              </div>
              <div id="togethered-feedback" style="margin-top: 0.75rem; font-size: 0.8rem; display: none;"></div>
            </div>
          </div>
        </div>

      </main>

      <!-- Datalist of Venue Games for autocomplete -->
      <datalist id="games-datalist">
        ${games.map((g) => `<option value="${g.title}"></option>`).join('')}
      </datalist>

      <!-- ==================== MODAL 1: OCCUPY TABLE MODAL ==================== -->
      <div id="occupy-modal-backdrop" style="display: none; position: fixed; inset: 0; background: rgba(0,0,0,0.75); z-index: 1000; align-items: center; justify-content: center; padding: 1rem;">
        <div style="background: #111726; border: 1px solid var(--accent-green); border-radius: 16px; padding: 2rem; max-width: 500px; width: 100%; box-shadow: 0 25px 60px rgba(0,0,0,0.6);">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.25rem;">
            <div>
              <span class="glow-badge" style="font-size: 0.7rem;">Check-in / Session</span>
              <h3 style="font-size: 1.3rem; font-weight: 800; color: #fff; margin: 0.2rem 0 0;" id="occupy-modal-title">Occupy Table</h3>
            </div>
            <button class="btn btn-secondary btn-sm close-modal-btn" style="padding: 0.3rem 0.6rem; font-size: 0.8rem;">✕</button>
          </div>

          <input type="hidden" id="occupy-modal-table-id" value="" />

          <div style="display: flex; flex-direction: column; gap: 1.2rem; margin-bottom: 1.5rem;">
            <div>
              <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.35rem;">Players Seated *</label>
              <input type="number" id="occupy-players-input" min="1" max="16" value="4" style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.65rem 0.9rem; border-radius: 8px; font-size: 0.95rem;" />
            </div>

            <div>
              <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.35rem;">Game in Play *</label>
              <input type="text" id="occupy-game-input" placeholder="e.g. Catan, Warhammer 40k, Wingspan" list="games-datalist" style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.65rem 0.9rem; border-radius: 8px; font-size: 0.95rem;" />
            </div>

            <div>
              <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.35rem;">Session Duration (Countdown Timer)</label>
              <div style="display: flex; gap: 0.4rem; margin-bottom: 0.6rem; flex-wrap: wrap;">
                <button type="button" class="btn btn-secondary btn-sm quick-duration-btn" data-hours="0.5">30 Mins</button>
                <button type="button" class="btn btn-secondary btn-sm quick-duration-btn" data-hours="1">1 Hour</button>
                <button type="button" class="btn btn-secondary btn-sm quick-duration-btn active" data-hours="2" style="border-color: var(--accent-green); color: var(--accent-green);">2 Hours</button>
                <button type="button" class="btn btn-secondary btn-sm quick-duration-btn" data-hours="3">3 Hours</button>
                <button type="button" class="btn btn-secondary btn-sm quick-duration-btn" data-hours="4">4 Hours</button>
              </div>
              <div style="display: flex; align-items: center; gap: 0.5rem;">
                <span style="font-size: 0.8rem; color: var(--text-dim);">Until Time:</span>
                <input type="time" id="occupy-time-input" value="${getNowTimePlusHours(2)}" style="background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.5rem 0.75rem; border-radius: 6px; font-size: 0.9rem; font-family: var(--font-mono);" />
              </div>
            </div>
          </div>

          <div style="display: flex; gap: 0.75rem; justify-content: flex-end;">
            <button class="btn btn-secondary close-modal-btn">Cancel</button>
            <button id="confirm-occupy-btn" class="btn btn-primary">Start Session & Occupy Table</button>
          </div>
        </div>
      </div>

      <!-- ==================== MODAL 2: RESERVE TABLE MODAL ==================== -->
      <div id="reserve-modal-backdrop" style="display: none; position: fixed; inset: 0; background: rgba(0,0,0,0.75); z-index: 1000; align-items: center; justify-content: center; padding: 1rem;">
        <div style="background: #111726; border: 1px solid var(--accent-amber); border-radius: 16px; padding: 2rem; max-width: 500px; width: 100%; box-shadow: 0 25px 60px rgba(0,0,0,0.6);">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.25rem;">
            <div>
              <span class="glow-badge" style="font-size: 0.7rem; border-color: var(--accent-amber); color: var(--accent-amber);">Reservation</span>
              <h3 style="font-size: 1.3rem; font-weight: 800; color: #fff; margin: 0.2rem 0 0;" id="reserve-modal-title">Reserve Table</h3>
            </div>
            <button class="btn btn-secondary btn-sm close-modal-btn" style="padding: 0.3rem 0.6rem; font-size: 0.8rem;">✕</button>
          </div>

          <input type="hidden" id="reserve-modal-table-id" value="" />

          <div style="display: flex; flex-direction: column; gap: 1.2rem; margin-bottom: 1.5rem;">
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;">
              <div>
                <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.35rem;">Date *</label>
                <input type="date" id="reserve-date-input" value="${getTodayDateString()}" style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.65rem 0.9rem; border-radius: 8px; font-size: 0.9rem; font-family: var(--font-mono);" />
              </div>
              <div>
                <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.35rem;">Time *</label>
                <input type="time" id="reserve-time-input" value="18:30" style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.65rem 0.9rem; border-radius: 8px; font-size: 0.9rem; font-family: var(--font-mono);" />
              </div>
            </div>

            <div>
              <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.35rem;">Reserved For (Group / Customer) *</label>
              <input type="text" id="reserve-name-input" placeholder="e.g. John's D&D Group, Friday Commander" style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.65rem 0.9rem; border-radius: 8px; font-size: 0.95rem;" />
            </div>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;">
              <div>
                <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.35rem;">Seats / Players</label>
                <input type="number" id="reserve-players-input" min="1" max="16" value="4" style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.65rem 0.9rem; border-radius: 8px; font-size: 0.95rem;" />
              </div>
              <div>
                <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.35rem;">Game / Notes</label>
                <input type="text" id="reserve-game-input" placeholder="e.g. Dune: Imperium" list="games-datalist" style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.65rem 0.9rem; border-radius: 8px; font-size: 0.95rem;" />
              </div>
            </div>
          </div>

          <div style="display: flex; gap: 0.75rem; justify-content: flex-end;">
            <button class="btn btn-secondary close-modal-btn">Cancel</button>
            <button id="confirm-reserve-btn" class="btn btn-primary" style="background: var(--accent-amber); border-color: var(--accent-amber); color: #000; font-weight: 700;">Confirm Reservation</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderDashboardTablesGridHtml(tables: Table[], spaceSlug: string): string {
  if (tables.length === 0) {
    return `
      <div style="padding: 3rem; text-align: center; background: var(--bg-card); border: 1px solid var(--border-subtle); border-radius: 12px; color: var(--text-muted);">
        No active tables configured. Go to the <a href="/manage/venue/${spaceSlug}/tables" style="color: var(--accent-cyan);">Tables tab</a> to add your first physical gaming table!
      </div>
    `;
  }

  return `
    <ion-grid class="ion-no-padding">
      <ion-row>
        ${tables
          .map(
            (table) => `
          <ion-col size="12" size-sm="6" size-lg="4" size-xl="3">
            <ion-card class="table-ion-card status-border-${table.status}" data-table-id="${table.id}">
              <ion-card-header>
                <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem;">
                  <div>
                    <ion-card-title>
                      <a href="/manage/venue/${spaceSlug}/table/${table.id}" style="color: #fff; text-decoration: none; transition: color 0.2s ease;" onmouseover="this.style.color='var(--accent-green)'" onmouseout="this.style.color='#fff'">${table.name}</a>
                    </ion-card-title>
                    <ion-card-subtitle>
                      ${table.room} · ${table.dimensions} · 👥 ${table.capacity}p
                    </ion-card-subtitle>
                  </div>
                  <span class="status-pill status-${table.status}">
                    ${table.status === 'in_play' ? '🟢 In Play' : table.status === 'reserved' ? '🟡 Reserved' : table.status === 'maintenance' ? '🔴 Maintenance' : '⚪ Available'}
                  </span>
                </div>
              </ion-card-header>

              <ion-card-content>
                <!-- Active Session / Reservation / Availability Box with Live Countdown Timer -->
                <div style="min-height: 52px; font-size: 0.85rem; margin-bottom: 0.85rem; background: rgba(15, 23, 42, 0.4); padding: 0.6rem 0.75rem; border-radius: 8px; border: 1px solid var(--border-subtle);">
                  ${
                    table.status === 'in_play'
                      ? `
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.25rem;">
                          <span style="font-weight: 700; color: #fff;">🎲 ${table.currentGame || 'Board Game'}</span>
                          <span style="font-size: 0.75rem; color: var(--accent-cyan); font-weight: 600;">👥 ${table.playersSeated || table.capacity} seated</span>
                        </div>
                        ${
                          table.sessionUntil
                            ? `<div style="display: flex; align-items: center; justify-content: space-between; margin-top: 0.35rem;">
                                 <span class="session-timer-pill" data-until="${table.sessionUntil}" style="font-family: var(--font-mono); font-size: 0.75rem; color: var(--accent-green); background: rgba(16, 185, 129, 0.1); padding: 0.15rem 0.45rem; border-radius: 4px; border: 1px solid rgba(16, 185, 129, 0.3);">
                                   ${formatRemainingTime(table.sessionUntil)}
                                 </span>
                                 <span style="font-size: 0.7rem; color: var(--text-dim);">until ${formatTimeOnly(table.sessionUntil)}</span>
                               </div>`
                            : `<div style="font-size: 0.75rem; color: var(--text-dim);">Ongoing open session</div>`
                        }
                      `
                      : table.status === 'reserved'
                      ? `
                        <div style="font-weight: 700; color: #fff; margin-bottom: 0.2rem;">📅 ${table.reservedFor || 'Reserved Group'}</div>
                        <div style="font-size: 0.75rem; color: var(--accent-amber);">
                          🕒 ${table.reservedDate || 'Today'} ${table.reservedTime ? `at ${table.reservedTime}` : ''} · 👥 ${table.playersSeated || table.capacity}p
                        </div>
                      `
                      : `<div style="color: var(--text-dim); font-size: 0.8rem; display: flex; align-items: center; gap: 0.4rem;">
                           <span>🟢 Ready for walk-in players or booking</span>
                         </div>`
                  }
                </div>

                <!-- Contextual Quick Operation Buttons -->
                <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
                  ${
                    table.status === 'available'
                      ? `
                        <button class="btn btn-primary btn-sm btn-open-occupy" data-table-id="${table.id}" style="flex: 1; font-size: 0.8rem; padding: 0.45rem 0.75rem;">
                          👥 Occupy
                        </button>
                        <button class="btn btn-secondary btn-sm btn-open-reserve" data-table-id="${table.id}" style="flex: 1; font-size: 0.8rem; padding: 0.45rem 0.75rem;">
                          📅 Reserve
                        </button>
                      `
                      : table.status === 'reserved'
                      ? `
                        <button class="btn btn-primary btn-sm btn-open-occupy" data-table-id="${table.id}" style="flex: 1; font-size: 0.8rem; padding: 0.45rem 0.75rem;">
                          ✅ Check In
                        </button>
                        <button class="btn btn-secondary btn-sm btn-action-free" data-table-id="${table.id}" style="font-size: 0.8rem; padding: 0.45rem 0.75rem; color: #f87171; border-color: rgba(239, 68, 68, 0.3);">
                          ❌ Cancel
                        </button>
                      `
                      : table.status === 'in_play'
                      ? `
                        <button class="btn btn-secondary btn-sm btn-action-free" data-table-id="${table.id}" style="flex: 1; font-size: 0.8rem; padding: 0.45rem 0.75rem;">
                          ⏹️ Free Table
                        </button>
                        <button class="btn btn-secondary btn-sm btn-action-extend" data-table-id="${table.id}" style="font-size: 0.8rem; padding: 0.45rem 0.75rem; color: var(--accent-cyan);">
                          ⏱️ +30m
                        </button>
                      `
                      : `
                        <button class="btn btn-secondary btn-sm btn-action-free" data-table-id="${table.id}" style="flex: 1; font-size: 0.8rem; padding: 0.45rem 0.75rem;">
                          Mark Available
                        </button>
                      `
                  }
                </div>
              </ion-card-content>
            </ion-card>
          </ion-col>
        `
          )
          .join('')}
      </ion-row>
    </ion-grid>
  `;
}

function renderTableAssetsGridHtml(tables: Table[], spaceSlug: string): string {
  if (tables.length === 0) {
    return `
      <div style="padding: 3rem; text-align: center; background: var(--bg-card); border: 1px solid var(--border-subtle); border-radius: 12px; color: var(--text-muted);">
        No tables configured yet. Click "+ Add Gaming Table" above to create your first physical table asset!
      </div>
    `;
  }

  return `
    <ion-grid class="ion-no-padding">
      <ion-row>
        ${tables
          .map(
            (t) => `
          <ion-col size="12" size-sm="6" size-lg="4" size-xl="3">
            <ion-card class="table-ion-card status-border-${t.status}" data-table-id="${t.id}">
              <ion-card-header>
                <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem;">
                  <div>
                    <ion-card-title>
                      <a href="/manage/venue/${spaceSlug}/table/${t.id}" style="color: #fff; text-decoration: none; transition: color 0.2s ease;" onmouseover="this.style.color='var(--accent-green)'" onmouseout="this.style.color='#fff'">${t.name}</a>
                    </ion-card-title>
                    <ion-card-subtitle>
                      ${t.room} · ${t.dimensions} · 👥 ${t.capacity}p · ⭐ ${t.condition}
                    </ion-card-subtitle>
                  </div>
                  <span class="status-pill status-${t.status}">
                    ${t.status === 'in_play' ? '🟢 In Play' : t.status === 'reserved' ? '🟡 Reserved' : t.status === 'maintenance' ? '🔴 Maintenance' : '⚪ Available'}
                  </span>
                </div>
              </ion-card-header>

              <ion-card-content>
                <!-- Active Session / Reservation / Availability Box with Live Countdown Timer -->
                <div style="min-height: 52px; font-size: 0.85rem; margin-bottom: 0.85rem; background: rgba(15, 23, 42, 0.4); padding: 0.6rem 0.75rem; border-radius: 8px; border: 1px solid var(--border-subtle);">
                  ${
                    t.status === 'in_play'
                      ? `
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.25rem;">
                          <span style="font-weight: 700; color: #fff;">🎲 ${t.currentGame || 'Board Game'}</span>
                          <span style="font-size: 0.75rem; color: var(--accent-cyan); font-weight: 600;">👥 ${t.playersSeated || t.capacity} seated</span>
                        </div>
                        ${
                          t.sessionUntil
                            ? `<div style="display: flex; align-items: center; justify-content: space-between; margin-top: 0.35rem; background: rgba(16, 185, 129, 0.08); border: 1px solid rgba(16, 185, 129, 0.25); border-radius: 6px; padding: 0.25rem 0.5rem;">
                                 <span class="session-timer-pill" data-until="${t.sessionUntil}" style="font-family: var(--font-mono); font-size: 0.8rem; font-weight: 700; color: var(--accent-green);">
                                   ${formatRemainingTime(t.sessionUntil)}
                                 </span>
                                 <span style="font-size: 0.72rem; color: var(--text-dim); font-family: var(--font-mono);">until ${formatTimeOnly(t.sessionUntil)}</span>
                               </div>`
                            : `<div style="font-size: 0.75rem; color: var(--text-dim);">Ongoing open session</div>`
                        }
                      `
                      : t.status === 'reserved'
                      ? `
                        <div style="font-weight: 700; color: #fff; margin-bottom: 0.2rem;">📅 ${t.reservedFor || 'Reserved Group'}</div>
                        <div style="font-size: 0.75rem; color: var(--accent-amber);">
                          🕒 ${t.reservedDate || 'Today'} ${t.reservedTime ? `at ${t.reservedTime}` : ''} · 👥 ${t.playersSeated || t.capacity}p
                        </div>
                      `
                      : `<div style="color: var(--text-dim); font-size: 0.8rem; display: flex; align-items: center; gap: 0.4rem;">
                           <span>🟢 Ready for walk-in players or booking</span>
                         </div>`
                  }
                </div>

                <!-- Contextual Quick Operation Buttons -->
                <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
                  ${
                    t.status === 'available'
                      ? `
                        <button class="btn btn-primary btn-sm btn-open-occupy" data-table-id="${t.id}" style="flex: 1; font-size: 0.8rem; padding: 0.45rem 0.75rem;">
                          👥 Occupy
                        </button>
                        <button class="btn btn-secondary btn-sm btn-open-reserve" data-table-id="${t.id}" style="flex: 1; font-size: 0.8rem; padding: 0.45rem 0.75rem;">
                          📅 Reserve
                        </button>
                      `
                      : t.status === 'reserved'
                      ? `
                        <button class="btn btn-primary btn-sm btn-open-occupy" data-table-id="${t.id}" style="flex: 1; font-size: 0.8rem; padding: 0.45rem 0.75rem;">
                          ✅ Check In
                        </button>
                        <button class="btn btn-secondary btn-sm btn-action-free" data-table-id="${t.id}" style="font-size: 0.8rem; padding: 0.45rem 0.75rem; color: #f87171; border-color: rgba(239, 68, 68, 0.3);">
                          ❌ Cancel
                        </button>
                      `
                      : t.status === 'in_play'
                      ? `
                        <button class="btn btn-secondary btn-sm btn-action-free" data-table-id="${t.id}" style="flex: 1; font-size: 0.8rem; padding: 0.45rem 0.75rem;">
                          ⏹️ Free Table
                        </button>
                        <button class="btn btn-secondary btn-sm btn-action-extend" data-table-id="${t.id}" style="font-size: 0.8rem; padding: 0.45rem 0.75rem; color: var(--accent-cyan);">
                          ⏱️ +30m
                        </button>
                      `
                      : `
                        <button class="btn btn-secondary btn-sm btn-action-free" data-table-id="${t.id}" style="flex: 1; font-size: 0.8rem; padding: 0.45rem 0.75rem;">
                          Mark Available
                        </button>
                      `
                  }
                </div>
              </ion-card-content>
            </ion-card>
          </ion-col>
        `
          )
          .join('')}
      </ion-row>
    </ion-grid>
  `;
}

function renderArchivedTablesListHtml(archivedTables: Table[]): string {
  return `
    <ion-grid class="ion-no-padding">
      <ion-row>
        ${archivedTables
          .map(
            (t) => `
          <ion-col size="12" size-sm="6" size-lg="4" size-xl="3">
            <ion-card class="table-ion-card" style="border: 1px dashed var(--border-subtle); background: rgba(15, 23, 42, 0.5);">
              <ion-card-header style="padding: 1rem 1rem 0.5rem;">
                <ion-card-title style="font-size: 1rem; color: var(--text-dim);">${t.name} (Archived)</ion-card-title>
                <ion-card-subtitle style="font-size: 0.75rem; color: var(--text-muted); font-family: var(--font-mono);">${t.room} · ${t.dimensions}</ion-card-subtitle>
              </ion-card-header>
              <ion-card-content style="padding: 0.5rem 1rem 1rem;">
                <button class="btn btn-secondary btn-sm btn-action-restore" data-table-id="${t.id}" style="width: 100%; font-size: 0.75rem; color: var(--accent-green); border-color: rgba(16, 185, 129, 0.3); justify-content: center;">
                  ♻️ Restore Table Asset
                </button>
              </ion-card-content>
            </ion-card>
          </ion-col>
        `
          )
          .join('')}
      </ion-row>
    </ion-grid>
  `;
}

/**
 * The billing facts about the space currently open, for the edit guard.
 * Re-read per call so a subscription completed in another tab is picked up.
 */
function venueForBilling(): { slug: string; plan?: string; subscription?: VenueSubscription } {
  const space = getActiveSpace();
  const record = getVenueBySlug(space.slug);
  return { slug: space.slug, plan: record?.plan, subscription: record?.subscription };
}

/**
 * Upgrades the Tables-tab floor plan from this browser's table list to the
 * venue's stored layout, if there is one this browser is allowed to read.
 *
 * Deliberately fire-and-forget and deliberately downgrade-only-on-purpose:
 *
 *  * the space id is resolved through `resolveVenueSpaceId`, never from
 *    `getActiveSpace().id` — the console hands out browser-minted
 *    `space-${slug}` values that no backend has heard of, and sending one to
 *    the API can only 404 or, worse, address a different venue;
 *  * a resolution that is not `resolved` changes nothing. "Not registered" and
 *    "could not check" are both states in which the demo preview, already
 *    labelled as browser-local, is the most truthful thing on screen;
 *  * a transport failure changes nothing either, for the reason the API module
 *    documents at length: a missing route, a CORS rejection and a dead network
 *    are the same opaque `TypeError` here. Until the floor plan routes reach a
 *    deployed backend this is the branch every operator takes, and it is
 *    correct — it says nothing it cannot support;
 *  * an UNREADABLE stored plan is the one failure that does say something,
 *    because it is the one the browser actually knows about: there is a record,
 *    and this build will not guess at it.
 */
/**
 * What the last stored-plan read said, per venue slug, for this page load.
 *
 * `attachOperatorEvents` is re-invoked from a dozen places in this file —
 * adding a table, archiving one, switching tab, switching space — and each
 * re-render paints the browser-local preview back into the panel. Without a
 * cache, every one of those actions fires `list_manageable` plus a floor-plan
 * GET, and the operator watches the panel flicker stored -> demo -> stored on
 * every table edit.
 *
 * Read once per venue per page load. The dashboard is a read-only view and the
 * editor is the live one, so a value that predates a colleague's save by a few
 * minutes is acceptable here — and the panel prints the record's own
 * `last saved` stamp, so it never claims to be more current than it is.
 */
const storedPlanReads = new Map<string, StoredPlanRead>();

export function refreshStoredFloorPlan(space: Pick<SpaceItem, 'slug' | 'name'>): Promise<void> {
  const cached = storedPlanReads.get(space.slug);
  if (cached) {
    applyStoredPlanRead(cached, space.slug);
    return Promise.resolve();
  }
  if (!floorPlanPanelFor(space.slug)) return Promise.resolve();

  return readStoredFloorPlan(space)
    .then((read) => {
      storedPlanReads.set(space.slug, read);
      applyStoredPlanRead(read, space.slug);
    })
    .catch((err: unknown) => {
      // Only genuinely unexpected failures reach here — `readStoredFloorPlan`
      // turns every KNOWN outcome into a `StoredPlanRead`. Deliberately not
      // cached and deliberately not silent: the say-nothing policy covers
      // transport failures, not programming errors, and swallowing a TypeError
      // from the renderer would leave a bug with no symptom at all.
      console.warn('[gametable] stored floor plan refresh failed unexpectedly', err);
    });
}

/** The panel, but ONLY if it is still this venue's panel. */
function floorPlanPanelFor(slug: string): HTMLElement | null {
  const found = document.getElementById(FLOOR_PLAN_PANEL_ID);
  return found && found.dataset.venueSlug === slug ? found : null;
}

/**
 * Turns a venue into one of the four honest outcomes, throwing for none of
 * them. The space id is resolved through `resolveVenueSpaceId` and never taken
 * from `getActiveSpace().id`, which hands out browser-minted `space-${slug}`
 * values no backend has heard of.
 */
function readStoredFloorPlan(space: Pick<SpaceItem, 'slug' | 'name'>): Promise<StoredPlanRead> {
  return resolveVenueSpaceId(space.slug, space.name).then((resolution) => {
    if (resolution.kind !== 'resolved') return { kind: 'unresolved' as const };
    return fetchVenueFloorPlan(resolution.spaceId).then(
      (loaded): StoredPlanRead => ({ kind: 'loaded', plan: loaded.plan, updatedAt: loaded.updatedAt }),
      (err: unknown): StoredPlanRead =>
        err instanceof FloorPlanUnreadableError
          ? { kind: 'unreadable', detail: err.detail }
          : { kind: 'unreachable' },
    );
  });
}

/**
 * Writes the decision to the DOM — and re-checks the venue before it does.
 *
 * Node existence is not the guard that matters. Every re-render creates a fresh
 * panel with the same id, so `getElementById` alone would happily let venue A's
 * in-flight answer land in venue B's panel after a space switch, labelled as
 * B's stored layout and linking to A's editor. Matching the slug stamped on the
 * node makes that race a no-op whichever request wins.
 */
function applyStoredPlanRead(read: StoredPlanRead, slug: string): void {
  const target = floorPlanPanelFor(slug);
  if (!target) return;
  const action = storedPlanPanelAction(read, slug);
  if (action.kind === 'replace') {
    target.innerHTML = action.html;
    return;
  }
  if (action.kind === 'notice' && !target.querySelector('[data-floor-plan-unreadable]')) {
    target.insertAdjacentHTML('afterbegin', action.html);
  }
}

export function attachOperatorEvents(): void {
  // If not authenticated, attach login events
  if (!isSneatAuthenticated()) {
    attachSneatLoginEvents(() => {
      const appRoot = document.getElementById('app-root');
      if (appRoot) {
        appRoot.innerHTML = renderOperatorConsoleView();
        attachOperatorEvents();
      }
    });
    return;
  }

  // Clear existing timer interval
  if (timerIntervalId) {
    window.clearInterval(timerIntervalId);
    timerIntervalId = undefined;
  }

  // Live timer tick every 5s for session countdowns
  timerIntervalId = window.setInterval(() => {
    document.querySelectorAll('.session-timer-pill').forEach((el) => {
      const untilStr = el.getAttribute('data-until');
      if (untilStr) {
        el.textContent = formatRemainingTime(untilStr);
      }
    });
  }, 5000);

  // Logout handler
  document.getElementById('sneat-logout-btn')?.addEventListener('click', () => {
    logoutSneatUser();
    const appRoot = document.getElementById('app-root');
    if (appRoot) {
      appRoot.innerHTML = renderOperatorConsoleView();
      attachOperatorEvents();
    }
  });

  // Space Selector Dropdown toggle
  const spaceSelectorBtn = document.getElementById('space-selector-btn');
  const spaceDropdownMenu = document.getElementById('space-dropdown-menu');

  spaceSelectorBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (spaceDropdownMenu) {
      spaceDropdownMenu.style.display = spaceDropdownMenu.style.display === 'none' ? 'block' : 'none';
    }
  });

  document.addEventListener('click', () => {
    if (spaceDropdownMenu) spaceDropdownMenu.style.display = 'none';
  });

  // Space switching handler
  document.querySelectorAll('.space-select-option').forEach((el) => {
    el.addEventListener('click', () => {
      const spaceId = el.getAttribute('data-space-id');
      const spaceSlug = el.getAttribute('data-space-slug') || spaceId;
      if (spaceId) {
        setActiveSpace(spaceId);
        const space = getActiveSpace();
        const tabSuffix = currentActiveTab === 'overview' ? '' : `/${currentActiveTab}`;
        const newUrl = `/manage/venue/${space.slug || spaceSlug}${tabSuffix}`;
        window.history.pushState({}, '', newUrl);

        const appRoot = document.getElementById('app-root');
        if (appRoot) {
          appRoot.innerHTML = renderOperatorConsoleView();
          attachOperatorEvents();
        }
      }
    });
  });

  // Ionic Segment Tab Switching
  document.querySelectorAll('.ionic-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.getAttribute('data-tab');
      if (tab) {
        currentActiveTab = tab;
        document.querySelectorAll('.ionic-tab-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');

        document.querySelectorAll('.app-tab-panel').forEach((p) => p.classList.remove('active'));
        const targetPanel = document.getElementById(`tab-content-${tab}`);
        if (targetPanel) targetPanel.classList.add('active');

        // Toggle contextual menu action groups per active tab
        document.querySelectorAll('.tab-action-group').forEach((g) => {
          (g as HTMLElement).style.display = 'none';
        });
        const targetActions = document.getElementById(`actions-tab-${tab}`);
        if (targetActions) {
          targetActions.style.display = 'flex';
        }

        const space = getActiveSpace();
        const tabSuffix = tab === 'overview' ? '' : `/${tab}`;
        const newUrl = `/manage/venue/${space.slug}${tabSuffix}`;
        window.history.pushState({}, '', newUrl);
      }
    });
  });

  const activeSpace = getActiveSpace();

  // Ask the backend for this venue's real layout. Nothing on screen waits for
  // it, and nothing on screen changes unless it actually arrives.
  void refreshStoredFloorPlan(activeSpace);

  // Modal Backdrop Closer
  document.querySelectorAll('.close-modal-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const occupyModal = document.getElementById('occupy-modal-backdrop');
      const reserveModal = document.getElementById('reserve-modal-backdrop');
      if (occupyModal) occupyModal.style.display = 'none';
      if (reserveModal) reserveModal.style.display = 'none';
    });
  });

  // 1. Open Occupy Modal Listener
  const setupOccupyModal = (tableId?: string) => {
    const tables = getVenueTables(activeSpace.slug, false);
    const table = tableId ? tables.find((t) => t.id === tableId) : tables.find((t) => t.status === 'available');
    if (!table) {
      alert('No available tables to occupy.');
      return;
    }

    const titleEl = document.getElementById('occupy-modal-title');
    const tableIdInput = document.getElementById('occupy-modal-table-id') as HTMLInputElement;
    const playersInput = document.getElementById('occupy-players-input') as HTMLInputElement;
    const gameInput = document.getElementById('occupy-game-input') as HTMLInputElement;
    const timeInput = document.getElementById('occupy-time-input') as HTMLInputElement;
    const modalBackdrop = document.getElementById('occupy-modal-backdrop');

    if (titleEl) titleEl.textContent = `Occupy ${table.name} (${table.room})`;
    if (tableIdInput) tableIdInput.value = table.id;
    if (playersInput) playersInput.value = String(table.playersSeated || table.capacity || 4);
    if (gameInput) gameInput.value = table.currentGame || '';
    if (timeInput) timeInput.value = getNowTimePlusHours(2);
    if (modalBackdrop) modalBackdrop.style.display = 'flex';
  };

  document.querySelectorAll('.btn-open-occupy').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const tableId = btn.getAttribute('data-table-id');
      setupOccupyModal(tableId || undefined);
    });
  });

  document.getElementById('quick-walkin-btn')?.addEventListener('click', () => {
    setupOccupyModal();
  });

  // Quick Duration Buttons inside Occupy Modal
  document.querySelectorAll('.quick-duration-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.quick-duration-btn').forEach((b) => {
        b.classList.remove('active');
        (b as HTMLElement).style.borderColor = 'var(--border-subtle)';
        (b as HTMLElement).style.color = '#cbd5e1';
      });
      btn.classList.add('active');
      (btn as HTMLElement).style.borderColor = 'var(--accent-green)';
      (btn as HTMLElement).style.color = 'var(--accent-green)';

      const hours = Number(btn.getAttribute('data-hours')) || 2;
      const timeInput = document.getElementById('occupy-time-input') as HTMLInputElement;
      if (timeInput) timeInput.value = getNowTimePlusHours(hours);
    });
  });

  // Confirm Occupy Button
  document.getElementById('confirm-occupy-btn')?.addEventListener('click', () => {
    const tableId = (document.getElementById('occupy-modal-table-id') as HTMLInputElement)?.value;
    const players = Number((document.getElementById('occupy-players-input') as HTMLInputElement)?.value) || 4;
    const game = (document.getElementById('occupy-game-input') as HTMLInputElement)?.value?.trim() || 'Board Game';
    const timeVal = (document.getElementById('occupy-time-input') as HTMLInputElement)?.value || '22:00';

    if (!tableId) return;

    // Build sessionUntil ISO timestamp
    const now = new Date();
    const [hh, mm] = timeVal.split(':').map(Number);
    const untilDate = new Date();
    untilDate.setHours(hh, mm, 0, 0);
    if (untilDate.getTime() <= now.getTime()) {
      untilDate.setDate(untilDate.getDate() + 1); // Next day if time has passed
    }

    updateVenueTable(activeSpace.slug, tableId, {
      status: 'in_play',
      currentGame: game,
      playersSeated: players,
      sessionStartedAt: new Date().toISOString(),
      sessionUntil: untilDate.toISOString(),
      reservedFor: undefined,
      reservedDate: undefined,
      reservedTime: undefined,
    });

    const modalBackdrop = document.getElementById('occupy-modal-backdrop');
    if (modalBackdrop) modalBackdrop.style.display = 'none';

    refreshAllTablesInView(activeSpace.slug);
  });

  // 2. Open Reserve Modal Listener
  document.querySelectorAll('.btn-open-reserve').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const tableId = btn.getAttribute('data-table-id');
      const tables = getVenueTables(activeSpace.slug, false);
      const table = tables.find((t) => t.id === tableId);
      if (!table) return;

      const titleEl = document.getElementById('reserve-modal-title');
      const tableIdInput = document.getElementById('reserve-modal-table-id') as HTMLInputElement;
      const dateInput = document.getElementById('reserve-date-input') as HTMLInputElement;
      const timeInput = document.getElementById('reserve-time-input') as HTMLInputElement;
      const nameInput = document.getElementById('reserve-name-input') as HTMLInputElement;
      const playersInput = document.getElementById('reserve-players-input') as HTMLInputElement;
      const gameInput = document.getElementById('reserve-game-input') as HTMLInputElement;
      const modalBackdrop = document.getElementById('reserve-modal-backdrop');

      if (titleEl) titleEl.textContent = `Reserve ${table.name} (${table.room})`;
      if (tableIdInput) tableIdInput.value = table.id;
      if (dateInput) dateInput.value = getTodayDateString();
      if (timeInput) timeInput.value = '18:30';
      if (nameInput) nameInput.value = table.reservedFor || '';
      if (playersInput) playersInput.value = String(table.capacity || 4);
      if (gameInput) gameInput.value = table.currentGame || '';
      if (modalBackdrop) modalBackdrop.style.display = 'flex';
    });
  });

  // Confirm Reserve Button
  document.getElementById('confirm-reserve-btn')?.addEventListener('click', () => {
    const tableId = (document.getElementById('reserve-modal-table-id') as HTMLInputElement)?.value;
    const dateVal = (document.getElementById('reserve-date-input') as HTMLInputElement)?.value || getTodayDateString();
    const timeVal = (document.getElementById('reserve-time-input') as HTMLInputElement)?.value || '18:30';
    const groupName = (document.getElementById('reserve-name-input') as HTMLInputElement)?.value?.trim();
    const players = Number((document.getElementById('reserve-players-input') as HTMLInputElement)?.value) || 4;
    const gameNotes = (document.getElementById('reserve-game-input') as HTMLInputElement)?.value?.trim();

    if (!tableId || !groupName) {
      alert('Please enter a group / customer name for this reservation.');
      return;
    }

    updateVenueTable(activeSpace.slug, tableId, {
      status: 'reserved',
      reservedFor: groupName,
      reservedDate: dateVal,
      reservedTime: timeVal,
      playersSeated: players,
      currentGame: gameNotes || undefined,
      sessionStartedAt: undefined,
      sessionUntil: undefined,
    });

    const modalBackdrop = document.getElementById('reserve-modal-backdrop');
    if (modalBackdrop) modalBackdrop.style.display = 'none';

    refreshAllTablesInView(activeSpace.slug);
  });

  // 3. Free Table Button
  document.querySelectorAll('.btn-action-free').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const tableId = btn.getAttribute('data-table-id');
      if (!tableId) return;

      updateVenueTable(activeSpace.slug, tableId, {
        status: 'available',
        currentGame: undefined,
        reservedFor: undefined,
        reservedDate: undefined,
        reservedTime: undefined,
        sessionStartedAt: undefined,
        sessionUntil: undefined,
        playersSeated: 0,
      });

      refreshAllTablesInView(activeSpace.slug);
    });
  });

  // 4. Extend Time Button (+30m)
  document.querySelectorAll('.btn-action-extend').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const tableId = btn.getAttribute('data-table-id');
      if (!tableId) return;

      const tables = getVenueTables(activeSpace.slug, false);
      const table = tables.find((t) => t.id === tableId);
      const currentUntil = table?.sessionUntil ? new Date(table.sessionUntil).getTime() : Date.now();
      const newUntil = new Date(Math.max(currentUntil, Date.now()) + 30 * 60 * 1000).toISOString();

      updateVenueTable(activeSpace.slug, tableId, {
        sessionUntil: newUntil,
      });

      refreshAllTablesInView(activeSpace.slug);
    });
  });

  // 5. Add Table Form Toggle & Submission
  document.getElementById('btn-show-add-table')?.addEventListener('click', () => {
    // Switch to tables tab if not already on it
    const tablesTabBtn = document.querySelector('.ionic-tab-btn[data-tab="tables"]') as HTMLElement | null;
    tablesTabBtn?.click();

    const form = document.getElementById('add-table-form-container');
    if (form) {
      form.style.display = 'block';
      form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

  document.getElementById('cancel-add-table-btn')?.addEventListener('click', () => {
    const form = document.getElementById('add-table-form-container');
    if (form) form.style.display = 'none';
  });

  document.getElementById('save-new-table-btn')?.addEventListener('click', () => {
    const nameInput = document.getElementById('new-tbl-name') as HTMLInputElement;
    const roomInput = document.getElementById('new-tbl-room') as HTMLInputElement;
    const typeSelect = document.getElementById('new-tbl-type') as HTMLSelectElement;
    const dimsInput = document.getElementById('new-tbl-dims') as HTMLInputElement;
    const capInput = document.getElementById('new-tbl-capacity') as HTMLInputElement;
    const condSelect = document.getElementById('new-tbl-condition') as HTMLSelectElement;

    if (!nameInput?.value?.trim()) {
      alert('Please enter a table name.');
      return;
    }

    // Adding capacity is a setup edit, so it gets the unpaid warning. Live
    // table operations — seating a walk-in, ending a session — deliberately
    // do not: nobody should be interrupted mid-service.
    if (!confirmEditWhilstUnpaid(venueForBilling(), `Add table "${nameInput.value.trim()}"`)) return;

    addVenueTable(activeSpace.slug, {
      name: nameInput.value.trim(),
      room: roomInput?.value?.trim() || 'Main Hall',
      type: (typeSelect?.value as Table['type']) || 'standard_4x4',
      dimensions: dimsInput?.value?.trim() || '4ft x 4ft',
      capacity: Number(capInput?.value) || 4,
      condition: (condSelect?.value as Table['condition']) || 'Mint',
    });

    const form = document.getElementById('add-table-form-container');
    if (form) form.style.display = 'none';

    // Refresh entire console view to update tab metrics
    const appRoot = document.getElementById('app-root');
    if (appRoot) {
      appRoot.innerHTML = renderOperatorConsoleView();
      attachOperatorEvents();
    }
  });

  // 6. Archive Table Button (Tab 3)
  document.querySelectorAll('.btn-action-archive').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const tableId = btn.getAttribute('data-table-id');
      if (!tableId) return;

      if (confirm('Are you sure you want to archive this table? It will be removed from the live floorplan.')) {
        archiveVenueTable(activeSpace.slug, tableId);
        const appRoot = document.getElementById('app-root');
        if (appRoot) {
          appRoot.innerHTML = renderOperatorConsoleView();
          attachOperatorEvents();
        }
      }
    });
  });

  // 7. Restore Table Button (Tab 3)
  document.querySelectorAll('.btn-action-restore').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const tableId = btn.getAttribute('data-table-id');
      if (!tableId) return;

      restoreVenueTable(activeSpace.slug, tableId);
      const appRoot = document.getElementById('app-root');
      if (appRoot) {
        appRoot.innerHTML = renderOperatorConsoleView();
        attachOperatorEvents();
      }
    });
  });

  // Reset Tables (Tab 1)
  document.getElementById('reset-tables-btn')?.addEventListener('click', () => {
    if (!confirm('Clear and reset all active table sessions to Available?')) return;
    const tables = getVenueTables(activeSpace.slug, false);
    tables.forEach((t) => {
      t.status = 'available';
      t.currentGame = undefined;
      t.reservedFor = undefined;
      t.reservedDate = undefined;
      t.reservedTime = undefined;
      t.sessionStartedAt = undefined;
      t.sessionUntil = undefined;
      t.playersSeated = 0;
    });
    saveVenueTables(activeSpace.slug, tables);
    refreshAllTablesInView(activeSpace.slug);
  });

  // Add Happening Toggle Form (Tab 2)
  document.getElementById('btn-show-add-event')?.addEventListener('click', () => {
    const calendarTabBtn = document.querySelector('.ionic-tab-btn[data-tab="calendar"]') as HTMLElement | null;
    calendarTabBtn?.click();

    const container = document.getElementById('add-event-form-container');
    if (container) {
      container.style.display = 'block';
      container.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

  document.getElementById('cancel-add-event-btn')?.addEventListener('click', () => {
    const container = document.getElementById('add-event-form-container');
    if (container) container.style.display = 'none';
  });

  document.getElementById('save-new-event-btn')?.addEventListener('click', () => {
    const titleInput = document.getElementById('new-evt-title') as HTMLInputElement | null;
    const daySelect = document.getElementById('new-evt-day') as HTMLSelectElement | null;
    const timeInput = document.getElementById('new-evt-time') as HTMLInputElement | null;
    const gameInput = document.getElementById('new-evt-game') as HTMLInputElement | null;
    const venueRecord = getVenueBySlug(activeSpace.slug);

    if (titleInput?.value?.trim() && venueRecord) {
      const day = daySelect?.value || 'Thursday';
      const time = timeInput?.value?.trim() || '18:30 – 22:00';
      const game = gameInput?.value?.trim() || 'Open Play';

      venueRecord.happenings.push({
        id: `evt-${Date.now()}`,
        spaceId: activeSpace.id,
        firestorePath: `/spaces/${activeSpace.id}/happenings/evt-${Date.now()}`,
        title: titleInput.value.trim(),
        summary: `Weekly ${game} session for players and hobbyists.`,
        genre: 'Board Games',
        category: 'Board Games',
        happeningType: 'recurring_night',
        dayOfWeek: day,
        dateOrDay: `Every ${day}`,
        time,
        entryFee: 'Free / €5.00',
        description: `Weekly ${game} night (${time}).`,
        maxSeats: 16,
        currentRsvpCount: 1,
        allocatedAssetIds: ['asset-tbl-01', 'asset-tbl-02'],
        allocatedTables: ['Table 1', 'Table 2'],
        imageUrl: 'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=600&q=80',
        status: 'scheduled',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      const container = document.getElementById('add-event-form-container');
      if (container) container.style.display = 'none';

      const appRoot = document.getElementById('app-root');
      if (appRoot) {
        appRoot.innerHTML = renderOperatorConsoleView(activeSpace.slug, 'calendar');
        attachOperatorEvents();
      }
      alert('Event successfully saved to Calendarius space!');
    } else {
      alert('Please enter an event title.');
    }
  });

  // Copy WhatsApp / Discord cards
  document.querySelectorAll('.copy-wa-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const title = btn.getAttribute('data-title') || 'Game Night';
      const text = formatWhatsAppShareText({
        venueName: getActiveSpace().name,
        eventTitle: title,
        dayAndTime: 'This week at 18:00',
        location: getActiveSpace().address,
        eventUrl: `https://gametable.space/venue/${getActiveSpace().slug}`,
        confirmedCount: 12,
        maxSeats: 24,
      });
      navigator.clipboard?.writeText(text);
      alert('WhatsApp share card copied to clipboard!');
    });
  });

  document.querySelectorAll('.copy-discord-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const title = btn.getAttribute('data-title') || 'Game Night';
      const md = formatDiscordShareMarkdown({
        venueName: getActiveSpace().name,
        eventTitle: title,
        dayAndTime: 'This week at 18:00',
        location: getActiveSpace().address,
        eventUrl: `https://gametable.space/venue/${getActiveSpace().slug}`,
        confirmedCount: 12,
        maxSeats: 24,
      });
      navigator.clipboard?.writeText(md);
      alert('Discord markdown post copied to clipboard!');
    });
  });

  // Telegram Bot Connect / Disconnect handlers (Tab 6)
  const connectBotBtn = document.getElementById('connect-bot-btn');
  const disconnectBotBtn = document.getElementById('disconnect-bot-btn');
  const botTokenInput = document.getElementById('bot-token-input') as HTMLInputElement | null;
  const feedbackEl = document.getElementById('bot-connect-feedback');

  const spaceId = getActiveSpace().id;
  getTelegramBotStatusViaApi(spaceId)
    .then((res) => {
      const statusBadge = document.getElementById('bot-status-badge');
      const handleEl = document.getElementById('bot-display-handle');
      const maskedEl = document.getElementById('bot-masked-token');
      const webhookEl = document.getElementById('bot-webhook-status');
      const linkEl = document.getElementById('open-telegram-bot-link') as HTMLAnchorElement | null;
      const connectedPanel = document.getElementById('bot-connected-panel');
      const disconnectedPanel = document.getElementById('bot-disconnected-panel');

      if (res && res.connected) {
        if (statusBadge) {
          statusBadge.textContent = 'Active · Connected';
          statusBadge.className = 'status-pill status-available';
        }
        if (connectedPanel) connectedPanel.style.display = 'block';
        if (disconnectedPanel) disconnectedPanel.style.display = 'none';
        if (handleEl) handleEl.textContent = res.username ? `@${res.username}` : `@${res.botId}`;
        const handleLinkEl = document.getElementById('bot-display-handle-link') as HTMLAnchorElement | null;
        if (handleLinkEl && (res.username || res.botId)) {
          handleLinkEl.href = `https://t.me/${String(res.username || res.botId).replace('@', '')}`;
        }
        if (maskedEl) maskedEl.textContent = res.maskedToken || 'Connected';
        if (webhookEl) webhookEl.textContent = res.webhookActive ? '🟢 Verified & Synced' : '🟡 Pending Sync';
        if (linkEl && res.username) {
          linkEl.href = `https://t.me/${res.username}`;
          linkEl.style.display = 'inline-flex';
        }
      } else {
        if (statusBadge) {
          statusBadge.textContent = 'Disconnected';
          statusBadge.className = 'status-pill status-closed';
        }
        if (connectedPanel) connectedPanel.style.display = 'none';
        if (disconnectedPanel) disconnectedPanel.style.display = 'block';
      }
    })
    .catch(() => {
      // Quietly keep default pilot state if offline
    });

  connectBotBtn?.addEventListener('click', async () => {
    const token = botTokenInput?.value?.trim();
    if (!token) {
      if (feedbackEl) {
        feedbackEl.style.display = 'block';
        feedbackEl.style.color = '#f87171';
        feedbackEl.textContent = 'Please enter a valid BotFather HTTP API token.';
      }
      return;
    }

    if (feedbackEl) {
      feedbackEl.style.display = 'block';
      feedbackEl.style.color = 'var(--accent-cyan)';
      feedbackEl.textContent = 'Validating token with Telegram API...';
    }

    try {
      const spaceId = getActiveSpace().id;
      const res = await connectTelegramBotViaApi(spaceId, token);

      const statusBadge = document.getElementById('bot-status-badge');
      if (statusBadge) {
        statusBadge.textContent = 'Active · Connected';
        statusBadge.className = 'status-pill status-available';
      }

      const connectedPanel = document.getElementById('bot-connected-panel');
      if (connectedPanel) connectedPanel.style.display = 'block';

      const disconnectedPanel = document.getElementById('bot-disconnected-panel');
      if (disconnectedPanel) disconnectedPanel.style.display = 'none';

      const handleEl = document.getElementById('bot-display-handle');
      if (handleEl) handleEl.textContent = res.username ? `@${res.username}` : `@${res.botId}`;

      const handleLinkEl = document.getElementById('bot-display-handle-link') as HTMLAnchorElement | null;
      if (handleLinkEl && (res.username || res.botId)) {
        handleLinkEl.href = `https://t.me/${String(res.username || res.botId).replace('@', '')}`;
      }

      const maskedEl = document.getElementById('bot-masked-token');
      if (maskedEl) maskedEl.textContent = res.maskedToken || 'Connected';

      const webhookEl = document.getElementById('bot-webhook-status');
      if (webhookEl) webhookEl.textContent = res.webhookActive ? '🟢 Verified & Synced' : '🟡 Pending Sync';

      const linkEl = document.getElementById('open-telegram-bot-link') as HTMLAnchorElement | null;
      if (linkEl && res.username) {
        linkEl.href = `https://t.me/${res.username}`;
        linkEl.style.display = 'inline-flex';
      }

      if (botTokenInput) botTokenInput.value = '';

      if (feedbackEl) {
        feedbackEl.style.color = 'var(--accent-green)';
        feedbackEl.textContent = `🎉 Successfully connected @${res.username}! Webhook and commands are active.`;
      }
    } catch (err) {
      if (feedbackEl) {
        feedbackEl.style.color = '#f87171';
        feedbackEl.textContent = err instanceof Error ? err.message : String(err);
      }
    }
  });

  disconnectBotBtn?.addEventListener('click', async () => {
    if (!confirm('Are you sure you want to disconnect this Telegram bot?')) return;
    try {
      const spaceId = getActiveSpace().id;
      await disconnectTelegramBotViaApi(spaceId);

      const statusBadge = document.getElementById('bot-status-badge');
      if (statusBadge) {
        statusBadge.textContent = 'Disconnected';
        statusBadge.className = 'status-pill status-closed';
      }

      const connectedPanel = document.getElementById('bot-connected-panel');
      if (connectedPanel) connectedPanel.style.display = 'none';

      const disconnectedPanel = document.getElementById('bot-disconnected-panel');
      if (disconnectedPanel) disconnectedPanel.style.display = 'block';

      if (botTokenInput) botTokenInput.value = '';

      if (feedbackEl) {
        feedbackEl.style.display = 'block';
        feedbackEl.style.color = 'var(--text-muted)';
        feedbackEl.textContent = 'Telegram bot disconnected. You can connect a new bot token below at any time.';
      }
    } catch (err) {
      alert(`Failed to disconnect: ${err instanceof Error ? err.message : String(err)}`);
    }
  });

  // Real Spaceus provisioning (task-4)
  document.getElementById('provision-real-space-btn')?.addEventListener('click', async () => {
    const slug = getActiveSpace().slug;
    const statusEl = document.getElementById('real-space-status');
    const feedbackEl = document.getElementById('real-space-feedback');
    const readbackBtn = document.getElementById('readback-real-space-btn');
    if (feedbackEl) {
      feedbackEl.style.display = 'block';
      feedbackEl.style.color = 'var(--accent-cyan)';
      feedbackEl.textContent = 'Calling create_space on api.sneat.cloud...';
    }
    try {
      const record = await provisionRealVenueSpace(slug, getActiveSpace().name);
      if (statusEl) {
        statusEl.style.color = 'var(--accent-green)';
        statusEl.textContent = `✅ spaceId: ${record.spaceId} (provisioned ${record.provisionedAt})`;
      }
      if (readbackBtn) readbackBtn.style.display = 'inline-flex';
      if (feedbackEl) {
        feedbackEl.style.color = 'var(--accent-green)';
        feedbackEl.textContent = 'Space provisioned in Spaceus.';
      }
    } catch (err) {
      if (feedbackEl) {
        feedbackEl.style.color = '#f87171';
        feedbackEl.textContent = err instanceof Error ? err.message : String(err);
      }
    }
  });

  document.getElementById('readback-real-space-btn')?.addEventListener('click', async () => {
    const slug = getActiveSpace().slug;
    const cached = getCachedRealSpace(slug);
    const feedbackEl = document.getElementById('real-space-feedback');
    if (!cached) return;
    if (feedbackEl) {
      feedbackEl.style.display = 'block';
      feedbackEl.style.color = 'var(--accent-cyan)';
      feedbackEl.textContent = 'Reading back from GET /v0/space...';
    }
    try {
      const space = await readBackRealVenueSpace(cached.spaceId);
      if (feedbackEl) {
        feedbackEl.style.color = 'var(--accent-green)';
        feedbackEl.textContent = `✅ Confirmed live in Spaceus — title: "${space?.title ?? space?.Title ?? '(unknown)'}"`;
      }
    } catch (err) {
      if (feedbackEl) {
        feedbackEl.style.color = '#f87171';
        feedbackEl.textContent = err instanceof Error ? err.message : String(err);
      }
    }
  });

  // Real Calendarius schedule publishing (task-5)
  document.getElementById('publish-schedule-btn')?.addEventListener('click', async () => {
    const slug = getActiveSpace().slug;
    const feedbackEl = document.getElementById('schedule-publish-feedback');
    const cachedSpace = getCachedRealSpace(slug);
    if (!cachedSpace) {
      if (feedbackEl) {
        feedbackEl.style.display = 'block';
        feedbackEl.style.color = '#f87171';
        feedbackEl.textContent = 'Provision the real Space first (above) before publishing happenings.';
      }
      return;
    }
    if (feedbackEl) {
      feedbackEl.style.display = 'block';
      feedbackEl.style.color = 'var(--accent-cyan)';
      feedbackEl.textContent = `Publishing ${THE_GATHERING_REAL_SCHEDULE.length} happenings via create_happening...`;
    }
    try {
      const results = await publishGatheringSchedule(slug, cachedSpace.spaceId);
      results.forEach((r) => {
        const row = document.querySelector(`.schedule-publish-row[data-key="${r.key}"] .schedule-publish-status`);
        if (row) {
          row.textContent =
            r.status === 'failed' ? `❌ ${r.error}` : r.status === 'already-published' ? '✅ Published' : '✅ Published';
        }
      });
      const failedCount = results.filter((r) => r.status === 'failed').length;
      if (feedbackEl) {
        feedbackEl.style.color = failedCount ? '#f87171' : 'var(--accent-green)';
        feedbackEl.textContent = failedCount
          ? `Published with ${failedCount} failure(s) — see rows above.`
          : `All ${results.length} happenings confirmed in Calendarius.`;
      }
    } catch (err) {
      if (feedbackEl) {
        feedbackEl.style.color = '#f87171';
        feedbackEl.textContent = err instanceof Error ? err.message : String(err);
      }
    }
  });

  // ToGethered night link (task-6)
  document.getElementById('save-togethered-spot-btn')?.addEventListener('click', () => {
    const slug = getActiveSpace().slug;
    const input = document.getElementById('togethered-spot-input') as HTMLInputElement | null;
    const actions = document.getElementById('togethered-link-actions');
    const feedbackEl = document.getElementById('togethered-feedback');
    const spotId = input?.value?.trim() || '';
    setCachedTogetheredSpotId(slug, spotId);
    if (actions) actions.style.display = spotId ? 'flex' : 'none';
    if (feedbackEl) {
      feedbackEl.style.display = 'block';
      feedbackEl.style.color = spotId ? 'var(--accent-green)' : 'var(--text-dim)';
      feedbackEl.textContent = spotId ? 'Saved in this browser.' : 'Cleared.';
    }
  });

  function copyTogetheredNightLink(when: 'today' | 'tomorrow') {
    const slug = getActiveSpace().slug;
    const spotId = getCachedTogetheredSpotId(slug);
    const feedbackEl = document.getElementById('togethered-feedback');
    if (!spotId) return;
    const choices = publicNightChoices(spotId, new Date(), 'Europe/Dublin');
    const url = when === 'today' ? choices[0].url : choices[1].url;
    navigator.clipboard?.writeText(url).then(() => {
      if (feedbackEl) {
        feedbackEl.style.display = 'block';
        feedbackEl.style.color = 'var(--accent-green)';
        feedbackEl.textContent = `Copied: ${url}`;
      }
    });
  }

  document.getElementById('copy-night-link-today-btn')?.addEventListener('click', () => copyTogetheredNightLink('today'));
  document.getElementById('copy-night-link-tomorrow-btn')?.addEventListener('click', () => copyTogetheredNightLink('tomorrow'));

  // Export TRF
  document.getElementById('btn-export-trf')?.addEventListener('click', () => {
    const trf = exportToTRF({
      tournamentId: 'rcq-standard-2026',
      spaceId: getActiveSpace().id,
      title: `${getActiveSpace().name} Premier Qualifier`,
      gameTitle: 'Magic: The Gathering Standard',
      format: 'single_elimination',
      status: 'completed',
      winnerId: 'Alexander T.',
      createdAt: '2026-08-18',
      entrants: [
        { id: 'p1', name: 'Alexander T.', score: 3.0 },
        { id: 'p2', name: 'Sean F.', score: 2.0 },
        { id: 'p3', name: 'Eoin M.', score: 1.0 },
        { id: 'p4', name: 'Cian O.', score: 0.0 },
      ],
      rounds: [],
    });

    const blob = new Blob([trf], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tournament-${getActiveSpace().slug}.trf`;
    a.click();
  });

  // Start live session countdown timer ticker for real-time second updates
  startSessionCountdownTimerTicker();
}

function refreshAllTablesInView(spaceSlug: string): void {
  const tables = getVenueTables(spaceSlug, false);

  // 1. Refresh Dashboard grid
  const dashboardGrid = document.getElementById('app-tables-grid');
  if (dashboardGrid) {
    dashboardGrid.innerHTML = renderDashboardTablesGridHtml(tables, spaceSlug);
  }

  // 2. Refresh Tables Asset grid
  const assetsGrid = document.getElementById('table-assets-grid');
  if (assetsGrid) {
    assetsGrid.innerHTML = renderTableAssetsGridHtml(tables, spaceSlug);
  }

  // 3. Update active occupancy counters
  const activeCount = tables.filter((t) => t.status === 'in_play' || t.status === 'reserved').length;
  const activeCountLabel = document.getElementById('tab-active-table-count');
  if (activeCountLabel) activeCountLabel.textContent = String(activeCount);

  const metricTables = document.getElementById('metric-active-tables');
  if (metricTables) metricTables.textContent = String(activeCount);

  const seated = tables.reduce((acc, t) => acc + (t.playersSeated || 0), 0);
  const metricSeated = document.getElementById('metric-players-seated');
  if (metricSeated) metricSeated.textContent = String(seated);

  // Reattach events for newly rendered action buttons
  attachOperatorEvents();
}
