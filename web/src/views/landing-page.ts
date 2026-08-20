// Public marketing landing page for GameTable.space.
//
// The page is built around one interactive demo of a venue actually running,
// because that argues the product better than a feature list does. Everything
// else on the page exists to frame that demo, price it, and ask for the sale.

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
import { icon, iconLabel } from '../components/icons.ts';
import {
  MONTHLY_PRICE_USD,
  ANNUAL_PRICE_USD,
  MONTHLY_REFUND_DAYS,
  ANNUAL_REFUND_DAYS,
  PERSONAL_SETUP_PLACES,
  annualOfferLine,
  monthlyPriceLabel,
} from '../pricing.ts';
import {
  tableDiagram,
  venueArchetypeScene,
  moduleScene,
  type VenueArchetype,
} from '../components/illustrations.ts';

// State for the demo venue.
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

const DEMO_VENUE_PATH = '/venue/the-gathering';

function statusLabel(status: Table['status']): string {
  return status === 'in_play' ? 'In play' : status === 'available' ? 'Free' : status.replace('_', ' ');
}

function renderFloorplanHtml(): string {
  return tables
    .map((table) => {
      const seated = table.playersSeated ?? 0;
      return `
      <div class="table-card" data-table-id="${table.id}">
        <a class="table-card-figure" href="${DEMO_VENUE_PATH}/t/${table.id}" aria-label="${table.name} — ${statusLabel(table.status)}">
          ${tableDiagram({
            type: table.type,
            capacity: table.capacity,
            status: table.status,
            playersSeated: seated,
          })}
          <span class="status-pill status-${table.status}">${statusLabel(table.status)}</span>
        </a>
        <div class="table-body-content">
          <div class="table-card-head">
            <a class="table-num" href="${DEMO_VENUE_PATH}/t/${table.id}">${table.name}</a>
            <span class="table-meta">${table.room} · ${table.dimensions}</span>
          </div>
          <div class="table-content">
            ${
              table.status === 'in_play'
                ? `<strong>${table.currentGame}</strong>`
                : table.status === 'reserved'
                ? `<strong>Held for ${table.reservedFor}</strong>`
                : `<span class="table-free">Open for walk-ins</span>`
            }
          </div>
          <div class="table-capacity-bar">
            ${iconLabel('players', `${seated}/${table.capacity} seated`)}
            <a class="table-qr-link" href="${DEMO_VENUE_PATH}/t/${table.id}">
              ${icon('qr')}<span>Table QR</span>
            </a>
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
      <div class="library-empty">
        <p>Nothing on the shelf matches that.</p>
        <button class="btn btn-secondary btn-sm" id="reset-game-filters">Clear filters</button>
      </div>
    `;
  }

  return filtered
    .map(
      (game) => `
    <div class="game-card">
      <div class="game-card-head">
        <span class="game-complexity">${game.complexity}</span>
        <span class="game-shelf">${iconLabel('pin', game.shelf)}</span>
      </div>
      <a class="game-title" href="${DEMO_VENUE_PATH}">${game.title}</a>
      <p class="game-desc">${game.description}</p>
      <div class="game-stats">
        ${iconLabel('players', `${game.minPlayers}–${game.maxPlayers}`)}
        ${iconLabel('timer', `${game.playTimeMinutes}m`)}
        <span class="${game.availableCopies > 0 ? 'is-available' : 'is-out'}">
          ${game.availableCopies > 0 ? `${game.availableCopies} on the shelf` : 'On a table'}
        </span>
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
      <div class="event-when">
        <div class="event-date-day">${event.dayOfWeek}</div>
        <div class="event-date-time">${event.time}</div>
      </div>
      <div class="event-main">
        <div class="event-genre">${event.genre}</div>
        <a class="event-title" href="${DEMO_VENUE_PATH}">${event.title}</a>
        <div class="event-desc">${event.description}</div>
        <div class="event-meta">
          ${iconLabel('players', `<strong>${event.currentRsvpCount}/${event.maxSeats}</strong> in`)}
          ${iconLabel('card', event.entryFee)}
          ${iconLabel('table', `Tables ${event.allocatedTables.join(', ')}`)}
          ${event.officialCode ? iconLabel('tag', `EventLink <strong>${event.officialCode}</strong>`) : ''}
        </div>
      </div>
      <div class="event-actions">
        <button class="btn btn-primary btn-sm rsvp-btn" data-event-id="${event.id}">
          ${icon('check')}<span>RSVP</span>
        </button>
        <button class="btn btn-secondary btn-sm share-btn" data-event-title="${event.title}">
          ${icon('whatsapp')}<span>Copy link</span>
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

  const match = (m: (typeof INITIAL_BRACKET)[number], isFinal: boolean) => `
    <div class="match-box${isFinal ? ' is-final' : ''}">
      <div class="match-table-tag">
        ${isFinal ? iconLabel('trophy', m.tableNumber) : iconLabel('table', `On ${m.tableNumber}`)}
      </div>
      <div class="player-slot ${m.winner === m.playerA ? 'winner' : ''}">
        <span>${m.playerA}</span><span><strong>${m.scoreA}</strong></span>
      </div>
      <div class="player-slot ${m.winner === m.playerB ? 'winner' : ''}">
        <span>${m.playerB}</span><span><strong>${m.scoreB}</strong></span>
      </div>
    </div>
  `;

  return `
    <div class="bracket-rounds">
      <div class="bracket-round-col">
        <div class="round-header">Semifinals (Bo3)</div>
        ${semis.map((m) => match(m, false)).join('')}
      </div>
      <div class="bracket-round-col">
        <div class="round-header">Grand final</div>
        ${finals.map((m) => match(m, true)).join('')}
      </div>
    </div>
  `;
}

function renderModularitySummaryHtml(): string {
  const count = Object.values(enabledModules).filter(Boolean).length;
  const list: string[] = [];
  if (enabledModules.tables) list.push('Tables and room layout');
  if (enabledModules.library) list.push('Game library');
  if (enabledModules.events) list.push('Game nights and RSVP');
  if (enabledModules.tournaments) list.push('Tournaments and brackets');

  return `
    <div class="config-summary">
      <h4>${count === 0 ? 'Nothing switched on' : `Your setup: ${count} of 4`}</h4>
      <p>One venue, one set of records. Switching a capability off doesn't cost you the data behind it.</p>
      <ul class="config-list">
        ${list.map((item) => `<li>${icon('check')}<span>${item}</span></li>`).join('')}
        ${count === 0 ? '<li class="is-empty">Switch something on to see the setup.</li>' : ''}
      </ul>
      <div class="config-price">
        $${MONTHLY_PRICE_USD} / month <span>or $${ANNUAL_PRICE_USD} / year — the price is the same whichever you switch on</span>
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

const ARCHETYPES: { kind: VenueArchetype; eyebrow: string; title: string; body: string }[] = [
  {
    kind: 'cafe',
    eyebrow: 'Board game cafés',
    title: 'Turn tables over without losing the shelf',
    body: 'Guests browse the library from the table, so staff stop reciting player counts. Every box that goes out is logged against the table it went to.',
  },
  {
    kind: 'wargaming',
    eyebrow: 'Wargaming clubs',
    title: 'Nobody arrives with 2,000 points and no board',
    body: 'Book a 6×4 with the terrain on it, not just "a table". League standings publish themselves as results come in.',
  },
  {
    kind: 'tcg',
    eyebrow: 'Card game stores',
    title: 'Run Friday Night Magic without the clipboard',
    body: 'Seat pairings onto real table numbers, and show your EventLink code beside them so you stay WPN-compliant.',
  },
  {
    kind: 'rpg',
    eyebrow: 'RPG rooms',
    title: 'A room, a GM, and six seats that stay booked',
    body: 'Recurring campaign slots hold the room and the seats week after week, so a player dropping out is visible before the session starts.',
  },
];

export function renderLandingPageView(): string {
  const activeTablesCount = tables.filter((t) => t.status === 'in_play' || t.status === 'reserved').length;

  return `
    ${renderPublicHeaderHtml()}

    <!-- 1. Hero -->
    <section class="hero-section">
      <div class="hero-glow"></div>
      <div class="container hero-content">
        <div class="glow-badge">Built for game stores, cafés, and clubs</div>
        <h1 class="hero-title">
          Run the whole game night from one place.
          <span>Your players just tap a link.</span>
        </h1>
        <p class="hero-desc">
          Tables, game library, weekly nights, and tournament brackets for Friendly Local Game Stores,
          board game cafés, tabletop clubs, and TCG shops. Nothing for your community to install —
          what you share opens straight in WhatsApp, Telegram, and Discord.
        </p>
        <div class="hero-ctas">
          <a href="#demo" class="btn btn-primary">${icon('table')}<span>See a venue running</span></a>
          <a href="/register" class="btn btn-secondary">${icon('arrow-right')}<span>Set up my venue</span></a>
        </div>
        <p class="hero-footnote">
          $${MONTHLY_PRICE_USD}/month. Free for student and non-profit clubs. Money back within ${MONTHLY_REFUND_DAYS} days.
        </p>
      </div>
    </section>

    <!-- 2. The demo, up front: it argues better than a feature list -->
    <section id="demo" class="showcase-section">
      <div class="container">
        <div class="section-header">
          <div class="section-tag">Interactive demo</div>
          <h2 class="section-title">A Tuesday night, mid-service</h2>
          <p class="section-subtitle">
            A worked demo venue, modelled on a real Limerick store's published schedule.
            Move around it: seat a walk-in, filter the shelf by player count, RSVP to a night, follow a bracket.
          </p>
        </div>

        <div class="showcase-frame">
          <div class="showcase-topbar">
            <div class="venue-badge">
              <div class="venue-avatar">TG</div>
              <div class="venue-info">
                <h3>The Gathering — Limerick <span class="demo-tag">Demo</span></h3>
                <p>${iconLabel('pin', '13 Thomas St')} ${iconLabel('clock', '11:00 – 23:00')}</p>
              </div>
            </div>
            <div class="tab-nav" role="tablist">
              <button class="tab-btn active" data-tab="floorplan" role="tab">${icon('table')}<span>Floor</span></button>
              <button class="tab-btn" data-tab="games" role="tab">${icon('game-box')}<span>Library</span></button>
              <button class="tab-btn" data-tab="events" role="tab">${icon('calendar')}<span>Nights</span></button>
              <button class="tab-btn" data-tab="bracket" role="tab">${icon('trophy')}<span>Bracket</span></button>
            </div>
          </div>

          <div class="showcase-body">
            <div id="view-floorplan" class="showcase-view">
              <div class="view-head">
                <div>
                  <h4>The floor right now</h4>
                  <p><span id="occupancy-stat">${activeTablesCount}/${tables.length} tables active</span> across Main Hall, the Wargaming Zone, and the RPG room</p>
                </div>
                <div class="status-legend">
                  <span class="legend-available"><i class="gt-dot"></i>Free</span>
                  <span class="legend-in_play"><i class="gt-dot"></i>In play</span>
                  <span class="legend-reserved"><i class="gt-dot"></i>Held</span>
                </div>
              </div>
              <div class="table-grid" id="floorplan-container">${renderFloorplanHtml()}</div>
            </div>

            <div id="view-games" class="showcase-view" style="display: none;">
              <div class="view-head">
                <div>
                  <h4>What's on the shelf</h4>
                  <p>What a guest sees when they scan the card on their table</p>
                </div>
                <div class="library-controls">
                  <label class="search-field">
                    ${icon('search')}
                    <input type="search" id="game-search" placeholder="Search the shelf" aria-label="Search the game library" />
                  </label>
                  <div class="filter-chips" role="group" aria-label="Filter by player count">
                    <button class="filter-chip active" data-players="all">Any</button>
                    <button class="filter-chip" data-players="2">2</button>
                    <button class="filter-chip" data-players="4">4</button>
                    <button class="filter-chip" data-players="6">6</button>
                  </div>
                </div>
              </div>
              <div class="game-grid" id="games-container">${renderGameLibraryHtml()}</div>
            </div>

            <div id="view-events" class="showcase-view" style="display: none;">
              <div class="view-head">
                <div>
                  <h4>This week's nights</h4>
                  <p>Each one is a link you paste into the group chat. RSVP here to see it move.</p>
                </div>
              </div>
              <div class="events-list" id="events-container">${renderEventsHtml()}</div>
            </div>

            <div id="view-bracket" class="showcase-view" style="display: none;">
              <div class="view-head">
                <div>
                  <h4>Saturday's Modern tournament</h4>
                  <p>Every match sits on a real table number, so players know where to go</p>
                </div>
              </div>
              ${renderBracketHtml()}
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 3. What it runs: the model, the modules, and who each suits -->
    <section class="modularity-section">
      <div class="container">
        <div class="section-header">
          <div class="section-tag">What you switch on</div>
          <h2 class="section-title">Start with one night. Add the rest when it earns it.</h2>
          <p class="section-subtitle">
            Everything hangs off the one thing your venue can't make more of: a table.
            Take only the parts you need — the price doesn't change either way.
          </p>
        </div>

        <div class="modularity-grid">
          <div class="module-toggles">
            <div class="module-toggle-item enabled" data-module="tables">
              <div class="module-scene">${moduleScene('tables')}</div>
              <div class="module-copy">
                <h4>Tables and rooms</h4>
                <p>4×4s, 6×4 boards, private rooms. Who's on them, who's holding them.</p>
              </div>
              <div class="toggle-switch on" role="switch" aria-checked="true"></div>
            </div>
            <div class="module-toggle-item enabled" data-module="library">
              <div class="module-scene">${moduleScene('library')}</div>
              <div class="module-copy">
                <h4>Game library</h4>
                <p>Player counts, play time, shelf codes, and what came back damaged.</p>
              </div>
              <div class="toggle-switch on" role="switch" aria-checked="true"></div>
            </div>
            <div class="module-toggle-item enabled" data-module="events">
              <div class="module-scene">${moduleScene('events')}</div>
              <div class="module-copy">
                <h4>Nights and RSVP</h4>
                <p>Weekly templates and one shareable link per night.</p>
              </div>
              <div class="toggle-switch on" role="switch" aria-checked="true"></div>
            </div>
            <div class="module-toggle-item enabled" data-module="tournaments">
              <div class="module-scene">${moduleScene('tournaments')}</div>
              <div class="module-copy">
                <h4>Tournaments</h4>
                <p>Knockout and round-robin, with matches seated on real tables.</p>
              </div>
              <div class="toggle-switch on" role="switch" aria-checked="true"></div>
            </div>
          </div>
          <div id="modularity-summary">${renderModularitySummaryHtml()}</div>
        </div>

        <div class="archetype-grid">
          ${ARCHETYPES.map(
            (a) => `
            <article class="archetype-card">
              <div class="archetype-figure">${venueArchetypeScene(a.kind)}</div>
              <div class="archetype-body">
                <div class="archetype-eyebrow">${a.eyebrow}</div>
                <h3>${a.title}</h3>
                <p>${a.body}</p>
              </div>
            </article>
          `
          ).join('')}
        </div>
      </div>
    </section>

    <!-- 4. The counter -->
    <section class="operator-preview-section">
      <div class="container">
        <div class="section-header">
          <div class="section-tag">Behind the counter</div>
          <h2 class="section-title">Built for someone standing up, mid-shift</h2>
          <p class="section-subtitle">
            The staff view is one screen: what's on tonight, what's free, and the two or three things
            you actually do between customers.
          </p>
        </div>

        <div class="operator-grid">
          <div class="operator-panel">
            <div class="panel-head">
              <h4>Tonight</h4>
              <span class="status-pill status-in_play">${activeTablesCount}/${tables.length} tables active</span>
            </div>
            <div class="schedule-row">
              <div>
                <div class="schedule-title">Monday Social Board Games</div>
                <div class="schedule-meta">18:00 – 22:30 · 16 confirmed · Tables 1–4 held</div>
              </div>
              <span class="status-pill status-reserved">In 2h</span>
            </div>
            <div class="schedule-row">
              <div>
                <div class="schedule-title">Curse of Strahd (private)</div>
                <div class="schedule-meta">19:00 – 22:30 · 6 confirmed · The Dungeon</div>
              </div>
              <span class="status-pill status-reserved">Held</span>
            </div>
            <div class="schedule-row">
              <div>
                <div class="schedule-title">Walk-in 40k</div>
                <div class="schedule-meta">Since 16:15 · Wargaming 1</div>
              </div>
              <span class="status-pill status-in_play">In play</span>
            </div>
          </div>

          <div class="operator-panel operator-actions">
            <div class="panel-head">
              <h4>One tap</h4>
              <span class="panel-hint">What you press between customers</span>
            </div>
            <div class="quick-grid">
              <button class="quick-btn" data-action="assign-walkin">${icon('table')}<span>Seat a walk-in</span></button>
              <button class="quick-btn" data-action="copy-link">${icon('whatsapp')}<span>Copy tonight's link</span></button>
              <a class="quick-btn" href="/manage/venue/the-gathering">${icon('settings')}<span>Full console</span></a>
              <a class="quick-btn" href="${DEMO_VENUE_PATH}/print-tables">${icon('printer')}<span>Print table cards</span></a>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 5. Where the community already is -->
    <section class="dispatch-section">
      <div class="container">
        <div class="section-header">
          <div class="section-tag">Paste, don't port</div>
          <h2 class="section-title">Your community doesn't move. The link does.</h2>
          <p class="section-subtitle">
            No app to download, no account to make before someone can look. The pages you share open
            in the chat your players already use, and they only sign in when they actually reply.
          </p>
        </div>

        <div class="dispatch-grid">
          <article class="dispatch-card">
            <div class="dispatch-figure">${moduleScene('dispatch')}</div>
            <h3>One link per night</h3>
            <p>Copy a mobile-ready card straight into your WhatsApp, Telegram, or Discord announcement channel.</p>
            <div class="dispatch-marks">
              ${icon('whatsapp', { size: 22, title: 'WhatsApp' })}
              ${icon('telegram', { size: 22, title: 'Telegram' })}
              ${icon('discord', { size: 22, title: 'Discord' })}
            </div>
          </article>

          <article class="dispatch-card">
            <div class="dispatch-icon">${icon('tag', { size: 26 })}</div>
            <h3>Sits beside EventLink, not on top of it</h3>
            <p>Show your official Wizards Companion code next to your own table allocations. We don't ask you to risk WPN compliance to use us.</p>
          </article>

          <article class="dispatch-card">
            <div class="dispatch-icon">${icon('shield', { size: 26 })}</div>
            <h3>Federation exports — planned</h3>
            <p>TRF rating files for chess arbiters and a Best Coast Pairings deep link for 40k army lists are on the roadmap. Not built yet, and we won't pretend otherwise.</p>
          </article>
        </div>

        <div class="ecosystem-grid">
          <article class="ecosystem-card">
            <header>
              <div class="ecosystem-mark">${icon('trophy', { size: 22 })}</div>
              <div>
                <div class="ecosystem-eyebrow">Tournaments</div>
                <h3>Competios.com</h3>
              </div>
            </header>
            <p>
              Create a tournament from your venue here; Competios holds the entries, fixtures, and standings.
              Single-elimination and round-robin today, with founder-assisted setup for your first one.
            </p>
            <p class="ecosystem-planned">
              Planned: Swiss pairing with table assignment, live public brackets, and FIDE/ICU TRF export.
            </p>
            <a class="ecosystem-link" href="https://competios.com" target="_blank" rel="noopener">
              <span>Competios.com</span>${icon('external')}
            </a>
          </article>

          <article class="ecosystem-card">
            <header>
              <div class="ecosystem-mark">${icon('players', { size: 22 })}</div>
              <div>
                <div class="ecosystem-eyebrow">Weekly nights</div>
                <h3>ToGethered.app</h3>
              </div>
            </header>
            <p>
              One link per game night that opens with no account, from WhatsApp, Telegram, Discord, or a
              plain browser. Players sign in only at the point of actually replying.
            </p>
            <p class="ecosystem-planned">
              Planned: a shared roster and attendance history across nights.
            </p>
            <a class="ecosystem-link" href="https://togethered.app" target="_blank" rel="noopener">
              <span>ToGethered.app</span>${icon('external')}
            </a>
          </article>
        </div>

        <p class="ecosystem-note">
          ${icon('link')}
          <span>Set your venue up once. The same venue carries across GameTable, Competios, and ToGethered — you don't re-enter it on each.</span>
        </p>
      </div>
    </section>

    <!-- 6. Pricing -->
    <section id="pricing" class="pricing-section">
      <div class="container">
        <div class="section-header">
          <div class="section-tag">Pricing</div>
          <h2 class="section-title">$${MONTHLY_PRICE_USD} a month. That's the whole thing.</h2>
          <p class="section-subtitle">
            No cut of your door money, no per-player fee, no paying to skip a waitlist. If it doesn't
            earn its place, you get your money back.
          </p>
        </div>

        <div class="pricing-grid">
          <div class="pricing-card">
            <div>
              <span class="plan-tag">Clubs and societies</span>
              <h3 class="plan-name">Community</h3>
              <p class="plan-for">University gaming societies, school clubs, and non-profit groups.</p>
              <div class="pricing-price">$0 <span>forever</span></div>
              <ul class="pricing-features">
                <li>Public club profile</li>
                <li>Weekly recurring schedule</li>
                <li>Shareable RSVP links</li>
                <li>Single-elimination brackets</li>
                <li>Set it up yourself</li>
              </ul>
            </div>
            <a href="/register" class="btn btn-secondary">Start free</a>
          </div>

          <div class="pricing-card featured">
            <div>
              <span class="plan-tag is-featured">Stores, cafés, and gaming centres</span>
              <h3 class="plan-name">Business</h3>
              <p class="plan-for">Friendly Local Game Stores, board game cafés, and dedicated gaming venues.</p>
              <div class="pricing-price">${monthlyPriceLabel()} <span>/ month</span></div>
              <p class="plan-alt">${annualOfferLine()}</p>
              <ul class="guarantee-list">
                <li>${icon('shield')}<span><strong>${MONTHLY_REFUND_DAYS} days</strong> money back on monthly</span></li>
                <li>${icon('shield')}<span><strong>${ANNUAL_REFUND_DAYS} days</strong> money back on annual</span></li>
              </ul>
              <ul class="pricing-features">
                <li>Everything in Community</li>
                <li>Table and room layouts</li>
                <li>Game library and condition tracking</li>
                <li>Tournament results and table allocation</li>
                <li>The staff console</li>
                <li>Up to 100 players per event</li>
                <li><strong>We set your venue up in person (Limerick &amp; Dublin)</strong></li>
              </ul>
            </div>
            <a href="/register" class="btn btn-primary">Start Business — $${MONTHLY_PRICE_USD}/month</a>
          </div>
        </div>
      </div>
    </section>

    <!-- 7. The ask -->
    <section id="outreach" class="outreach-section">
      <div class="container">
        <div class="outreach-card">
          <div class="glow-badge">Early access</div>
          <h2>I'll set up your first game night with you.</h2>
          <p>
            Personally, for the next ${PERSONAL_SETUP_PLACES} venues. I'll build your table layout, import your
            game library, and be there on the night to make sure it runs. If it doesn't save you an hour of
            hassle, don't pay for the second month.
          </p>
          <div class="outreach-ctas">
            <a href="mailto:alex@sneat.co?subject=GameTable%20setup" class="btn btn-primary">
              ${icon('mail')}<span>Email me — alex@sneat.co</span>
            </a>
            <a href="/register" class="btn btn-secondary">
              ${icon('building')}<span>Set up my venue</span>
            </a>
          </div>
        </div>
      </div>
    </section>

    ${renderPublicFooterHtml()}
  `;
}

export function attachLandingPageEvents(): void {
  // Demo tab switching.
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

  const refreshLibrary = () => {
    const container = document.getElementById('games-container');
    if (container) {
      container.innerHTML = renderGameLibraryHtml();
      attachLibraryResetButton();
    }
  };

  function attachLibraryResetButton(): void {
    document.getElementById('reset-game-filters')?.addEventListener('click', () => {
      searchQuery = '';
      selectedPlayerFilter = null;
      const input = document.getElementById('game-search') as HTMLInputElement | null;
      if (input) input.value = '';
      document.querySelectorAll('.filter-chip').forEach((c) => c.classList.remove('active'));
      document.querySelector('.filter-chip[data-players="all"]')?.classList.add('active');
      refreshLibrary();
    });
  }
  attachLibraryResetButton();

  const searchInput = document.getElementById('game-search') as HTMLInputElement | null;
  searchInput?.addEventListener('input', (e) => {
    searchQuery = (e.target as HTMLInputElement).value;
    refreshLibrary();
  });

  document.querySelectorAll('.filter-chip').forEach((chip) => {
    chip.addEventListener('click', (e) => {
      document.querySelectorAll('.filter-chip').forEach((c) => c.classList.remove('active'));
      const target = e.currentTarget as HTMLElement;
      target.classList.add('active');
      const val = target.dataset.players;
      selectedPlayerFilter = val === 'all' ? null : parseInt(val || '0', 10);
      refreshLibrary();
    });
  });

  // Capability toggles.
  document.querySelectorAll('.module-toggle-item').forEach((item) => {
    item.addEventListener('click', (e) => {
      const target = e.currentTarget as HTMLElement;
      const mod = target.dataset.module as keyof typeof enabledModules;
      if (!mod) return;
      enabledModules[mod] = !enabledModules[mod];
      target.classList.toggle('enabled', enabledModules[mod]);
      const sw = target.querySelector('.toggle-switch');
      sw?.classList.toggle('on', enabledModules[mod]);
      sw?.setAttribute('aria-checked', String(enabledModules[mod]));
      const summaryEl = document.getElementById('modularity-summary');
      if (summaryEl) summaryEl.innerHTML = renderModularitySummaryHtml();
    });
  });

  const refreshOccupancy = () => {
    const occEl = document.getElementById('occupancy-stat');
    if (!occEl) return;
    const activeCount = tables.filter((t) => t.status === 'in_play' || t.status === 'reserved').length;
    occEl.innerText = `${activeCount}/${tables.length} tables active`;
  };

  document.querySelectorAll('.rsvp-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const target = e.currentTarget as HTMLElement;
      const ev = events.find((item) => item.id === target.dataset.eventId);
      if (!ev) return;
      if (ev.currentRsvpCount >= ev.maxSeats) {
        showToast(`${ev.title} is full (${ev.maxSeats}/${ev.maxSeats}).`);
        return;
      }
      ev.currentRsvpCount += 1;
      ev.rsvps = ev.rsvps || [];
      ev.rsvps.push('You (Guest)');
      showToast(`You're in for ${ev.title}.`);
      const container = document.getElementById('events-container');
      if (container) {
        container.innerHTML = renderEventsHtml();
        attachLandingPageEvents();
      }
      refreshOccupancy();
    });
  });

  document.querySelectorAll('.share-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const target = e.currentTarget as HTMLElement;
      const title = target.dataset.eventTitle || 'Game night';
      const text = `${title} at The Gathering, Limerick. Tables, RSVP, and what's on: https://gametable.space${DEMO_VENUE_PATH}`;
      navigator.clipboard.writeText(text).then(() => {
        showToast('Copied. Paste it into WhatsApp, Telegram, or Discord.');
      });
    });
  });

  document.querySelectorAll('.quick-btn[data-action]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const action = (e.currentTarget as HTMLElement).dataset.action;
      if (action === 'assign-walkin') {
        const freeTable = tables.find((t) => t.status === 'available');
        if (!freeTable) {
          showToast('Every table is taken or held.');
          return;
        }
        freeTable.status = 'in_play';
        freeTable.currentGame = 'Walk-in casual play';
        freeTable.playersSeated = 4;
        showToast(`Walk-in seated at ${freeTable.name}.`);
        const container = document.getElementById('floorplan-container');
        if (container) container.innerHTML = renderFloorplanHtml();
        refreshOccupancy();
      } else if (action === 'copy-link') {
        navigator.clipboard.writeText(`https://gametable.space${DEMO_VENUE_PATH}`).then(() => {
          showToast("Copied tonight's link.");
        });
      }
    });
  });

  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener('click', (e) => {
      e.preventDefault();
      const href = (e.currentTarget as HTMLAnchorElement).getAttribute('href');
      if (href && href !== '#') {
        document.querySelector(href)?.scrollIntoView({ behavior: 'smooth' });
      }
    });
  });
}
