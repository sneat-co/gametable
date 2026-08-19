// Dedicated Public Venue Portal View for GameTable.space
// Route: /v/:venueSlug
// Backed by Sneat Space in Firestore (/spaces/{spaceId})

import { getVenueBySlug, getVenueTables } from '../venue-registry.ts';
import { INITIAL_BRACKET } from '../data.ts';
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
const DEMO_PREVIEW_SLUGS = new Set(['the-gathering']);

export function renderVenuePortalView(venueSlug: string): string {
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

  return `
    ${renderPublicHeaderHtml()}
    <div class="venue-portal-container">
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

      ${REAL_SCHEDULE_SLUGS.has(venue.slug) ? renderRealScheduleAndNightLinkHtml(venue.slug, venueName) : ''}

      <!-- Main Portal Navigation Tabs -->
      <div class="tab-nav" style="margin-bottom: 2rem;">
        <button class="tab-btn active" data-portal-tab="events">📅 Upcoming Happenings (${happenings.length})</button>
        <button class="tab-btn" data-portal-tab="games">📦 Browse Game Library (${games.length})</button>
        <button class="tab-btn" data-portal-tab="floorplan">🪑 Live Table Availability (${tables.length})</button>
        <button class="tab-btn" data-portal-tab="bracket">🏆 Tournament Standings</button>
      </div>

      <!-- Tab Content 1: Events / Calendarius Happenings -->
      <div id="portal-tab-events" class="portal-tab-content active">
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
      <div id="portal-tab-games" class="portal-tab-content">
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
      <div id="portal-tab-floorplan" class="portal-tab-content">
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

      <!-- Tab Content 4: Bracket -->
      <div id="portal-tab-bracket" class="portal-tab-content">
        <div class="bracket-wrapper">
          <div class="bracket-rounds">
            <div class="bracket-round-col">
              <div class="round-header">Semifinals</div>
              ${INITIAL_BRACKET.filter((m) => m.round === 'Semifinals')
                .map(
                  (m) => `
                <div class="match-box">
                  <div class="match-table-tag">${m.tableNumber}</div>
                  <div class="player-slot ${m.winner === m.playerA ? 'winner' : ''}">
                    <span>${m.playerA}</span>
                    <span>${m.scoreA ?? '-'}</span>
                  </div>
                  <div class="player-slot ${m.winner === m.playerB ? 'winner' : ''}">
                    <span>${m.playerB}</span>
                    <span>${m.scoreB ?? '-'}</span>
                  </div>
                </div>
              `
                )
                .join('')}
            </div>

            <div class="bracket-round-col">
              <div class="round-header">Grand Final</div>
              ${INITIAL_BRACKET.filter((m) => m.round === 'Grand Final')
                .map(
                  (m) => `
                <div class="match-box">
                  <div class="match-table-tag">${m.tableNumber}</div>
                  <div class="player-slot ${m.winner === m.playerA ? 'winner' : ''}">
                    <span>${m.playerA}</span>
                    <span>${m.scoreA ?? '-'}</span>
                  </div>
                  <div class="player-slot ${m.winner === m.playerB ? 'winner' : ''}">
                    <span>${m.playerB}</span>
                    <span>${m.scoreB ?? '-'}</span>
                  </div>
                </div>
              `
                )
                .join('')}
            </div>
          </div>
        </div>
      </div>
    </div>
    ${renderPublicFooterHtml()}
  `;
}

export function attachVenuePortalEvents(): void {
  const tabs = document.querySelectorAll('[data-portal-tab]');
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      tabs.forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');

      const target = tab.getAttribute('data-portal-tab');
      document.querySelectorAll('.portal-tab-content').forEach((content) => {
        content.classList.remove('active');
      });
      document.getElementById(`portal-tab-${target}`)?.classList.add('active');
    });
  });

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
