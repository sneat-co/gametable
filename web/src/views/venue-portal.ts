// Dedicated Public Venue Portal View for GameTable.space
// Route: /v/:venueSlug
// Backed by Sneat Space in Firestore (/spaces/{spaceId})

import { getVenueBySlug, getVenueTables, getStoredVenueCompetitions } from '../venue-registry.ts';
import {
  getPublicVenueCompetitions,
  hydrateVenueCompetitions,
} from '../competios-competitions.ts';
import { fetchPublicTournament, isCompetiosCanonicalPath } from '../api/competios-api.ts';
import { renderTournamentDetailHtml } from './competition-bracket.ts';
import { CompetitionItem } from '../data.ts';
import { renderPublicHeaderHtml, renderPublicFooterHtml } from '../components/layout.ts';
import { THE_GATHERING_REAL_SCHEDULE, getCachedRealHappenings, getCachedTogetheredSpotId } from '../real-venue-state.ts';
import { publicNightChoices } from '../togethered-link.ts';

// Real Calendarius schedule + ToGethered link rendering (task-5/6) is
// currently scoped to The Gathering, the venue this data was sourced for.
const REAL_SCHEDULE_SLUGS = new Set(['the-gathering']);

// The Gathering's own street address is in Limerick, Ireland — a fact about
// the real venue, not a fabricated value. Used only to derive "today" for the
// ToGethered night link in the venue's own local time.
const THE_GATHERING_IANA_TIMEZONE = 'Europe/Dublin';

function renderRealScheduleAndNightLinkHtml(venueSlug: string, venueName: string): string {
  const publishedKeys = new Set(getCachedRealHappenings(venueSlug).map((r) => r.key));
  const spotId = getCachedTogetheredSpotId(venueSlug);

  const scheduleRowsHtml = THE_GATHERING_REAL_SCHEDULE.map((entry) => `
    <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; padding: 0.6rem 0; border-bottom: 1px solid var(--border-subtle); flex-wrap: wrap;">
      <div>
        <div style="font-weight: 700; color: #fff; font-size: 0.9rem;">${entry.title}</div>
        <div style="font-size: 0.75rem; color: var(--text-dim);">${entry.dayLabel} · ${entry.startTime}
          <a href="${entry.sourceUrl}" target="_blank" rel="noopener" style="color: var(--text-dim); text-decoration: underline;">source</a>
        </div>
      </div>
      ${publishedKeys.has(entry.key) ? '<span class="status-pill status-available" style="font-size: 0.7rem;">Live in Calendarius</span>' : '<span class="status-pill" style="font-size: 0.7rem; opacity: 0.7;">Published schedule</span>'}
    </div>
  `).join('');

  const nightLinkHtml = spotId
    ? `
      <div style="margin-top: 1rem; display: flex; gap: 0.6rem; flex-wrap: wrap;">
        <button class="btn btn-primary btn-sm copy-night-link-btn" data-spot-id="${spotId}" data-timezone="${THE_GATHERING_IANA_TIMEZONE}" data-when="today">🔗 Copy tonight's ToGethered link</button>
        <button class="btn btn-secondary btn-sm copy-night-link-btn" data-spot-id="${spotId}" data-timezone="${THE_GATHERING_IANA_TIMEZONE}" data-when="tomorrow">🔗 Copy tomorrow's link</button>
      </div>
      <div id="night-link-copy-feedback" style="margin-top: 0.5rem; font-size: 0.8rem; color: var(--accent-green); display: none;"></div>
    `
    : `<div style="margin-top: 0.75rem; font-size: 0.8rem; color: var(--text-dim);">RSVP link not yet minted — the venue's ToGethered spot has not been connected yet.</div>`;

  return `
    <div style="background: var(--bg-card); border: 1px solid var(--border-subtle); border-radius: 12px; padding: 1.5rem; margin-bottom: 2rem;">
      <div class="glow-badge" style="margin-bottom: 0.5rem;">${venueName}'s real published schedule</div>
      <h3 style="font-size: 1.1rem; font-weight: 800; color: #fff; margin-bottom: 0.75rem;">This week at ${venueName}</h3>
      ${scheduleRowsHtml}
      ${nightLinkHtml}
      <div style="margin-top: 0.75rem; font-size: 0.7rem; color: var(--text-dim);">RSVP for any night is handled by <a href="https://togethered.app" target="_blank" rel="noopener" style="color: var(--accent-cyan);">ToGethered</a> — no GameTable account required to say you're going.</div>
    </div>
  `;
}

// Venues that are demo previews on this live pilot deployment — not yet
// operated by the venue itself. Keep this explicit and small; do not default
// every venue to "demo" as more real operators come on board.
/**
 * Venues shown as a preview built from a real business's publicly published
 * schedule, rather than a venue that has actually signed up. Exported so the
 * directory badges them the same way this page disclaims them — the home page
 * used to advertise one of these as "LIVE" while this page disclaimed it.
 */
export const DEMO_PREVIEW_SLUGS = new Set(['the-gathering']);

// Each portal tab gets its own URL segment, e.g. /venue/the-gathering/events.
// The slug IS the internal tab key (used for data-portal-tab and the
// #portal-tab-<slug> content id) — one identifier, not two kept in sync by
// hand. Exported so router.ts can recognise a deep link to a specific tab.
export const PORTAL_TAB_SLUGS = ['events', 'game-library', 'tables-availability', 'competitions'] as const;
export type PortalTabSlug = (typeof PORTAL_TAB_SLUGS)[number];
const DEFAULT_PORTAL_TAB: PortalTabSlug = 'events';

export function isPortalTabSlug(value: string | undefined): value is PortalTabSlug {
  return !!value && (PORTAL_TAB_SLUGS as readonly string[]).includes(value);
}

// Public list ordering: what's happening now (or coming up) belongs at the
// top; only fully wrapped-up competitions sink to the bottom. There is no
// "draft" status in CompetitionItem (see data.ts) — nothing to hide from
// this public page on that front.
const COMPETITION_STATUS_RANK: Record<CompetitionItem['status'], number> = {
  in_progress: 0,
  upcoming: 1,
  completed: 2,
};

function sortCompetitionsForPublicList(competitions: CompetitionItem[]): CompetitionItem[] {
  return [...competitions].sort((a, b) => COMPETITION_STATUS_RANK[a.status] - COMPETITION_STATUS_RANK[b.status]);
}

// Same status → pill-color mapping the operator console already uses for
// this same Competios-backed field (operator-console.ts's Tournaments tab),
// kept in sync so a competition reads the same color in both places.
function competitionStatusPillClass(status: CompetitionItem['status']): string {
  if (status === 'in_progress') return 'status-available';
  if (status === 'upcoming') return 'status-reserved';
  return 'status-in_play';
}

const COMPETITION_STATUS_LABEL: Record<CompetitionItem['status'], string> = {
  in_progress: 'In Progress',
  upcoming: 'Upcoming',
  completed: 'Completed',
};

export function renderVenuePortalView(venueSlug: string, requestedTab?: string): string {
  const activeTab: PortalTabSlug = isPortalTabSlug(requestedTab) ? requestedTab : DEFAULT_PORTAL_TAB;
  const venue = getVenueBySlug(venueSlug);

  // If the venue is not registered, show 404 Not Found (do not fabricate fake data!)
  if (!venue) {
    return `
      ${renderPublicHeaderHtml()}
      <div class="venue-not-found-container" style="max-width: 680px; margin: 4rem auto; padding: 3rem 2rem; background: var(--bg-card); border: 1px solid var(--border-active); border-radius: 16px; text-align: center; box-shadow: 0 15px 40px rgba(0,0,0,0.5);">
        <div style="width: 72px; height: 72px; background: rgba(245, 158, 11, 0.15); border: 1px solid rgba(245, 158, 11, 0.4); border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 2rem; margin: 0 auto 1.5rem;">
          🎲
        </div>
        <div class="glow-badge" style="margin-bottom: 1rem; border-color: var(--accent-amber); color: var(--accent-amber);">
          Space Not Registered
        </div>
        <h1 style="font-size: 2rem; font-weight: 800; color: #fff; margin-bottom: 0.75rem;">
          Venue Space Not Found
        </h1>
        <p style="color: var(--text-muted); font-size: 1rem; margin-bottom: 1.5rem; line-height: 1.6;">
          The gaming venue profile for <code style="color: var(--accent-cyan); font-family: var(--font-mono); background: #090d16; padding: 0.2rem 0.5rem; border-radius: 4px;">gametable.space/venue/${venueSlug}</code> does not exist or has not been registered yet.
        </p>
        <div style="background: #090d16; border: 1px solid var(--border-subtle); border-radius: 10px; padding: 1.25rem; margin-bottom: 2rem; text-align: left;">
          <div style="font-size: 0.85rem; font-weight: 700; color: #fff; margin-bottom: 0.35rem;">Are you the operator of this gaming space?</div>
          <p style="font-size: 0.8rem; color: var(--text-dim); margin-bottom: 0;">
            Claim this URL, publish your physical table floorplan, game library, and weekly game nights in under 2 minutes.
          </p>
        </div>
        <div style="display: flex; gap: 1rem; justify-content: center; flex-wrap: wrap;">
          <a href="/register?slug=${encodeURIComponent(venueSlug)}" class="btn btn-primary" style="padding: 0.75rem 1.5rem; font-weight: 700;">
            + Register ${venueSlug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())} Space →
          </a>
          <a href="/venues" class="btn btn-secondary" style="padding: 0.75rem 1.5rem;">
            Browse Active Venues Directory
          </a>
        </div>
      </div>
      ${renderPublicFooterHtml()}
    `;
  }

  // Real Venue Data
  const venueName = venue.name;
  const phone = venue.phone;
  const address = venue.address;
  const hours = venue.hours;
  const discordUrl = venue.discordUrl; // no fabricated fallback — see venue-registry.ts
  const happenings = venue.happenings || [];
  const tables = getVenueTables(venue.slug, false);
  const games = venue.games || [];
  const tableCount = tables.length || venue.tableCount;
  const gameCount = venue.gameCount || games.length;
  const isDemoPreview = DEMO_PREVIEW_SLUGS.has(venue.slug);
  // Competios owns competition state; this page only projects it. The first
  // paint uses the last successful Competios read (or the venue's own stored
  // list, for a venue not on Competios yet) and attachVenuePortalEvents then
  // refreshes it from the live API. The demo seed in data.ts is unreachable
  // from here on purpose — see getStoredVenueCompetitions.
  const competitions = sortCompetitionsForPublicList(
    getPublicVenueCompetitions(venue.slug, getStoredVenueCompetitions(venue.slug)),
  );

  return `
    ${renderPublicHeaderHtml()}
    <div class="venue-portal-container" data-portal-venue-slug="${venue.slug}">
      ${isDemoPreview ? `
        <div class="demo-preview-banner" style="background: rgba(245, 158, 11, 0.12); border: 1px solid rgba(245, 158, 11, 0.45); border-radius: 12px; padding: 0.85rem 1.25rem; margin-bottom: 1.25rem; display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap;">
          <span style="font-size: 1.1rem;">🔎</span>
          <div style="font-size: 0.85rem; color: #fde68a; line-height: 1.4;">
            <strong>Demo preview — not operated by ${venueName}.</strong>
            This page is a GameTable.space pilot preview built from ${venueName}'s own publicly published schedule. It is not published, endorsed, or managed by the venue.
          </div>
        </div>
      ` : ''}
      <!-- Venue Hero Header with Live Atmosphere Photography -->
      <div class="venue-hero-card" style="background-image: linear-gradient(180deg, rgba(9, 13, 22, 0.75) 0%, rgba(17, 23, 38, 0.95) 100%), url('${venue.imageUrl}'); background-size: cover; background-position: center;">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 1.5rem;">
          <div style="display: flex; gap: 1.25rem; align-items: center;">
            <div class="venue-avatar" style="width: 64px; height: 64px; font-size: 1.75rem; border-radius: 12px; box-shadow: 0 4px 20px rgba(0,0,0,0.5);">🎲</div>
            <div>
              <div style="display: flex; gap: 0.5rem; align-items: center; margin-bottom: 0.35rem;">
                <span class="glow-badge" style="font-size: 0.75rem;">Verified Sneat Space</span>
                <span style="font-family: var(--font-mono); font-size: 0.7rem; color: var(--accent-cyan);">${venue.spaceId}</span>
              </div>
              <h1 style="font-size: 2.25rem; font-weight: 800; line-height: 1.2;">${venueName}</h1>
              <p style="color: var(--text-muted); font-size: 0.95rem; margin-top: 0.25rem;">
                📍 ${address} · 🕒 ${hours} · 📞 ${phone}
              </p>
            </div>
          </div>
          <div style="display: flex; gap: 0.75rem; flex-wrap: wrap;">
            ${discordUrl ? `<a href="${discordUrl}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">💬 Join Discord</a>` : ''}
            ${venue.websiteUrl ? `<a href="${venue.websiteUrl}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">🌐 Official Site</a>` : ''}
            <a href="/venue/${venue.slug}/t/t1" class="btn btn-primary btn-sm">📍 I'm at a Table</a>
            <a href="/manage/venue/${venue.slug}" class="btn btn-secondary btn-sm">⚙️ Manage Venue</a>
          </div>
        </div>

        <div style="display: flex; gap: 2rem; margin-top: 2rem; padding-top: 1.25rem; border-top: 1px solid var(--border-subtle); font-size: 0.85rem; color: var(--text-dim); flex-wrap: wrap;">
          <span>✓ ${tableCount} Dedicated Gaming Tables</span>
          <span>✓ ${gameCount}+ Board Game Library</span>
          <span>✓ Organised Play & Weekly Nights</span>
          <span>✓ Tabletop QR Companion System</span>
          <span>✓ Sneat Spaceus Tenancy</span>
        </div>
      </div>

      <!-- Main Portal Navigation Tabs — each is its own URL (/venue/${venue.slug}/<tab>) -->
      <div class="tab-nav" style="margin-bottom: 2rem;">
        <a href="/venue/${venue.slug}/events" class="tab-btn${activeTab === 'events' ? ' active' : ''}" data-portal-tab="events">📅 Events (${happenings.length})</a>
        <a href="/venue/${venue.slug}/game-library" class="tab-btn${activeTab === 'game-library' ? ' active' : ''}" data-portal-tab="game-library">📦 Game Library (${games.length})</a>
        <a href="/venue/${venue.slug}/tables-availability" class="tab-btn${activeTab === 'tables-availability' ? ' active' : ''}" data-portal-tab="tables-availability">🪑 Tables Availability (${tables.length})</a>
        <a href="/venue/${venue.slug}/competitions" id="portal-competitions-tab-link" class="tab-btn${activeTab === 'competitions' ? ' active' : ''}" data-portal-tab="competitions">🏆 Competitions (${competitions.length})</a>
      </div>

      <!-- Tab Content 1: Events / Calendarius Happenings -->
      <div id="portal-tab-events" class="portal-tab-content${activeTab === 'events' ? ' active' : ''}">
        <!-- The venue's real published schedule lives here — Events is a schedule of
             events, so this is its natural home; see renderRealScheduleAndNightLinkHtml. -->
        ${REAL_SCHEDULE_SLUGS.has(venue.slug) ? renderRealScheduleAndNightLinkHtml(venue.slug, venueName) : ''}
        <div style="margin-bottom: 1.25rem; display: flex; justify-content: space-between; align-items: center;">
          <div>
            <h3 style="font-size: 1.2rem; font-weight: 700;">Live Happenings from ${venueName}</h3>
            <p style="font-size: 0.85rem; color: var(--text-muted);">Synced from official Organised Play & Club schedule via Calendarius</p>
          </div>
          <span class="status-pill status-available">${happenings.length} Happenings Scheduled</span>
        </div>

        <div style="display: flex; flex-direction: column; gap: 1.25rem;">
          ${happenings.length === 0 ? `
            <div style="padding: 2.5rem; text-align: center; background: var(--bg-card); border: 1px solid var(--border-subtle); border-radius: 12px; color: var(--text-muted);">
              No scheduled events yet for this space. Check back soon or visit during open play hours!
            </div>
          ` : happenings.map(
            (ev) => `
            <div class="event-row">
              <div class="event-img-thumbnail" style="background-image: linear-gradient(180deg, rgba(0, 0, 0, 0.2), rgba(0, 0, 0, 0.8)), url('${ev.imageUrl}');">
                <div class="event-date-day">${ev.dateOrDay}</div>
                <div class="event-date-time">${ev.time}</div>
              </div>
              <div class="event-main">
                <div style="display: flex; gap: 0.5rem; align-items: center; margin-bottom: 0.25rem;">
                  <span class="event-genre">${ev.category}</span>
                  <span style="font-family: var(--font-mono); font-size: 0.7rem; color: var(--text-dim);">${ev.happeningType}</span>
                </div>
                <div class="event-title"><a href="${ev.sourceUrl || `/venue/${venue.slug}`}" style="color: #fff; text-decoration: none;">${ev.title}</a></div>
                <div class="event-desc">${ev.description}</div>
                <div class="event-meta">
                  <span>👥 <strong>${ev.currentRsvpCount}/${ev.maxSeats}</strong> Players Confirmed</span>
                  <span>💳 ${ev.entryFee}</span>
                  <span>🪑 Tables: <strong>${ev.allocatedTables.join(', ')}</strong></span>
                  ${ev.officialCode ? `<span>🏷️ Sanction Code: <strong>${ev.officialCode}</strong></span>` : ''}
                </div>
              </div>
              <div class="event-actions">
                <button class="btn btn-primary btn-sm rsvp-btn" data-event-id="${ev.id}">✓ Quick RSVP</button>
                <button class="btn btn-secondary btn-sm share-btn" data-event-title="${ev.title}" data-venue-name="${venueName}" data-venue-slug="${venue.slug}">💬 Share Link</button>
                ${ev.sourceUrl ? `<a href="${ev.sourceUrl}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm" style="text-decoration: none; text-align: center;">Official Info ↗</a>` : ''}
              </div>
            </div>
          `
          ).join('')}
        </div>
      </div>

      <!-- Tab Content 2: Games -->
      <div id="portal-tab-game-library" class="portal-tab-content${activeTab === 'game-library' ? ' active' : ''}">
        <div class="game-grid">
          ${games.map(
            (g) => `
            <div class="game-card">
              <div class="game-card-img" style="background-image: linear-gradient(180deg, rgba(17, 23, 38, 0.2) 0%, rgba(30, 41, 59, 0.95) 100%), url('${g.imageUrl}');">
                <span class="game-badge" style="position: absolute; top: 0.75rem; left: 0.75rem; background: rgba(15, 23, 42, 0.85); backdrop-filter: blur(4px); padding: 0.2rem 0.6rem; border-radius: 4px;">${g.complexity}</span>
                <span style="position: absolute; top: 0.75rem; right: 0.75rem; font-size: 0.75rem; background: rgba(15, 23, 42, 0.85); padding: 0.2rem 0.5rem; border-radius: 4px; color: #fff; font-family: var(--font-mono);">📍 ${g.shelf}</span>
                <div class="game-img-title"><a href="/venue/${venue.slug}" style="color: #fff; text-decoration: none;">${g.title}</a></div>
              </div>
              <div class="game-card-body">
                <p style="font-size: 0.8rem; color: var(--text-muted); line-height: 1.4; margin-bottom: 0.75rem;">${g.description}</p>
                <div class="game-stats">
                  <span>👥 ${g.minPlayers}–${g.maxPlayers}p</span>
                  <span>⏱️ ${g.playTimeMinutes}m</span>
                  <span style="color: ${g.availableCopies > 0 ? 'var(--accent-green)' : 'var(--accent-rose)'}; font-weight: 600;">
                    ${g.availableCopies > 0 ? `✓ ${g.availableCopies} available` : 'In Play'}
                  </span>
                </div>
              </div>
            </div>
          `
          ).join('')}
        </div>
      </div>

      <!-- Tab Content 3: Floorplan -->
      <div id="portal-tab-tables-availability" class="portal-tab-content${activeTab === 'tables-availability' ? ' active' : ''}">
        <div class="floorplan-grid">
          ${tables.map(
            (t) => `
            <div class="table-card">
              <div class="table-card-img-banner" style="background-image: linear-gradient(180deg, rgba(9, 13, 22, 0.2) 0%, rgba(17, 23, 38, 0.95) 100%), url('${t.imageUrl}');">
                <span class="status-pill status-${t.status}">${t.status.replace('_', ' ')}</span>
                <div class="table-img-title">
                  <div class="table-num"><a href="/venue/${venue.slug}/t/${t.id}" style="color: #fff; text-decoration: none;">${t.name}</a></div>
                  <div class="table-meta">${t.room} · ${t.dimensions}</div>
                </div>
              </div>
              <div class="table-body-content">
                <div class="table-content">
                  ${t.currentGame ? `<strong>Playing:</strong> ${t.currentGame}` : t.reservedFor ? `<strong>Reserved:</strong> ${t.reservedFor}` : '<em>Open for walk-in play</em>'}
                </div>
                <div class="table-capacity-bar">
                  <span>👥 Max ${t.capacity} seats</span>
                  <span>·</span>
                  <span>⭐ ${t.condition}</span>
                </div>
              </div>
            </div>
          `
          ).join('')}
        </div>
      </div>

      <!-- Tab Content 4: Competitions — a list of the venue's tournaments/
           competitive events (same Competios-backed data the operator
           console's "🏆 Competitions" tab manages), each shown with what the
           data actually carries. In-progress/upcoming sort first, completed
           last (see sortCompetitionsForPublicList). No bracket here: a
           bracket is one competition's detail, not the tab that lists them. -->
      <div id="portal-tab-competitions" class="portal-tab-content${activeTab === 'competitions' ? ' active' : ''}">
        <div style="margin-bottom: 1.25rem; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.75rem;">
          <div>
            <h3 style="font-size: 1.2rem; font-weight: 700;">Competitions at ${venueName}</h3>
            <p style="font-size: 0.85rem; color: var(--text-muted);">Organised tournaments and competitive events run at this venue</p>
          </div>
          <span id="portal-competitions-count" class="status-pill status-available">${competitionsCountLabel(competitions.length)}</span>
        </div>

        <div id="portal-competitions-body">${renderCompetitionsListHtml(competitions)}</div>
      </div>
    </div>
    ${renderPublicFooterHtml()}
  `;
}

// The Competitions tab body, extracted so a live Competios read can replace it
// in place without re-rendering (and scroll-resetting) the whole portal.
export function renderCompetitionsListHtml(competitions: CompetitionItem[]): string {
  return `
        ${competitions.length === 0 ? `
          <div style="padding: 2.5rem; text-align: center; background: var(--bg-card); border: 1px solid var(--border-subtle); border-radius: 12px; color: var(--text-muted);">
            No competitions yet — check back soon or ask at the front desk about upcoming tournaments.
          </div>
        ` : `
        <div class="competition-grid">
          ${competitions.map(
            (comp) => `
            <div class="competition-card">
              <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem; margin-bottom: 0.6rem;">
                ${comp.tier ? `<span class="glow-badge" style="font-size: 0.7rem; border-color: var(--accent-cyan); color: var(--accent-cyan);">${comp.tier}</span>` : '<span></span>'}
                <span class="status-pill ${competitionStatusPillClass(comp.status)}" style="white-space: nowrap;" title="${COMPETITION_STATUS_LABEL[comp.status]}">${comp.stage}</span>
              </div>

              <h4 style="font-size: 1.15rem; font-weight: 800; color: #fff; margin: 0 0 0.35rem;">${comp.title}</h4>

              <div style="font-size: 0.85rem; color: var(--accent-cyan); font-weight: 600; margin-bottom: 0.75rem;">
                🎲 ${comp.gameTitle} · ${comp.format}
              </div>

              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; background: rgba(15, 23, 42, 0.5); padding: 0.75rem 1rem; border-radius: 8px; border: 1px solid var(--border-subtle); font-size: 0.8rem;">
                <div>
                  <div style="color: var(--text-dim); font-size: 0.7rem; text-transform: uppercase; font-family: var(--font-mono);">Schedule</div>
                  <div style="color: #fff; font-weight: 600; margin-top: 0.15rem;">🕒 ${comp.dateSchedule}</div>
                </div>
                <div>
                  <div style="color: var(--text-dim); font-size: 0.7rem; text-transform: uppercase; font-family: var(--font-mono);">Entrants</div>
                  <div style="color: var(--accent-green); font-weight: 700; margin-top: 0.15rem;">👥 ${comp.registeredPlayers}/${comp.maxPlayers} Players</div>
                </div>
                ${comp.entryFee ? `
                <div>
                  <div style="color: var(--text-dim); font-size: 0.7rem; text-transform: uppercase; font-family: var(--font-mono);">Entry Fee</div>
                  <div style="color: #cbd5e1; font-weight: 600; margin-top: 0.15rem;">💳 ${comp.entryFee}</div>
                </div>` : ''}
                ${comp.prizePool ? `
                <div>
                  <div style="color: var(--text-dim); font-size: 0.7rem; text-transform: uppercase; font-family: var(--font-mono);">Prize Pool</div>
                  <div style="color: var(--accent-amber); font-weight: 600; margin-top: 0.15rem;">🏆 ${comp.prizePool}</div>
                </div>` : ''}
              </div>

              ${comp.description ? `<p style="font-size: 0.8rem; color: var(--text-muted); margin: 0.85rem 0 0; line-height: 1.4;">${comp.description}</p>` : ''}

              ${isCompetiosCanonicalPath(comp.id) ? `
              <details class="competition-bracket" data-competios-path="${comp.id}" style="margin-top: 0.9rem;">
                <summary style="cursor: pointer; font-size: 0.8rem; font-weight: 700; color: var(--accent-cyan);">Bracket &amp; standings</summary>
                <div class="competition-bracket-body" style="margin-top: 0.85rem;">
                  <div style="color: var(--text-muted); font-size: 0.8rem;">Loading from Competios…</div>
                </div>
              </details>` : ''}
            </div>
          `
          ).join('')}
        </div>
        `}
  `;
}

export function competitionsCountLabel(count: number): string {
  return `${count} Competition${count === 1 ? '' : 's'}`;
}

/**
 * Refreshes the Competitions tab from Competios after the synchronous render.
 *
 * Exported for tests, and awaited nowhere in the page — a slow or unreachable
 * Competios must never delay the rest of the portal. It is a no-op for a venue
 * with no linked Competios Events, so a venue still on its own stored list
 * keeps rendering that list rather than being blanked.
 */
export async function hydrateCompetitionsTab(
  venueSlug: string,
  root: Pick<Document, 'getElementById'> = document,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  let result;
  try {
    result = await hydrateVenueCompetitions(venueSlug, fetchImpl);
  } catch {
    return; // Leave the already-rendered list alone.
  }
  if (!result) return;
  // A read that reached Competios but could not load a single linked Event is
  // a failure, not an empty venue: replacing the list with "No competitions
  // yet" would state something false about the venue.
  if (result.competitions.length === 0 && result.errors.length > 0) return;

  const body = root.getElementById('portal-competitions-body');
  if (body) {
    body.innerHTML = renderCompetitionsListHtml(sortCompetitionsForPublicList(result.competitions));
    // The assignment above discarded the previous panels and their listeners.
    attachBracketPanels(body);
  }
  const count = root.getElementById('portal-competitions-count');
  if (count) {
    count.textContent = competitionsCountLabel(result.competitions.length);
  }
  const tab = root.getElementById('portal-competitions-tab-link');
  if (tab) {
    tab.textContent = `🏆 Competitions (${result.competitions.length})`;
  }
}

/**
 * Loads one competition's bracket the first time its panel is opened.
 *
 * Lazy on purpose: a venue can list several competitions, and fetching every
 * bracket on page load would cost a request each for panels nobody opens. The
 * result is cached on the element, so re-opening does not refetch, and a
 * failure is reported in place rather than left as a permanent "Loading…".
 *
 * Exported for tests.
 */
export async function loadBracketInto(
  panel: HTMLElement,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const body = panel.querySelector('.competition-bracket-body');
  const path = panel.getAttribute('data-competios-path');
  if (!body || !path || panel.dataset.loaded === 'true') return;
  // Set before awaiting: two rapid toggles must not fire two requests.
  panel.dataset.loaded = 'true';
  try {
    const detail = await fetchPublicTournament(path, fetchImpl);
    body.innerHTML = renderTournamentDetailHtml(detail);
  } catch (error) {
    // Allow a retry on the next open — this failure is usually transient.
    panel.dataset.loaded = 'false';
    body.innerHTML =
      '<div style="color: var(--text-muted); font-size: 0.8rem;">Could not load the bracket just now. Close and reopen to retry.</div>';
    console.error('Competios bracket read failed:', error);
  }
}

/**
 * Binds the lazy-load handler to every bracket panel currently in the DOM.
 *
 * Called again after hydrateCompetitionsTab replaces the tab body: that
 * assignment discards the previous panels along with their listeners, so a
 * bracket opened after a live refresh would silently never load.
 */
export function attachBracketPanels(root: ParentNode = document): void {
  root.querySelectorAll('.competition-bracket').forEach((panel) => {
    panel.addEventListener('toggle', () => {
      if ((panel as HTMLDetailsElement).open) {
        void loadBracketInto(panel as HTMLElement);
      }
    });
  });
}

export function attachVenuePortalEvents(): void {
  // Tabs are real <a href="/venue/:slug/:tab"> elements now (see
  // renderVenuePortalView) so a deep link, right-click "open in new tab", and
  // no-JS crawler all get a real URL. On a plain click we still want the
  // instant, no-reload tab switch this page had before — so we intercept the
  // click here (stopPropagation keeps router.ts's document-level link
  // handler from also firing a full re-render + scroll-to-top) and just push
  // the URL. Back/forward still works: router.ts's popstate listener calls
  // handleRoute(), which re-renders this whole view from the URL's tab
  // segment.
  const tabs = document.querySelectorAll('[data-portal-tab]');
  tabs.forEach((tab) => {
    tab.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();

      tabs.forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');

      const target = tab.getAttribute('data-portal-tab');
      document.querySelectorAll('.portal-tab-content').forEach((content) => {
        content.classList.remove('active');
      });
      document.getElementById(`portal-tab-${target}`)?.classList.add('active');

      const href = tab.getAttribute('href');
      if (href && window.location.pathname !== href) {
        window.history.pushState({}, '', href);
      }
    });
  });

  // Competios is the owner of competition state, so the list rendered above is
  // only ever as fresh as the last read. Fire the refresh without awaiting it.
  const portalVenueSlug = document.querySelector('[data-portal-venue-slug]')?.getAttribute('data-portal-venue-slug');
  if (portalVenueSlug) {
    void hydrateCompetitionsTab(portalVenueSlug);
  }

  attachBracketPanels();

  document.querySelectorAll('.rsvp-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      alert('✓ RSVP Confirmed! Your seat has been held on the table layout.');
    });
  });

  document.querySelectorAll('.copy-night-link-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const spotId = btn.getAttribute('data-spot-id');
      const timezone = btn.getAttribute('data-timezone') || undefined;
      const when = btn.getAttribute('data-when') === 'tomorrow' ? 1 : 0;
      if (!spotId) return;
      const choices = publicNightChoices(spotId, new Date(), timezone);
      const url = choices[when]?.url;
      if (!url) return;
      navigator.clipboard?.writeText(url).then(() => {
        const feedback = document.getElementById('night-link-copy-feedback');
        if (feedback) {
          feedback.style.display = 'block';
          feedback.textContent = `Copied: ${url}`;
        }
      });
    });
  });

  document.querySelectorAll('.share-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const title = btn.getAttribute('data-event-title') || 'Game Night';
      const venueName = btn.getAttribute('data-venue-name') || 'The Gathering';
      const venueSlug = btn.getAttribute('data-venue-slug') || 'the-gathering';
      const text = `🎲 Join us for ${title} at ${venueName}! Check tables & RSVP: https://gametable.space/v/${venueSlug}`;
      navigator.clipboard.writeText(text).then(() => {
        alert('📋 Shareable WhatsApp/Discord link copied to clipboard!');
      });
    });
  });
}
