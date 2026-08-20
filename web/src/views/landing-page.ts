// Public Marketing Landing Page View for GameTable.space
// Interactive live simulation of The Gathering Limerick

import {
  INITIAL_TABLES,
  INITIAL_GAMES,
  INITIAL_EVENTS,
  INITIAL_BRACKET,
  Table,
  GameItem,
  GamingEvent,
} from '../data.ts';
import { renderPublicHeaderHtml, renderPublicFooterHtml } from '../components/layout.ts';

// State for landing demo
let tables: Table[] = [...INITIAL_TABLES];
let games: GameItem[] = [...INITIAL_GAMES];
let events: GamingEvent[] = [...INITIAL_EVENTS];
let selectedPlayerFilter: number | null = null;
let searchQuery = '';

let enabledModules = {
  tables: true,
  library: true,
  events: true,
  tournaments: true,
};

function renderFloorplanHtml(): string {
  return tables
    .map((table) => {
      const statusClass = `status-${table.status}`;
      const statusLabel = table.status.replace('_', ' ');

      return `
      <div class="table-card" data-table-id="${table.id}">
        <div class="table-card-img-banner" style="background-image: linear-gradient(180deg, rgba(17, 23, 38, 0.3) 0%, rgba(30, 41, 59, 0.95) 100%), url('${table.imageUrl}');">
          <span class="status-pill ${statusClass}">${statusLabel}</span>
          <div class="table-img-title">
            <div class="table-num"><a href="/venue/the-gathering/t/${table.id}" style="color: #fff; text-decoration: none;">${table.name}</a></div>
            <div class="table-meta">${table.room} · ${table.dimensions}</div>
          </div>
        </div>
        <div class="table-body-content">
          <div class="table-content">
            ${
              table.status === 'in_play'
                ? `<div><strong>Active:</strong> ${table.currentGame}</div>`
                : table.status === 'reserved'
                ? `<div><strong>Reserved:</strong> ${table.reservedFor}</div>`
                : `<span style="color: var(--text-dim);">Open for walk-ins & bookings</span>`
            }
          </div>
          <div class="table-capacity-bar">
            <span>👥 ${table.capacity} seats</span>
            ${table.playersSeated ? `<span>· ${table.playersSeated} seated</span>` : ''}
            <a href="/venue/the-gathering/t/${table.id}" style="margin-left: auto; color: var(--accent-green); text-decoration: none; font-weight: 600;">QR View →</a>
          </div>
        </div>
      </div>
    `;
    })
    .join('');
}

function renderGameLibraryHtml(): string {
  const filtered = games.filter((game) => {
    const matchesSearch =
      game.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      game.category.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesPlayers =
      selectedPlayerFilter === null ||
      (selectedPlayerFilter >= game.minPlayers && selectedPlayerFilter <= game.maxPlayers);
    return matchesSearch && matchesPlayers;
  });

  if (filtered.length === 0) {
    return `
      <div style="grid-column: 1 / -1; text-align: center; padding: 3rem; color: var(--text-dim);">
        <p>No games found matching your filters.</p>
        <button class="btn btn-secondary btn-sm" id="reset-game-filters" style="margin-top: 1rem;">Reset Filters</button>
      </div>
    `;
  }

  return filtered
    .map(
      (game) => `
    <div class="game-card">
      <div class="game-card-img" style="background-image: linear-gradient(180deg, rgba(17, 23, 38, 0.2) 0%, rgba(30, 41, 59, 0.95) 100%), url('${game.imageUrl}');">
        <span class="game-badge" style="position: absolute; top: 0.75rem; left: 0.75rem; background: rgba(15, 23, 42, 0.85); backdrop-filter: blur(4px); padding: 0.2rem 0.6rem; border-radius: 4px;">${game.complexity}</span>
        <span style="position: absolute; top: 0.75rem; right: 0.75rem; font-size: 0.75rem; background: rgba(15, 23, 42, 0.85); padding: 0.2rem 0.5rem; border-radius: 4px; color: #fff; font-family: var(--font-mono);">📍 ${game.shelf}</span>
        <div class="game-img-title"><a href="/venue/the-gathering" style="color: #fff; text-decoration: none;">${game.title}</a></div>
      </div>
      <div class="game-card-body">
        <p style="font-size: 0.8rem; color: var(--text-muted); line-height: 1.4; margin-bottom: 0.75rem;">${game.description}</p>
        <div class="game-stats">
          <span>👥 ${game.minPlayers}–${game.maxPlayers}p</span>
          <span>⏱️ ${game.playTimeMinutes}m</span>
          <span style="color: ${game.availableCopies > 0 ? 'var(--accent-green)' : 'var(--accent-rose)'}; font-weight: 600;">
            ${game.availableCopies > 0 ? `✓ ${game.availableCopies} available` : 'In Play'}
          </span>
        </div>
      </div>
    </div>
  `
    )
    .join('');
}

function renderEventsHtml(): string {
  return events
    .map(
      (event) => `
    <div class="event-row">
      <div class="event-img-thumbnail" style="background-image: linear-gradient(180deg, rgba(0, 0, 0, 0.2), rgba(0, 0, 0, 0.8)), url('${event.imageUrl}');">
        <div class="event-date-day">${event.dayOfWeek}</div>
        <div class="event-date-time">${event.time}</div>
      </div>
      <div class="event-main">
        <div class="event-genre">${event.genre}</div>
        <div class="event-title"><a href="/venue/the-gathering" style="color: #fff; text-decoration: none;">${event.title}</a></div>
        <div class="event-desc">${event.description}</div>
        <div class="event-meta">
          <span>👥 <strong>${event.currentRsvpCount}/${event.maxSeats}</strong> Confirmed</span>
          <span>💳 ${event.entryFee}</span>
          <span>📍 Tables: ${event.allocatedTables.join(', ')}</span>
          ${event.officialCode ? `<span>🏷️ Wizards Code: <strong>${event.officialCode}</strong></span>` : ''}
        </div>
      </div>
      <div class="event-actions">
        <button class="btn btn-primary btn-sm rsvp-btn" data-event-id="${event.id}">
          ✓ Quick RSVP
        </button>
        <button class="btn btn-secondary btn-sm share-btn" data-event-title="${event.title}">
          💬 WhatsApp Link
        </button>
      </div>
    </div>
  `
    )
    .join('');
}

function renderBracketHtml(): string {
  const semis = INITIAL_BRACKET.filter((m) => m.round === 'Semifinals');
  const finals = INITIAL_BRACKET.filter((m) => m.round === 'Grand Final');

  return `
    <div class="bracket-rounds">
      <div class="bracket-round-col">
        <div class="round-header">Semifinals (Bo3)</div>
        ${semis
          .map(
            (m) => `
          <div class="match-box">
            <div class="match-table-tag">📍 Match on ${m.tableNumber}</div>
            <div class="player-slot ${m.winner === m.playerA ? 'winner' : ''}">
              <span>${m.playerA}</span>
              <span><strong>${m.scoreA}</strong></span>
            </div>
            <div class="player-slot ${m.winner === m.playerB ? 'winner' : ''}" style="margin-top: 4px;">
              <span>${m.playerB}</span>
              <span><strong>${m.scoreB}</strong></span>
            </div>
          </div>
        `
          )
          .join('')}
      </div>
      <div class="bracket-round-col">
        <div class="round-header">Grand Final</div>
        ${finals
          .map(
            (m) => `
          <div class="match-box" style="border-color: var(--accent-green); box-shadow: 0 4px 20px rgba(16, 185, 129, 0.15);">
            <div class="match-table-tag" style="color: var(--accent-green);">🏆 ${m.tableNumber}</div>
            <div class="player-slot ${m.winner === m.playerA ? 'winner' : ''}">
              <span>${m.playerA}</span>
              <span><strong>${m.scoreA}</strong></span>
            </div>
            <div class="player-slot ${m.winner === m.playerB ? 'winner' : ''}" style="margin-top: 4px;">
              <span>${m.playerB}</span>
              <span><strong>${m.scoreB}</strong></span>
            </div>
          </div>
        `
          )
          .join('')}
      </div>
    </div>
  `;
}

function renderModularitySummaryHtml(): string {
  const count = Object.values(enabledModules).filter(Boolean).length;
  const list: string[] = [];
  if (enabledModules.tables) list.push('Table & Space Layout');
  if (enabledModules.library) list.push('Game Library Catalog');
  if (enabledModules.events) list.push('Recurring Game Nights & RSVP');
  if (enabledModules.tournaments) list.push('Tournament Brackets & Table Allocations');

  return `
    <div style="background: rgba(30, 41, 59, 0.6); padding: 1.5rem; border-radius: 12px; border-left: 4px solid var(--accent-green);">
      <h4 style="font-size: 1.1rem; font-weight: 700; margin-bottom: 0.5rem;">Your Tailored Configuration (${count} Active Modules)</h4>
      <p style="color: var(--text-muted); font-size: 0.9rem; margin-bottom: 1rem;">
        Everything runs over one unified Sneat Space with zero duplicate data entry.
      </p>
      <ul style="list-style: none; display: flex; flex-direction: column; gap: 0.4rem;">
        ${list.map((item) => `<li style="font-size: 0.85rem; color: #34d399;">✓ ${item}</li>`).join('')}
      </ul>
      <div style="margin-top: 1.25rem; font-weight: 700; font-size: 1.15rem; color: var(--text-main);">
        Business plan: $15 / month <span style="font-size: 0.85rem; font-weight: normal; color: var(--text-dim);">(or $99 / year — includes all selected capabilities)</span>
      </div>
    </div>
  `;
}

function showToast(message: string): void {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.innerText = message;
  toast.classList.add('show');
  setTimeout(() => {
    toast.classList.remove('show');
  }, 3500);
}

export function renderLandingPageView(): string {
  const activeTablesCount = tables.filter((t) => t.status === 'in_play' || t.status === 'reserved').length;

  return `
    ${renderPublicHeaderHtml()}
    
    <div id="landing-root">
      <!-- Hero Section with Live Tabletop Photography -->
      <section class="hero-section">
        <div class="hero-glow"></div>
        <div class="container hero-content">
          <div class="glow-badge" style="margin-bottom: 1.25rem;">
            The Dedicated Operating Platform for Gaming Venues
          </div>
          <h1 class="hero-title">
            Run your tables, game library, events, and tournaments <span>in one place.</span>
          </h1>
          <p class="hero-desc">
            Built for Friendly Local Game Stores, board game cafés, tabletop clubs, and TCG shops.
            Gain full control over physical tables and game inventory — without forcing your community to leave WhatsApp, Telegram, or Discord.
          </p>
          <div class="hero-ctas">
            <a href="#showcase" class="btn btn-primary">
              Explore Interactive Demo
            </a>
            <a href="/manage/venue/the-gathering" class="btn btn-secondary">
              Open Venue App (Ionic)
            </a>
          </div>

          <!-- Hero Live Table Showcase Banner -->
          <div class="hero-showcase-banner">
            <div class="hero-banner-photo" style="background-image: linear-gradient(180deg, rgba(9, 13, 22, 0.2) 0%, rgba(9, 13, 22, 0.85) 100%), url('https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?auto=format&fit=crop&w=1000&q=80');">
              <span class="status-pill status-in_play">🟢 Live at The Gathering</span>
              <div>
                <div style="font-weight: 800; font-size: 1.15rem; color: #fff;">Table 1 (Main Hall) · Catan in Play</div>
                <div style="font-size: 0.8rem; color: #e2e8f0;">👥 4/4 Players Seated · Session: 45m · 📍 Shelf A-01</div>
              </div>
            </div>
            <div class="hero-banner-meta">
              <div class="glow-badge" style="font-size: 0.75rem; margin-bottom: 0.5rem;">Live Tabletop Operations</div>
              <h3>Connect Physical Tables to Digital Community</h3>
              <p>
                Give players instant on-table QR companions to browse your 250+ game library, check tonight's tournaments, and RSVP without leaving WhatsApp.
              </p>
              <div style="display: flex; gap: 0.75rem; flex-wrap: wrap;">
                <a href="/venue/the-gathering/t/t1" class="btn btn-primary btn-sm">📍 View Table 1 Companion</a>
                <a href="/venue/the-gathering" class="btn btn-secondary btn-sm">🏢 View Venue Portal</a>
              </div>
            </div>
          </div>

          <!-- Hero Visual Cards with Live Photography -->
          <div class="hero-visual-grid">
            <div class="hero-visual-card" style="background-image: linear-gradient(180deg, rgba(9, 13, 22, 0.2) 0%, rgba(17, 23, 38, 0.95) 100%), url('https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?auto=format&fit=crop&w=600&q=80');">
              <div class="hero-visual-badge">Board Game Cafés</div>
              <div class="hero-visual-title">Social Nights & Library Menus</div>
            </div>
            <div class="hero-visual-card" style="background-image: linear-gradient(180deg, rgba(9, 13, 22, 0.2) 0%, rgba(17, 23, 38, 0.95) 100%), url('https://images.unsplash.com/photo-1563089145-599997674d42?auto=format&fit=crop&w=600&q=80');">
              <div class="hero-visual-badge">Wargaming Hubs</div>
              <div class="hero-visual-title">6x4 Terrain Tables & Matches</div>
            </div>
            <div class="hero-visual-card" style="background-image: linear-gradient(180deg, rgba(9, 13, 22, 0.2) 0%, rgba(17, 23, 38, 0.95) 100%), url('https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=600&q=80');">
              <div class="hero-visual-badge">RPG & Campaign Rooms</div>
              <div class="hero-visual-title">Private Dungeons & D&D Tables</div>
            </div>
          </div>

          <div class="hero-proof-grid">
            <div class="proof-item">
              <h4>$15 / month</h4>
              <p>Or $99 / year. Money back within 30 days monthly, 90 days annual.</p>
            </div>
            <div class="proof-item">
              <h4>Paste-Not-Port</h4>
              <p>Shareable links that drop into WhatsApp, Telegram, and Discord.</p>
            </div>
            <div class="proof-item">
              <h4>Zero Account Friction</h4>
              <p>Players check tables, games, and brackets instantly without login.</p>
            </div>
            <div class="proof-item">
              <h4>Unified Identity</h4>
              <p>Powered by the Sneat ecosystem over one shared Space.</p>
            </div>
          </div>
        </div>
      </section>

      <!-- Mental Model: The Game Table Loop -->
      <section id="mental-model" class="model-section">
        <div class="container">
          <div class="section-header">
            <div class="section-tag">Core Organizing Principle</div>
            <h2 class="section-title">The Game Table as the Central Atom</h2>
            <p class="section-subtitle">
              Gaming spaces operate on a scarce physical resource: tables where people play together. Around each table rotates an entire operational and community loop.
            </p>
          </div>

          <div class="loop-container">
            <div class="loop-nodes">
              <div class="loop-node active" data-desc="The physical location and Sneat Space holding your organization identity, opening hours, staff roles, and community links.">
                <div class="loop-node-icon">🏢</div>
                <div class="loop-node-title">1. Venue</div>
                <div class="loop-node-subtitle">Sneat Space</div>
              </div>
              <div class="loop-node" data-desc="Physical rooms, wargaming zones, and private RPG spaces configured with specific table dimensions and layouts.">
                <div class="loop-node-icon">📐</div>
                <div class="loop-node-title">2. Spaces</div>
                <div class="loop-node-subtitle">Zones & Rooms</div>
              </div>
              <div class="loop-node" data-desc="The scarce asset: 4x4 board game tables, 6x4 wargaming terrain boards, and round RPG tables with live occupancy tracking.">
                <div class="loop-node-icon">🪑</div>
                <div class="loop-node-title">3. Tables</div>
                <div class="loop-node-subtitle">Physical Inventory</div>
              </div>
              <div class="loop-node" data-desc="Your physical board game library and demo games with player counts, play times, condition grades, and shelf locations.">
                <div class="loop-node-icon">📦</div>
                <div class="loop-node-title">4. Games</div>
                <div class="loop-node-subtitle">Asset Library</div>
              </div>
              <div class="loop-node" data-desc="Recurring weekly game nights, prereleases, and club meetups with mobile-first RSVP links and seat capacity caps.">
                <div class="loop-node-icon">📅</div>
                <div class="loop-node-title">5. Events</div>
                <div class="loop-node-subtitle">Schedules & RSVP</div>
              </div>
              <div class="loop-node" data-desc="Knockout brackets, round-robin leagues, and retry-safe results with matches automatically assigned to physical table numbers.">
                <div class="loop-node-icon">🏆</div>
                <div class="loop-node-title">6. Tournaments</div>
                <div class="loop-node-subtitle">Competios Engine</div>
              </div>
            </div>

            <div class="loop-detail-box">
              <div style="font-weight: 700; font-size: 0.95rem; margin-bottom: 0.25rem; color: var(--accent-green);">
                Interactive Stage Breakdown
              </div>
              <p id="loop-detail-text" style="font-size: 0.95rem; color: var(--text-muted);">
                The physical location and Sneat Space holding your organization identity, opening hours, staff roles, and community links.
              </p>
            </div>
          </div>
        </div>
      </section>

      <!-- Interactive Live Showcase -->
      <section id="showcase" class="showcase-section">
        <div class="container">
          <div class="section-header">
            <div class="section-tag">Live Venue Simulation</div>
            <h2 class="section-title">See GameTable in Action</h2>
            <p class="section-subtitle">
              Explore a simulated live deployment for <strong>The Gathering (13 Thomas St, Limerick)</strong>. Toggle tables, filter the game library, simulate an event RSVP, or view live tournament brackets.
            </p>
          </div>

          <div class="showcase-frame">
            <div class="showcase-topbar">
              <div class="venue-badge">
                <div class="venue-avatar">TG</div>
                <div class="venue-info">
                  <h3>The Gathering — Limerick</h3>
                  <p>13 Thomas St, Limerick · Open 11:00 AM – 11:00 PM</p>
                </div>
              </div>
              <div class="tab-nav">
                <button class="tab-btn active" data-tab="floorplan">🪑 Floorplan & Tables</button>
                <button class="tab-btn" data-tab="games">📦 Game Library</button>
                <button class="tab-btn" data-tab="events">📅 Upcoming Events</button>
                <button class="tab-btn" data-tab="bracket">🏆 Tournament Bracket</button>
              </div>
            </div>

            <div class="showcase-body">
              <!-- View 1: Floorplan -->
              <div id="view-floorplan" class="showcase-view">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem;">
                  <div>
                    <h4 style="font-size: 1.1rem; font-weight: 700;">Live Table Floorplan</h4>
                    <p style="font-size: 0.85rem; color: var(--text-muted);">Real-time status across Main Hall, Wargaming Zone, and RPG Room</p>
                  </div>
                  <div style="display: flex; gap: 1rem; font-size: 0.75rem; color: var(--text-dim);">
                    <span>🟢 Available</span>
                    <span>🔵 In Play</span>
                    <span>🟠 Reserved</span>
                  </div>
                </div>
                <div id="floorplan-container" class="floorplan-grid">${renderFloorplanHtml()}</div>
              </div>

              <!-- View 2: Games Library -->
              <div id="view-games" class="showcase-view" style="display: none;">
                <div class="catalog-controls">
                  <input
                    type="text"
                    id="game-search"
                    class="search-input"
                    placeholder="🔍 Search 250+ games by title, genre, or mechanic..."
                    value="${searchQuery}"
                  />
                  <div class="filter-btn-group">
                    <button class="filter-chip ${selectedPlayerFilter === null ? 'active' : ''}" data-players="all">All Players</button>
                    <button class="filter-chip ${selectedPlayerFilter === 2 ? 'active' : ''}" data-players="2">2 Players</button>
                    <button class="filter-chip ${selectedPlayerFilter === 4 ? 'active' : ''}" data-players="4">4 Players</button>
                    <button class="filter-chip ${selectedPlayerFilter === 5 ? 'active' : ''}" data-players="5">5+ Players</button>
                  </div>
                </div>
                <div id="games-container" class="game-grid">${renderGameLibraryHtml()}</div>
              </div>

              <!-- View 3: Events & Nights -->
              <div id="view-events" class="showcase-view" style="display: none;">
                <div style="margin-bottom: 1.5rem;">
                  <h4 style="font-size: 1.1rem; font-weight: 700;">Scheduled Game Nights & Tournaments</h4>
                  <p style="font-size: 0.85rem; color: var(--text-muted);">
                    Tap "Quick RSVP" to simulate a player response, or "WhatsApp Link" to copy a shareable mobile card.
                  </p>
                </div>
                <div id="events-container" class="events-list">${renderEventsHtml()}</div>
              </div>

              <!-- View 4: Tournament Bracket -->
              <div id="view-bracket" class="showcase-view" style="display: none;">
                <div style="margin-bottom: 1.5rem;">
                  <h4 style="font-size: 1.1rem; font-weight: 700;">Active Tournament: Lorcana Summer Open</h4>
                  <p style="font-size: 0.85rem; color: var(--text-muted);">
                    Single-elimination knockout powered by the Competios engine with physical table allocation.
                  </p>
                </div>
                <div id="bracket-container" class="bracket-wrapper">${renderBracketHtml()}</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Atmosphere & Spaces Gallery -->
      <section id="atmosphere" class="atmosphere-section">
        <div class="container">
          <div class="section-header">
            <div class="section-tag">Atmosphere & Spaces</div>
            <h2 class="section-title">Built for the Real World of Gaming Spaces</h2>
            <p class="section-subtitle">
              From bustling high-street board game cafés to dedicated wargaming clubs and competitive card shops.
            </p>
          </div>

          <div class="atmosphere-gallery-grid">
            <div class="atmosphere-card" style="background-image: linear-gradient(180deg, rgba(9, 13, 22, 0.1) 0%, rgba(17, 23, 38, 0.95) 100%), url('https://images.unsplash.com/photo-1543269865-cbf427effbad?auto=format&fit=crop&w=800&q=80');">
              <div class="atmosphere-badge">☕ Social Venues</div>
              <div class="atmosphere-title">Board Game Cafés</div>
              <p class="atmosphere-desc">Quick table turnover, QR menu browsing from the table, cover fees, and casual party game curation.</p>
            </div>

            <div class="atmosphere-card" style="background-image: linear-gradient(180deg, rgba(9, 13, 22, 0.1) 0%, rgba(17, 23, 38, 0.95) 100%), url('https://images.unsplash.com/photo-1563089145-599997674d42?auto=format&fit=crop&w=800&q=80');">
              <div class="atmosphere-badge">⚔️ Miniature Hubs</div>
              <div class="atmosphere-title">Wargaming Clubs</div>
              <p class="atmosphere-desc">6x4 terrain board allocations, matched play sessions, ITC scoring, and army list link integrations.</p>
            </div>

            <div class="atmosphere-card" style="background-image: linear-gradient(180deg, rgba(9, 13, 22, 0.1) 0%, rgba(17, 23, 38, 0.95) 100%), url('https://images.unsplash.com/photo-1613771404784-3a5686aa2be3?auto=format&fit=crop&w=800&q=80');">
              <div class="atmosphere-badge">🃏 TCG Stores</div>
              <div class="atmosphere-title">Card Game Centres</div>
              <p class="atmosphere-desc">Prerelease seatings, Friday Night Magic, Lorcana cups, and Wizards EventLink codes displayed alongside your table allocations.</p>
            </div>

            <div class="atmosphere-card" style="background-image: linear-gradient(180deg, rgba(9, 13, 22, 0.1) 0%, rgba(17, 23, 38, 0.95) 100%), url('https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=800&q=80');">
              <div class="atmosphere-badge">🐉 Immersive Rooms</div>
              <div class="atmosphere-title">RPG Dungeons</div>
              <p class="atmosphere-desc">Private room reservations, soundscapes, campaign recurrence, and player seat caps for Game Masters.</p>
            </div>
          </div>
        </div>
      </section>

      <!-- Operator Cockpit Preview -->
      <section id="operator" class="operator-preview-section">
        <div class="container">
          <div class="section-header">
            <div class="section-tag">Operator Console</div>
            <h2 class="section-title">The Daily Cockpit for Venue Staff</h2>
            <p class="section-subtitle">
              Designed for busy counters and tournament desks. Check in players, assign walk-ins, and post links in seconds.
            </p>
          </div>

          <div class="cockpit-grid">
            <div class="cockpit-card">
              <div class="cockpit-card-header">
                <h4 style="font-size: 1.1rem; font-weight: 700;">Today's Schedule & Arrivals</h4>
                <span id="occupancy-stat" class="status-pill status-in_play">${activeTablesCount}/${tables.length} Tables Active</span>
              </div>
              <div style="display: flex; flex-direction: column; gap: 1rem;">
                <div style="display: flex; justify-content: space-between; align-items: center; background: var(--bg-surface); padding: 0.85rem 1rem; border-radius: 8px;">
                  <div>
                    <div style="font-weight: 700; font-size: 0.95rem;">Monday Social Board Games Night</div>
                    <div style="font-size: 0.75rem; color: var(--text-dim);">6:00 PM – 10:30 PM · 16 Confirmed · Tables 1–4 Reserved</div>
                  </div>
                  <span class="status-pill status-available">Starting in 2h</span>
                </div>
                <div style="display: flex; justify-content: space-between; align-items: center; background: var(--bg-surface); padding: 0.85rem 1rem; border-radius: 8px;">
                  <div>
                    <div style="font-weight: 700; font-size: 0.95rem;">Private D&D 5e: Curse of Strahd</div>
                    <div style="font-size: 0.75rem; color: var(--text-dim);">7:00 PM – 10:30 PM · 6 Confirmed · The Dungeon Room</div>
                  </div>
                  <span class="status-pill status-reserved">Reserved</span>
                </div>
                <div style="display: flex; justify-content: space-between; align-items: center; background: var(--bg-surface); padding: 0.85rem 1rem; border-radius: 8px;">
                  <div>
                    <div style="font-weight: 700; font-size: 0.95rem;">Walk-in Wargame: Warhammer 40k</div>
                    <div style="font-size: 0.75rem; color: var(--text-dim);">Active since 4:15 PM · Wargaming Table 1</div>
                  </div>
                  <span class="status-pill status-in_play">In Play</span>
                </div>
              </div>
            </div>

            <div class="cockpit-card">
              <div class="cockpit-card-header">
                <h4 style="font-size: 1.1rem; font-weight: 700;">Quick Actions</h4>
                <span style="font-size: 0.75rem; color: var(--text-dim);">1-Tap Counter Tools</span>
              </div>
              <div class="quick-action-btn-grid">
                <button class="quick-btn" data-action="assign-walkin">
                  <span>🪑</span> Assign Walk-in Table
                </button>
                <button class="quick-btn" data-action="copy-link">
                  <span>💬</span> Copy WhatsApp Link
                </button>
                <a href="/manage/venue/the-gathering" class="quick-btn" style="text-decoration: none;">
                  <span>⚙️</span> Full Operator App
                </a>
                <a href="/venue/the-gathering/print-tables" class="quick-btn" style="text-decoration: none;">
                  <span>🖨️</span> Print Table Cards
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Modularity: Use What You Need -->
      <section id="modularity" class="modularity-section">
        <div class="container">
          <div class="section-header">
            <div class="section-tag">Modular Architecture</div>
            <h2 class="section-title">Use What You Need. Works Better Together.</h2>
            <p class="section-subtitle">
              Never pay for or configure features you don't use. Start with a single weekly event link, or run your entire gaming space.
            </p>
          </div>

          <div class="modularity-box">
            <div class="module-toggle-list">
              <div class="module-toggle-item enabled" data-module="tables">
                <div>
                  <div style="font-weight: 700; font-size: 0.95rem;">Table & Space Management</div>
                  <div style="font-size: 0.8rem; color: var(--text-dim);">Rooms, 4x4 & 6x4 tables, reservations, and occupancy.</div>
                </div>
                <div class="toggle-switch on"><div class="toggle-knob"></div></div>
              </div>

              <div class="module-toggle-item enabled" data-module="library">
                <div>
                  <div style="font-weight: 700; font-size: 0.95rem;">Game Library Inventory</div>
                  <div style="font-size: 0.8rem; color: var(--text-dim);">Board game catalog, player counts, shelf codes, and wear logs.</div>
                </div>
                <div class="toggle-switch on"><div class="toggle-knob"></div></div>
              </div>

              <div class="module-toggle-item enabled" data-module="events">
                <div>
                  <div style="font-weight: 700; font-size: 0.95rem;">Events & Recurring Nights</div>
                  <div style="font-size: 0.8rem; color: var(--text-dim);">Weekly templates, mobile RSVP links, and table reservations.</div>
                </div>
                <div class="toggle-switch on"><div class="toggle-knob"></div></div>
              </div>

              <div class="module-toggle-item enabled" data-module="tournaments">
                <div>
                  <div style="font-weight: 700; font-size: 0.95rem;">Tournaments & Brackets</div>
                  <div style="font-size: 0.8rem; color: var(--text-dim);">Knockout, round-robin, table allocations, and results integrity.</div>
                </div>
                <div class="toggle-switch on"><div class="toggle-knob"></div></div>
              </div>
            </div>

            <div id="modularity-summary">${renderModularitySummaryHtml()}</div>
          </div>
        </div>
      </section>

      <!-- Paste Not Port Integrations -->
      <section class="model-section">
        <div class="container">
          <div class="section-header">
            <div class="section-tag">Channel-Neutral Dispatch</div>
            <h2 class="section-title">Paste, Don't Port</h2>
            <p class="section-subtitle">
              We don't ask your community to download a new app or leave their group chats. GameTable generates fast public links that fit where players already talk.
            </p>
          </div>

          <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 1.5rem;">
            <div style="background: var(--bg-card); padding: 1.75rem; border-radius: 12px; border: 1px solid var(--border-subtle);">
              <div style="font-size: 1.8rem; margin-bottom: 0.75rem;">💬 WhatsApp, Telegram & Discord</div>
              <h4 style="font-weight: 700; margin-bottom: 0.5rem;">Direct Link Dispatch</h4>
              <p style="font-size: 0.85rem; color: var(--text-muted); line-height: 1.5;">
                Copy clean, mobile-ready event cards and bracket links directly into WhatsApp, Telegram, and Discord announcement channels.
              </p>
            </div>

            <div style="background: var(--bg-card); padding: 1.75rem; border-radius: 12px; border: 1px solid var(--border-subtle);">
              <div style="font-size: 1.8rem; margin-bottom: 0.75rem;">🏷️ Wizards EventLink</div>
              <h4 style="font-weight: 700; margin-bottom: 0.5rem;">Sanctioned Coexistence</h4>
              <p style="font-size: 0.85rem; color: var(--text-muted); line-height: 1.5;">
                Display official Companion codes alongside your physical table allocations without risking WPN compliance.
              </p>
            </div>

            <div style="background: var(--bg-card); padding: 1.75rem; border-radius: 12px; border: 1px solid var(--border-subtle);">
              <div style="font-size: 1.8rem; margin-bottom: 0.75rem;">⚔️ FIDE & BCP</div>
              <h4 style="font-weight: 700; margin-bottom: 0.5rem;">Federation TRF & Lists — planned</h4>
              <p style="font-size: 0.85rem; color: var(--text-muted); line-height: 1.5;">
                TRF rating-file export for chess arbiters and a deep-link to Best Coast Pairings for Warhammer 40k army lists are on our roadmap, not available yet.
              </p>
            </div>
          </div>
        </div>
      </section>

      <!-- Sneat Ecosystem Cross-Promotion Section -->
      <section id="ecosystem" class="ecosystem-section">
        <div class="container">
          <div class="section-header">
            <div class="section-tag">Sneat Gaming & Community Network</div>
            <h2 class="section-title">Better Together. One Unified Space.</h2>
            <p class="section-subtitle">
              Create your gaming venue on GameTable.space once, then run tournaments in Competios and game-night RSVPs in ToGethered against that same Space — no separate account or duplicate venue setup on either platform.
            </p>
          </div>

          <div class="ecosystem-grid">
            <!-- Competios.app Card -->
            <div class="ecosystem-card">
              <div class="ecosystem-card-img" style="background-image: linear-gradient(180deg, rgba(9, 13, 22, 0.2) 0%, rgba(17, 23, 38, 0.95) 100%), url('https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=800&q=80');">
                <span class="ecosystem-badge" style="color: var(--accent-cyan); border-color: rgba(6, 182, 212, 0.3);">🏆 Tournament & Bracket Engine</span>
                <div class="ecosystem-brand-title">Competios<span style="color: var(--accent-cyan);">.com</span></div>
              </div>
              <div class="ecosystem-card-body">
                <h3 style="font-size: 1.25rem; font-weight: 800; margin-bottom: 0.5rem;">Competitive Tournaments, Brackets & Fair Play</h3>
                <p style="font-size: 0.85rem; color: var(--text-muted); line-height: 1.5; margin-bottom: 1.25rem;">
                  Competios runs single-elimination knockouts, round-robin, and Swiss-system tournaments — created from GameTable.space, with Competios holding the entries, fixtures, and standings.
                </p>
                <div class="ecosystem-feature-list">
                  <div>✓ Single-elimination and round-robin tournament creation</div>
                  <div>✓ Founder-assisted setup for your first tournament</div>
                </div>
                <div style="margin-top: 0.75rem; padding: 0.6rem 0.85rem; background: rgba(245, 158, 11, 0.08); border: 1px solid rgba(245, 158, 11, 0.3); border-radius: 8px; font-size: 0.78rem; color: #fde68a;">
                  Planned: automated Swiss pairing with physical table assignment, live-updating public brackets, and FIDE/ICU TRF export for rated chess.
                </div>
                <div style="margin-top: 1.5rem;">
                  <a href="https://competios.com" target="_blank" rel="noopener" class="btn btn-secondary btn-sm" style="width: 100%; justify-content: space-between;">
                    <span>Explore Competios.com</span>
                    <span>→</span>
                  </a>
                </div>
              </div>
            </div>

            <!-- ToGethered.app Card -->
            <div class="ecosystem-card">
              <div class="ecosystem-card-img" style="background-image: linear-gradient(180deg, rgba(9, 13, 22, 0.2) 0%, rgba(17, 23, 38, 0.95) 100%), url('https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=800&q=80');">
                <span class="ecosystem-badge" style="color: var(--accent-green); border-color: rgba(16, 185, 129, 0.3);">👥 Social Nights & Community</span>
                <div class="ecosystem-brand-title">ToGethered<span style="color: var(--accent-green);">.app</span></div>
              </div>
              <div class="ecosystem-card-body">
                <h3 style="font-size: 1.25rem; font-weight: 800; margin-bottom: 0.5rem;">Club Nights, Social Meetups & RSVP</h3>
                <p style="font-size: 0.85rem; color: var(--text-muted); line-height: 1.5; margin-bottom: 1.25rem;">
                  ToGethered owns RSVP for recurring weekly game nights: one link per night that opens with no account, and works from WhatsApp, Telegram, Discord, or a plain browser.
                </p>
                <div class="ecosystem-feature-list">
                  <div>✓ One shareable link per game night — no app download to view or draft an RSVP</div>
                  <div>✓ Sign in only when you submit your response</div>
                  <div>✓ Instant WhatsApp, Telegram, and Discord shareable announcement cards</div>
                </div>
                <div style="margin-top: 0.75rem; padding: 0.6rem 0.85rem; background: rgba(245, 158, 11, 0.08); border: 1px solid rgba(245, 158, 11, 0.3); border-radius: 8px; font-size: 0.78rem; color: #fde68a;">
                  Planned: a unified space roster and player attendance history across nights.
                </div>
                <div style="margin-top: 1.5rem;">
                  <a href="https://togethered.app" target="_blank" rel="noopener" class="btn btn-secondary btn-sm" style="width: 100%; justify-content: space-between;">
                    <span>Explore ToGethered.app</span>
                    <span>→</span>
                  </a>
                </div>
              </div>
            </div>
          </div>

          <div class="ecosystem-shared-box">
            <div style="display: flex; align-items: center; gap: 1rem;">
              <div class="logo-icon" style="width: 36px; height: 36px; font-size: 1.1rem; flex-shrink: 0;">🌐</div>
              <div>
                <h4 style="font-weight: 800; font-size: 1rem;">The Sneat Single-Space Guarantee</h4>
                <p style="font-size: 0.85rem; color: var(--text-muted);">
                  Create your venue once. Your tables, events, and tournament standings run against that same Space across GameTable, Competios, and ToGethered — no re-entering your venue on each platform.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Pricing -->
      <section id="pricing" class="pricing-section">
        <div class="container">
          <div class="section-header">
            <div class="section-tag">Commercial Terms</div>
            <h2 class="section-title">Transparent, Honest Pricing</h2>
            <p class="section-subtitle">
              No per-ticket percentages on free game nights, no pay-to-skip waitlist gimmicks, and no lock-in.
              Every paid plan is money-back guaranteed.
            </p>
          </div>

          <div class="pricing-grid">
            <div class="pricing-card">
              <div>
                <span class="status-pill status-available">Student & Non-Profit</span>
                <h3 style="font-size: 1.5rem; font-weight: 700; margin-top: 0.5rem;">Community</h3>
                <p style="font-size: 0.85rem; color: var(--text-muted); margin-top: 0.25rem;">
                  For university gaming societies, school clubs, and non-profit casual groups.
                </p>
                <div class="pricing-price">$0 <span>/ forever</span></div>
                <ul class="pricing-features">
                  <li>Public venue / society profile</li>
                  <li>Weekly recurring event schedule</li>
                  <li>Mobile-first shareable RSVP links</li>
                  <li>Basic single-elimination tournament brackets</li>
                  <li>Self-service community setup</li>
                </ul>
              </div>
              <a href="/register" class="btn btn-secondary" style="width: 100%;">Get Started Free</a>
            </div>

            <div class="pricing-card featured">
              <div>
                <span class="status-pill status-in_play">Commercial Venues & Stores</span>
                <h3 style="font-size: 1.5rem; font-weight: 700; margin-top: 0.5rem;">Business</h3>
                <p style="font-size: 0.85rem; color: var(--text-muted); margin-top: 0.25rem;">
                  For Friendly Local Game Stores, board game cafés, and dedicated gaming centres.
                </p>
                <div class="pricing-price">$15 <span>/ mo</span> <span style="font-size: 0.85rem; color: var(--accent-green);">(or $99 / year)</span></div>
                <p style="font-size: 0.8rem; color: var(--text-muted); margin-top: 0.5rem;">
                  <strong style="color: var(--accent-green);">30-day money-back guarantee</strong> on monthly ·
                  <strong style="color: var(--accent-green);">90-day money-back guarantee</strong> on annual.
                </p>
                <ul class="pricing-features">
                  <li>Everything in Community</li>
                  <li>Physical table & room layout management</li>
                  <li>Full game library catalog & condition tracking</li>
                  <li>Advanced Competios tournament results & table allocations</li>
                  <li>Operator "Today" counter cockpit</li>
                  <li><strong>Founder-assisted in-person onboarding (Limerick & Dublin)</strong></li>
                  <li>Up to 100 players per event</li>
                </ul>
              </div>
              <a href="/register" class="btn btn-primary" style="width: 100%;">Start Business Plan ($15/mo)</a>
            </div>
          </div>
        </div>
      </section>

      <!-- Outreach & Contact -->
      <section id="outreach" class="outreach-section">
        <div class="container">
          <div class="outreach-card">
            <div class="founder-badge">
              🤝 Founder-Led Onboarding in Limerick & Dublin
            </div>
            <h2 style="font-size: 2.25rem; font-weight: 800; margin-bottom: 0.75rem;">
              Ready to test GameTable on your next game night?
            </h2>
            <p style="color: var(--text-muted); font-size: 1.05rem; max-width: 600px; margin: 0 auto 2rem; line-height: 1.6;">
              We will personally configure your store's table layout, import your game library, and ensure your first event runs without a hitch.
            </p>
            <div style="display: flex; justify-content: center; gap: 1rem; flex-wrap: wrap;">
              <a href="mailto:alex@sneat.co?subject=GameTable.space%20Founding%20Venue%20Setup" class="btn btn-primary">
                ✉️ Email Founder Directly (alex@sneat.co)
              </a>
              <button class="btn btn-secondary" onclick="alert('Founder discovery session: Alex can visit your store in Limerick or Dublin on your next event night.')">
                📅 Book In-Person Store Visit
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>

    ${renderPublicFooterHtml()}
  `;
}

export function attachLandingPageEvents(): void {
  // Tab switching in live showcase
  document.querySelectorAll('.tab-btn[data-tab]').forEach((tab) => {
    tab.addEventListener('click', (e) => {
      const target = e.currentTarget as HTMLElement;
      const tabKey = target.dataset.tab;

      document.querySelectorAll('.tab-btn[data-tab]').forEach((b) => b.classList.remove('active'));
      target.classList.add('active');

      document.querySelectorAll('.showcase-view').forEach((v) => ((v as HTMLElement).style.display = 'none'));
      const activeView = document.getElementById(`view-${tabKey}`);
      if (activeView) activeView.style.display = 'block';
    });
  });

  // Game Search input
  const searchInput = document.getElementById('game-search') as HTMLInputElement;
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      searchQuery = (e.target as HTMLInputElement).value;
      const container = document.getElementById('games-container');
      if (container) container.innerHTML = renderGameLibraryHtml();
    });
  }

  // Game Filter Chips
  document.querySelectorAll('.filter-chip').forEach((chip) => {
    chip.addEventListener('click', (e) => {
      document.querySelectorAll('.filter-chip').forEach((c) => c.classList.remove('active'));
      const target = e.currentTarget as HTMLElement;
      target.classList.add('active');
      const val = target.dataset.players;
      selectedPlayerFilter = val === 'all' ? null : parseInt(val || '0', 10);
      const container = document.getElementById('games-container');
      if (container) container.innerHTML = renderGameLibraryHtml();
    });
  });

  // Mental Model Loop Node Click
  document.querySelectorAll('.loop-node').forEach((node) => {
    node.addEventListener('click', (e) => {
      document.querySelectorAll('.loop-node').forEach((n) => n.classList.remove('active'));
      const target = e.currentTarget as HTMLElement;
      target.classList.add('active');

      const desc = target.dataset.desc || '';
      const detailEl = document.getElementById('loop-detail-text');
      if (detailEl) {
        detailEl.innerText = desc;
      }
    });
  });

  // Modularity Toggles
  document.querySelectorAll('.module-toggle-item').forEach((item) => {
    item.addEventListener('click', (e) => {
      const target = e.currentTarget as HTMLElement;
      const mod = target.dataset.module as keyof typeof enabledModules;
      if (mod) {
        enabledModules[mod] = !enabledModules[mod];
        target.classList.toggle('enabled', enabledModules[mod]);
        const sw = target.querySelector('.toggle-switch');
        sw?.classList.toggle('on', enabledModules[mod]);
        const summaryEl = document.getElementById('modularity-summary');
        if (summaryEl) summaryEl.innerHTML = renderModularitySummaryHtml();
      }
    });
  });

  // Event RSVP Handlers
  document.querySelectorAll('.rsvp-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const target = e.currentTarget as HTMLElement;
      const eventId = target.dataset.eventId;
      const ev = events.find((item) => item.id === eventId);
      if (ev) {
        if (ev.currentRsvpCount < ev.maxSeats) {
          ev.currentRsvpCount += 1;
          ev.rsvps = ev.rsvps || [];
          ev.rsvps.push('You (Guest)');
          showToast(`✓ RSVP Confirmed for ${ev.title}!`);
          const container = document.getElementById('events-container');
          if (container) {
            container.innerHTML = renderEventsHtml();
            attachLandingPageEvents();
          }
          const occEl = document.getElementById('occupancy-stat');
          const activeCount = tables.filter((t) => t.status === 'in_play' || t.status === 'reserved').length;
          if (occEl) occEl.innerText = `${activeCount}/${tables.length} Tables Active`;
        } else {
          showToast(`⚠️ Event is currently at full capacity (${ev.maxSeats}/${ev.maxSeats}).`);
        }
      }
    });
  });

  // Event Share Handlers
  document.querySelectorAll('.share-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const target = e.currentTarget as HTMLElement;
      const title = target.dataset.eventTitle || 'Game Night';
      const text = `🎲 Join us for ${title} at The Gathering Limerick! RSVP & check tables here: https://gametable.space/venue/the-gathering`;
      navigator.clipboard.writeText(text).then(() => {
        showToast('📋 Share link copied! Paste into WhatsApp, Telegram, or Discord.');
      });
    });
  });

  // Quick Action Buttons on Operator Console Preview
  document.querySelectorAll('.quick-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const target = e.currentTarget as HTMLElement;
      const action = target.dataset.action;
      if (action === 'assign-walkin') {
        const freeTable = tables.find((t) => t.status === 'available');
        if (freeTable) {
          freeTable.status = 'in_play';
          freeTable.currentGame = 'Walk-in Casual Play';
          freeTable.playersSeated = 4;
          showToast(`✓ Assigned walk-in group to ${freeTable.name}!`);
          const container = document.getElementById('floorplan-container');
          if (container) container.innerHTML = renderFloorplanHtml();
          const occEl = document.getElementById('occupancy-stat');
          const activeCount = tables.filter((t) => t.status === 'in_play' || t.status === 'reserved').length;
          if (occEl) occEl.innerText = `${activeCount}/${tables.length} Tables Active`;
        } else {
          showToast('⚠️ All tables currently occupied or reserved!');
        }
      } else if (action === 'copy-link') {
        navigator.clipboard
          .writeText('https://gametable.space/venue/the-gathering')
          .then(() => {
            showToast('📋 Copied WhatsApp, Telegram & Discord link for tonight’s game night!');
          });
      }
    });
  });

  // Smooth scroll
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener('click', (e) => {
      e.preventDefault();
      const target = e.currentTarget as HTMLAnchorElement;
      const href = target.getAttribute('href');
      if (href && href !== '#') {
        document.querySelector(href)?.scrollIntoView({
          behavior: 'smooth',
        });
      }
    });
  });
}
