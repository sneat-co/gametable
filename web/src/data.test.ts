import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  INITIAL_TABLES,
  INITIAL_GAMES,
  INITIAL_EVENTS,
  INITIAL_BRACKET,
  THE_GATHERING_SPACE,
} from './data.ts';
import { exportToTRF } from './contracts/competios.ts';
import { formatWhatsAppShareText, formatDiscordShareMarkdown, generateGoogleCalendarUrl } from './contracts/dispatch.ts';
import { renderVenuesListView } from './views/venues-list.ts';
import { renderVenuePortalView } from './views/venue-portal.ts';
import {
  renderOperatorConsoleView,
  getGametableSpaces,
  NON_GAMING_USER_SPACES,
} from './views/operator-console.ts';
import {
  getVenueBySlug,
  registerVenue,
  createVenueRecordFromRegistration,
  getVenueTables,
  updateVenueTable,
} from './venue-registry.ts';
import { isSneatAuthenticated, type SneatUser } from './auth.ts';

const auth = vi.hoisted(() => ({ profile: null as SneatUser | null }));

vi.mock('./auth.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./auth.ts')>()),
  getSneatAuthUser: () => auth.profile,
  isSneatAuthenticated: () => Boolean(auth.profile),
}));

const TEST_USER: SneatUser = {
  uid: 'usr_test_alex',
  email: 'alex@sneat.co',
  displayName: 'Alexander Trakhimenok',
  role: 'venue_owner',
  spaceIds: ['space-gathering-limerick'],
};

// vitest's default 'node' environment has no `localStorage` global. The
// Competios link table and read cache are localStorage-backed, so the tab
// tests below need the same minimal in-memory stand-in the other suites use.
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

describe('GameTable Domain Data & Models', () => {
  it('should define valid tables as Assetus assets with assetId, dimensions, condition, and status', () => {
    expect(INITIAL_TABLES.length).toBeGreaterThan(0);
    INITIAL_TABLES.forEach((table) => {
      expect(table.id).toBeDefined();
      expect(table.assetId).toBeDefined();
      expect(table.assetId.startsWith('asset-tbl-')).toBe(true);
      expect(table.name).toBeDefined();
      expect(['standard_4x4', 'wargame_6x4', 'rpg_round', 'booth_6top']).toContain(table.type);
      expect(['available', 'reserved', 'in_play', 'maintenance']).toContain(table.status);
      expect(['Mint', 'Good', 'Worn']).toContain(table.condition);
      expect(table.capacity).toBeGreaterThan(0);
    });
  });

  it('should define valid game library items with complexity and player counts', () => {
    expect(INITIAL_GAMES.length).toBeGreaterThan(0);
    INITIAL_GAMES.forEach((game) => {
      expect(game.id).toBeDefined();
      expect(game.title).toBeDefined();
      expect(game.minPlayers).toBeGreaterThanOrEqual(1);
      expect(game.maxPlayers).toBeGreaterThanOrEqual(game.minPlayers);
      expect(['Light / Party', 'Medium / Strategy', 'Heavy / Expert']).toContain(game.complexity);
      expect(['Mint', 'Good', 'Worn']).toContain(game.condition);
      expect(game.copies).toBeGreaterThan(0);
      expect(game.availableCopies).toBeLessThanOrEqual(game.copies);
    });
  });

  it('should define The Gathering as a dedicated Spaceus Space in Firestore', () => {
    expect(THE_GATHERING_SPACE.spaceId).toBe('space-gathering-limerick');
    expect(THE_GATHERING_SPACE.firestorePath).toBe('/spaces/space-gathering-limerick');
    expect(THE_GATHERING_SPACE.website).toBe('https://www.gathering.ie');
    expect(THE_GATHERING_SPACE.city).toBe('Limerick');
    expect(THE_GATHERING_SPACE.activeModules).toContain('calendarius');
    expect(THE_GATHERING_SPACE.activeModules).toContain('assetus');
    expect(THE_GATHERING_SPACE.activeModules).toContain('competios');
  });

  it('should define Calendarius happenings grabbed from gathering.ie with asset bindings', () => {
    expect(INITIAL_EVENTS.length).toBeGreaterThanOrEqual(6);
    INITIAL_EVENTS.forEach((happening) => {
      expect(happening.id).toBeDefined();
      expect(happening.spaceId).toBe('space-gathering-limerick');
      expect(happening.firestorePath).toBe(`/spaces/space-gathering-limerick/happenings/${happening.id}`);
      expect(happening.maxSeats).toBeGreaterThan(0);
      expect(happening.currentRsvpCount).toBeLessThanOrEqual(happening.maxSeats);
      expect(happening.allocatedAssetIds.length).toBeGreaterThan(0);
      expect(happening.allocatedTables.length).toBeGreaterThan(0);
    });

    const titles = INITIAL_EVENTS.map((e) => e.title);
    expect(titles.some((t) => t.includes('Regional Qualifier') || t.includes('RCQ'))).toBe(true);
    expect(titles.some((t) => t.includes('Battletech'))).toBe(true);
    expect(titles.some((t) => t.includes('Board Games Monday'))).toBe(true);
    expect(titles.some((t) => t.includes('Pokemon'))).toBe(true);
  });

  it('should define a valid knockout tournament bracket with match table numbers', () => {
    expect(INITIAL_BRACKET.length).toBeGreaterThan(0);
    INITIAL_BRACKET.forEach((match) => {
      expect(match.id).toBeDefined();
      expect(match.tableNumber).toBeDefined();
      expect(match.playerA).toBeDefined();
      expect(match.playerB).toBeDefined();
      expect(match.winner).toBeDefined();
      expect(match.status).toBe('completed');
    });
  });
});

describe('Sneat Ecosystem Contracts & Exporters', () => {
  it('should generate valid standard FIDE/ICU TRF export format', () => {
    const trf = exportToTRF({
      tournamentId: 'tourn-1',
      spaceId: 'the-gathering',
      title: 'Limerick Rapid Chess Open',
      gameTitle: 'Chess',
      format: 'single_elimination',
      status: 'completed',
      winnerId: 'p1',
      createdAt: '2026-08-18',
      entrants: [
        { id: 'p1', name: 'Alexander Trakhimenok', score: 3.0 },
        { id: 'p2', name: 'Sean Fitzgerald', score: 2.0 },
        { id: 'p3', name: 'Eoin McCarthy', score: 1.0 },
        { id: 'p4', name: 'Cian O’Donnell', score: 0.0 },
      ],
      rounds: [
        {
          roundNumber: 1,
          name: 'Semifinals',
          matches: [
            { matchId: 'm1', tableNumber: 'Table 1', playerAId: 'p1', playerBId: 'p4', isComplete: true },
            { matchId: 'm2', tableNumber: 'Table 2', playerAId: 'p2', playerBId: 'p3', isComplete: true },
          ],
        },
        {
          roundNumber: 2,
          name: 'Finals',
          matches: [
            { matchId: 'm3', tableNumber: 'Table 1', playerAId: 'p1', playerBId: 'p2', isComplete: true },
          ],
        },
      ],
    });

    expect(trf).toContain('012 Limerick Rapid Chess Open');
    expect(trf).toContain('Alexander Trakhimenok');
    expect(trf).toContain('Sean Fitzgerald');
    expect(trf).toContain('001    1 m');
  });

  it('should format clean WhatsApp share cards with venue, timing, and direct seat links', () => {
    const shareText = formatWhatsAppShareText({
      venueName: 'The Gathering',
      eventTitle: 'Board Games Monday Night',
      dayAndTime: 'Monday at 6:00 PM',
      location: '13 Thomas St, Limerick',
      eventUrl: 'https://gametable.space/v/the-gathering',
      confirmedCount: 16,
      maxSeats: 32,
    });

    expect(shareText).toContain('🎲 *Board Games Monday Night*');
    expect(shareText).toContain('*The Gathering*');
    expect(shareText).toContain('📍 13 Thomas St, Limerick');
    expect(shareText).toContain('https://gametable.space/v/the-gathering');
  });

  it('should format Discord markdown event posts', () => {
    const discordMd = formatDiscordShareMarkdown({
      venueName: 'The Gathering',
      eventTitle: 'Warhammer 40k Thursday Clash',
      dayAndTime: 'Thursday at 6:00 PM',
      location: '13 Thomas St, Limerick',
      eventUrl: 'https://gametable.space/v/the-gathering',
      confirmedCount: 8,
      maxSeats: 16,
    });

    expect(discordMd).toContain('Warhammer 40k Thursday Clash');
    expect(discordMd).toContain('The Gathering');
    expect(discordMd).toContain('https://gametable.space/v/the-gathering');
  });

  it('should generate valid Google Calendar web URLs', () => {
    const gcalUrl = generateGoogleCalendarUrl(
      'MTG Regional Championship Qualifier',
      'Sanctioned Magic Modern tournament at The Gathering',
      '13 Thomas St, Limerick',
      '2026-08-22T10:00:00Z',
      '2026-08-22T18:00:00Z'
    );

    expect(gcalUrl).toContain('calendar.google.com/calendar/render');
    expect(gcalUrl).toContain('text=MTG+Regional+Championship+Qualifier');
  });
});

describe('Venue Registry, Public Portals & Sneat Auth Gate', () => {
  beforeEach(() => {
    auth.profile = TEST_USER;
  });

  it('should return real venue data for canonical venues (The Gathering)', () => {
    const venue = getVenueBySlug('the-gathering');
    expect(venue).not.toBeNull();
    expect(venue?.name).toBe('The Gathering');
    expect(venue?.city).toBe('Limerick');
    expect(venue?.tableCount).toBe(8);
    expect(venue?.happenings.length).toBeGreaterThanOrEqual(6);
  });

  it('should return NULL for uncreated venues (e.g. the-gaming-guild-test-2) and render 404', () => {
    const venue = getVenueBySlug('the-gaming-guild-test-2');
    expect(venue).toBeNull();

    const portalHtml = renderVenuePortalView('the-gaming-guild-test-2');
    expect(portalHtml).toContain('Space Not Registered');
    expect(portalHtml).toContain('Venue Space Not Found');
    expect(portalHtml).toContain('gametable.space/venue/the-gaming-guild-test-2');
    expect(portalHtml).toContain('/register?slug=the-gaming-guild-test-2');
    // Must NOT contain dummy Gathering events
    expect(portalHtml).not.toContain('Regional Qualifier');
  });

  it('should dynamically register a venue, list it on /venues, and render its real calendar', () => {
    const newVenue = createVenueRecordFromRegistration({
      name: 'The Gaming Guild Test 1',
      slug: 'the-gaming-guild-test-1',
      city: 'Limerick',
      address: '100 O’Connell St, Limerick',
      type: 'FLGS & Board Game Café',
      tableCount: 10,
      gameCount: 180,
      eventTitle: 'Wednesday Board Game Fiesta',
      eventDay: 'Wednesday',
    });
    registerVenue(newVenue);

    // 1. Check registry lookup
    const lookup = getVenueBySlug('the-gaming-guild-test-1');
    expect(lookup).not.toBeNull();
    expect(lookup?.name).toBe('The Gaming Guild Test 1');
    expect(lookup?.city).toBe('Limerick');
    expect(lookup?.tableCount).toBe(10);
    expect(lookup?.tables.length).toBe(10);
    expect(lookup?.happenings[0].title).toBe('Wednesday Board Game Fiesta');
    expect(lookup?.happenings[0].dayOfWeek).toBe('Wednesday');

    // 2. Check /venues directory lists it
    const venuesListHtml = renderVenuesListView();
    expect(venuesListHtml).toContain('The Gaming Guild Test 1');
    expect(venuesListHtml).toContain('/venue/the-gaming-guild-test-1');
    expect(venuesListHtml).toContain('Limerick');
    // The directory shows the venue's table count on the card, both as the
    // status pill and in the stat row.
    expect(venuesListHtml).toContain('10 tables');
    expect(venuesListHtml).toContain('<strong>10</strong> tables');

    // 3. Check /v/:slug portal renders real venue and real calendar
    const portalHtml = renderVenuePortalView('the-gaming-guild-test-1');
    expect(portalHtml).toContain('The Gaming Guild Test 1');
    expect(portalHtml).toContain('Wednesday Board Game Fiesta');
    expect(portalHtml).toContain('Every Wednesday');
    expect(portalHtml).toContain('10 Dedicated Gaming Tables');
    expect(portalHtml).toContain('100 O’Connell St, Limerick');
  });

  it('should require Sneat login before entering Dashboard / Operator console', () => {
    // Log out user
    auth.profile = null;
    expect(isSneatAuthenticated()).toBe(false);

    // Render operator console while logged out
    const loggedOutHtml = renderOperatorConsoleView();
    expect(loggedOutHtml).toContain('Sign in to Venue Dashboard');
    expect(loggedOutHtml).toContain('<sneat-sign-in providers="google.com" email');
    expect(loggedOutHtml).not.toContain('sneat-ionic-app');

    // Log in user
    auth.profile = TEST_USER;
    expect(isSneatAuthenticated()).toBe(true);

    // Render operator console while logged in
    const loggedInHtml = renderOperatorConsoleView();
    expect(loggedInHtml).toContain('sneat-ionic-app');
    expect(loggedInHtml).toContain('Alexander Trakhimenok');
    expect(loggedInHtml).toContain('Dashboard');
    expect(loggedInHtml).toContain('Tables');
    expect(loggedInHtml).toContain('Competitions');
    expect(loggedInHtml).toContain('Venue Settings');
    expect(loggedInHtml).toContain('Sign Out');
  });

  it('should render header button between Sign In and user profile name based on auth state', async () => {
    const { renderHeaderAuthButtonHtml } = await import('./auth.ts');

    // 1. Logged out state
    const loggedOutBtnHtml = renderHeaderAuthButtonHtml(null);
    expect(loggedOutBtnHtml).toContain('Sign In');
    expect(loggedOutBtnHtml).not.toContain('Alexander Trakhimenok');

    // 2. Logged in state
    const loggedInBtnHtml = renderHeaderAuthButtonHtml(TEST_USER);
    expect(loggedInBtnHtml).toContain('Alexander Trakhimenok');
    expect(loggedInBtnHtml).toContain('header-user-chip');
  });

  it('should strictly filter space selector to gametable spaceType only', () => {
    const allSpaces = NON_GAMING_USER_SPACES;
    expect(allSpaces.map((s) => s.spaceType)).toContain('family');
    expect(allSpaces.map((s) => s.spaceType)).toContain('work');
    expect(allSpaces.map((s) => s.spaceType)).toContain('personal');

    const gametableSpaces = getGametableSpaces();
    expect(gametableSpaces.length).toBeGreaterThanOrEqual(5);
    gametableSpaces.forEach((s) => {
      expect(s.spaceType).toBe('gametable');
    });
    expect(gametableSpaces.map((s) => s.name)).toContain('The Gathering');
    expect(gametableSpaces.map((s) => s.name)).toContain('The Trading Post');
    expect(gametableSpaces.map((s) => s.name)).not.toContain('Murphy Family Home');
    expect(gametableSpaces.map((s) => s.name)).not.toContain('Acme Software Team');
  });

  it('should require Sneat login on registration page before showing form', async () => {
    const { renderVenueRegistrationView } = await import('./views/venue-register.ts');
    
    // 1. Logged out state
    auth.profile = null;
    expect(isSneatAuthenticated()).toBe(false);
    const loggedOutHtml = renderVenueRegistrationView();
    expect(loggedOutHtml).toContain('Sign in to Register Your Venue');
    expect(loggedOutHtml).toContain('Step 1 of 2');
    expect(loggedOutHtml).toContain('<sneat-sign-in providers="google.com" email');
    expect(loggedOutHtml).not.toContain('reg-venue-name');

    // 2. Logged in state
    auth.profile = TEST_USER;
    expect(isSneatAuthenticated()).toBe(true);
    const loggedInHtml = renderVenueRegistrationView();
    expect(loggedInHtml).toContain('Register Your Gaming Venue');
    expect(loggedInHtml).toContain('Signed in as Space Owner');
    expect(loggedInHtml).toContain('Alexander Trakhimenok');
    expect(loggedInHtml).toContain('reg-venue-name');
    expect(loggedInHtml).toContain('reg-venue-slug');
    expect(loggedInHtml).toContain('reg-venue-country');
    expect(loggedInHtml).toContain('🇮🇪 Ireland');
    expect(loggedInHtml).toContain('🇬🇧 United Kingdom');
    expect(loggedInHtml).toContain('Community (Single Table)');
    expect(loggedInHtml).toContain('Free Forever');
    expect(loggedInHtml).toContain('Business');
    expect(loggedInHtml).toContain('$15');
    // First game night field must be removed from registration
    expect(loggedInHtml).not.toContain('reg-event-title');
    expect(loggedInHtml).not.toContain('Featured Weekly Game Night Title');
  });

  it('should support Community Free single table and Founding Pilot plans', () => {
    const freeVenue = createVenueRecordFromRegistration({
      name: 'Pop-up Tabletop Guild',
      slug: 'popup-guild',
      country: 'GB',
      city: 'London',
      plan: 'community_free',
    });
    expect(freeVenue.plan).toBe('community_free');
    expect(freeVenue.country).toBe('GB');
    expect(freeVenue.tableCount).toBe(1);
    expect(freeVenue.tables.length).toBe(1);

    const pilotVenue = createVenueRecordFromRegistration({
      name: 'Limerick FLGS',
      slug: 'limerick-flgs',
      country: 'IE',
      city: 'Limerick',
      plan: 'founding_pilot',
      tableCount: 12,
    });
    expect(pilotVenue.plan).toBe('founding_pilot');
    expect(pilotVenue.country).toBe('IE');
    expect(pilotVenue.tableCount).toBe(12);
    expect(pilotVenue.tables.length).toBe(12);
  });

  it('should generate valid Firestore viewer URLs for sneat-eur3-1 project', async () => {
    const { getFirestoreViewerUrl, getGcpFirestoreViewerUrl } = await import('./api/sneat-api.ts');
    
    const fbUrl = getFirestoreViewerUrl('space-gathering-limerick');
    expect(fbUrl).toContain('console.firebase.google.com/project/sneat-eur3-1/firestore/databases/-default-/data/~2Fspaces~2Fspace-gathering-limerick');

    const gcpUrl = getGcpFirestoreViewerUrl('space-gathering-limerick');
    expect(gcpUrl).toContain('console.cloud.google.com/firestore/databases/-default-/data/panel/spaces/space-gathering-limerick?project=sneat-eur3-1');

  });

  it('should report a failed registration as failed, not fabricate a space', async () => {
    const { provisionVenueToFirestoreDb } = await import('./api/sneat-api.ts');

    // No signed-in Firebase user in the test environment, so the call to
    // /v0/spaces/create_space cannot succeed. It must surface that instead of
    // returning a synthetic space id and a console link to a document that was
    // never written — see sneat-specs decision 0006.
    const result = await provisionVenueToFirestoreDb({
      name: 'The Gathering Limerick',
      slug: 'the-gathering',
      requestId: 'gt-venue-test-fixed-id',
      country: 'IE',
      city: 'Limerick',
      plan: 'founding_pilot',
    });

    expect(result.success).toBe(false);
    expect(result.spaceId).toBe('');
    expect(result.firestoreViewerUrl).toBe('');
    expect(result.error).toBeTruthy();
  });

  it('should support Google Analytics GA4 measurement ID and tracking helpers', async () => {
    const { GA_MEASUREMENT_ID, initGoogleAnalytics, trackPageView, trackEvent } = await import('./analytics.ts');
    expect(GA_MEASUREMENT_ID).toBe('G-9J8QVB3R87');
    expect(typeof initGoogleAnalytics).toBe('function');
    expect(typeof trackPageView).toBe('function');
    expect(typeof trackEvent).toBe('function');

    // Should execute safely without throwing in test environment
    initGoogleAnalytics();
    trackPageView('/venues', 'All Venues');
    trackEvent('venue_register_click', { plan: 'founding_pilot' });
  });

  it('should support contextual routing by venue slug and tab (/manage/venue/:slug/:tab)', () => {
    auth.profile = TEST_USER;

    // 1. Render settings tab for The Gathering
    const settingsHtml = renderOperatorConsoleView('the-gathering', 'settings');
    expect(settingsHtml).toContain('The Gathering');
    expect(settingsHtml).toContain('Connect Your Venue Bot');
    expect(settingsHtml).toContain('tab-content-settings');
    // This used to assert `https://t.me/TheGatheringVenueBot` was in the markup
    // — a link this view drew for EVERY venue out of a hardcoded fallback, and
    // a test that pinned the fabrication in place. The settings tab now renders
    // the bot panel in its loading state and says nothing about a bot until the
    // backend has answered for this venue's real Space id.
    expect(settingsHtml).not.toContain('TheGatheringVenueBot');
    expect(settingsHtml).toContain('telegram-bot-panel');

    // 2. Render calendar tab for The Gathering
    const calendarHtml = renderOperatorConsoleView('the-gathering', 'calendar');
    expect(calendarHtml).toContain('The Gathering');
    expect(calendarHtml).toContain('tab-content-calendar');
    expect(calendarHtml).toContain('+ New Event');

    // 3. Render tables tab for The Gathering
    const tablesHtml = renderOperatorConsoleView('the-gathering', 'tables');
    expect(tablesHtml).toContain('tab-content-tables');
    expect(tablesHtml).toContain('+ Add Gaming Table');
    expect(tablesHtml).toContain('Print QR Table Stands');

    // 4. Render library tab for The Gathering
    const libraryHtml = renderOperatorConsoleView('the-gathering', 'library');
    expect(libraryHtml).toContain('tab-content-library');
    expect(libraryHtml).toContain('+ New Game');
    expect(libraryHtml).toContain('/manage/venue/the-gathering/new-game');
  });

  it('should support adding, updating status, archiving, and restoring venue table assets', async () => {
    const {
      getVenueTables,
      addVenueTable,
      archiveVenueTable,
      restoreVenueTable,
      updateVenueTable,
    } = await import('./venue-registry.ts');

    const slug = 'the-gathering';
    const initialTables = getVenueTables(slug, false);
    const initialCount = initialTables.length;

    // 1. Add a new table asset
    const added = addVenueTable(slug, {
      name: 'Test Tournament Table',
      room: 'Main Hall',
      type: 'wargame_6x4',
      dimensions: '6ft x 4ft',
      capacity: 6,
      condition: 'Mint',
    });
    expect(added.name).toBe('Test Tournament Table');
    expect(added.type).toBe('wargame_6x4');
    expect(added.capacity).toBe(6);

    const afterAdd = getVenueTables(slug, false);
    expect(afterAdd.length).toBe(initialCount + 1);

    // 2. Update status to occupied with game and countdown deadline
    const updated = updateVenueTable(slug, added.id, {
      status: 'in_play',
      currentGame: 'Warhammer 40k',
      playersSeated: 2,
      sessionStartedAt: new Date().toISOString(),
      sessionUntil: new Date(Date.now() + 7200000).toISOString(),
    });
    expect(updated?.status).toBe('in_play');
    expect(updated?.currentGame).toBe('Warhammer 40k');
    expect(updated?.playersSeated).toBe(2);

    // 3. Archive table
    const archived = archiveVenueTable(slug, added.id);
    expect(archived).toBe(true);

    const activeAfterArchive = getVenueTables(slug, false);
    expect(activeAfterArchive.length).toBe(initialCount);

    const allAfterArchive = getVenueTables(slug, true);
    expect(allAfterArchive.length).toBe(initialCount + 1);
    const foundArchived = allAfterArchive.find((t) => t.id === added.id);
    expect(foundArchived?.isArchived).toBe(true);

    // 4. Restore table
    const restored = restoreVenueTable(slug, added.id);
    expect(restored).toBe(true);
    expect(getVenueTables(slug, false).length).toBe(initialCount + 1);
  });

  it('should isolate headers: public header on public views, no public header on operator/app views', async () => {
    const { renderLandingPageView } = await import('./views/landing-page.ts');
    const { renderVenuesListView } = await import('./views/venues-list.ts');
    const { renderVenuePortalView } = await import('./views/venue-portal.ts');
    const { renderTableQRView } = await import('./views/table-qr.ts');
    const { renderTablePrintView } = await import('./views/table-print.ts');

    // 1. Operator console has its own Ionic header, NO main-site-header
    auth.profile = TEST_USER;
    const operatorHtml = renderOperatorConsoleView('the-gathering', 'overview');
    expect(operatorHtml).toContain('ion-header');
    expect(operatorHtml).not.toContain('id="main-site-header"');
    expect(operatorHtml).not.toContain('id="main-site-footer"');

    // 2. Table companion and printable cards have NO main-site-header
    const tableQRPublic = renderTableQRView('the-gathering', 't1');
    expect(tableQRPublic).not.toContain('id="main-site-header"');

    const tablePrintHtml = renderTablePrintView('the-gathering');
    expect(tablePrintHtml).not.toContain('id="main-site-header"');

    // 3. Public landing, directory, and venue portal DO have main-site-header
    const landingHtml = renderLandingPageView();
    expect(landingHtml).toContain('id="main-site-header"');
    expect(landingHtml).toContain('id="main-site-footer"');

    const venuesHtml = renderVenuesListView();
    expect(venuesHtml).toContain('id="main-site-header"');
    expect(venuesHtml).toContain('id="main-site-footer"');

    const portalHtml = renderVenuePortalView('the-gathering');
    expect(portalHtml).toContain('id="main-site-header"');
    expect(portalHtml).toContain('id="main-site-footer"');
  });

  it('should never show the demo seed on a real venue\'s public Competitions tab', () => {
    const html = renderVenuePortalView('the-gathering', 'competitions');

    // Competios owns competition state. Until this venue has a linked Competios
    // Event, the honest answer is "none" — not INITIAL_COMPETITIONS, which
    // invents a sanctioned MTG qualifier with a "Pro Tour Invite + €500 Cash"
    // prize pool and attributes it to a real, named venue on a public page.
    expect(html).not.toContain('MTG Regional Championship Qualifier');
    expect(html).not.toContain('Pariah Nexus 2,000pt 40k Tournament');
    expect(html).not.toContain('Munster Rapid Chess Grand Prix');
    expect(html).not.toContain('Pro Tour Invite');
    expect(html).toContain('No competitions yet');

    // The old hardcoded bracket must be gone from this tab too
    expect(html).not.toContain('bracket-wrapper');
    expect(html).not.toContain('Semifinals');
    expect(html).not.toContain('Grand Final');
    expect(html).not.toContain('Eoin McCarthy');
    expect(html).not.toContain('David O’Brien');
  });

  it('should render the Competitions tab from a Competios read once the venue has one', async () => {
    const { linkVenueCompetiosPath, cacheVenueCompetitions, toCompetitionItem } = await import(
      './competios-competitions.ts'
    );
    const slug = 'the-gathering';
    linkVenueCompetiosPath(slug, '/events/the-gathering-lorcana-summer-cup');
    cacheVenueCompetitions(slug, [
      toCompetitionItem(
        {
          slug: 'the-gathering-lorcana-summer-cup',
          canonicalPath: '/events/the-gathering-lorcana-summer-cup',
          name: 'Lorcana Summer Cup',
          kind: 'tournament',
          otherSport: 'Disney Lorcana',
          status: 'published',
          version: 1,
          tournaments: [],
        },
        {
          slug: 'main',
          canonicalPath: '/events/the-gathering-lorcana-summer-cup/tournaments/main',
          name: 'Main Bracket',
          activityKey: 'organiser-scored',
          entryKind: 'individual',
          format: 'single-elimination',
          capacity: 8,
          admission: 'organiser-managed',
          lifecycle: 'published',
          status: 'active',
          version: 1,
          competitionVersion: 1,
          enrolledCount: 8,
          waitlistedCount: 0,
          price: {
            offerID: 'o', offerVersion: 1, amountMinor: 0, currency: 'EUR',
            chargeBasis: 'per-entry', offerChecksum: 'c', fulfilmentMode: 'at-venue',
          },
        },
      ),
    ]);

    const html = renderVenuePortalView(slug, 'competitions');
    expect(html).toContain('Main Bracket');
    expect(html).toContain('Disney Lorcana');
    expect(html).toContain('Single Elimination');
    expect(html).toContain('8/8 Players');
    expect(html).toContain('Free');
    expect(html).not.toContain('No competitions yet');
    // Nothing Competios does not carry is rendered.
    expect(html).not.toContain('Prize Pool');
    localStorage.clear();
  });

  it('should order competitions in-progress/upcoming ahead of completed, and render an honest empty state', async () => {
    const { saveVenueCompetitions } = await import('./venue-registry.ts');

    const testVenue = createVenueRecordFromRegistration({
      name: 'Competitions Order Test Venue',
      slug: 'competitions-order-test',
      city: 'Limerick',
      address: '1 Test St, Limerick',
      type: 'FLGS',
      tableCount: 4,
      gameCount: 20,
      eventTitle: 'Test Night',
      eventDay: 'Monday',
    });
    registerVenue(testVenue);
    const slug = testVenue.slug;

    // Deliberately out of order: completed, upcoming, in_progress
    saveVenueCompetitions(slug, [
      {
        id: 'comp-past',
        title: 'Wrapped Up Cup',
        gameTitle: 'Catan',
        format: 'Swiss',
        stage: 'Final results posted',
        status: 'completed',
        dateSchedule: 'Last Saturday',
        registeredPlayers: 8,
        maxPlayers: 8,
        allocatedTables: 'Table 1',
      },
      {
        id: 'comp-next',
        title: 'Next Weekend Open',
        gameTitle: 'Wingspan',
        format: 'Swiss',
        stage: 'Registration open',
        status: 'upcoming',
        dateSchedule: 'Next Saturday',
        registeredPlayers: 4,
        maxPlayers: 16,
        allocatedTables: 'Table 2',
      },
      {
        id: 'comp-now',
        title: 'Happening Right Now',
        gameTitle: 'Azul',
        format: 'Swiss',
        stage: 'Round 1 in progress',
        status: 'in_progress',
        dateSchedule: 'Today',
        registeredPlayers: 6,
        maxPlayers: 8,
        allocatedTables: 'Table 3',
      },
    ]);

    const html = renderVenuePortalView(slug, 'competitions');
    const nowIndex = html.indexOf('Happening Right Now');
    const nextIndex = html.indexOf('Next Weekend Open');
    const pastIndex = html.indexOf('Wrapped Up Cup');
    expect(nowIndex).toBeGreaterThan(-1);
    expect(nextIndex).toBeGreaterThan(-1);
    expect(pastIndex).toBeGreaterThan(-1);
    expect(nowIndex).toBeLessThan(nextIndex);
    expect(nextIndex).toBeLessThan(pastIndex);

    // Now the honest empty case: no competitions, no broken layout
    saveVenueCompetitions(slug, []);
    const emptyHtml = renderVenuePortalView(slug, 'competitions');
    expect(emptyHtml).toContain('No competitions yet');
    expect(emptyHtml).not.toContain('competition-card');
    expect(emptyHtml).toContain('id="main-site-footer"');
  });

  it('should render card titles as links, omit IDs on top of card titles, and render countdown timer for in-play tables', async () => {
    auth.profile = TEST_USER;

    // Setup an in-play table with countdown deadline
    const slug = 'the-gathering';
    const tables = getVenueTables(slug, false);
    const tableId = tables[0].id;
    updateVenueTable(slug, tableId, {
      status: 'in_play',
      currentGame: 'Settlers of Catan',
      playersSeated: 4,
      sessionStartedAt: new Date().toISOString(),
      sessionUntil: new Date(Date.now() + 3600000).toISOString(),
    });

    // 1. Check Operator Console (Dashboard and Tables tabs)
    const dashboardHtml = renderOperatorConsoleView(slug, 'overview');
    expect(dashboardHtml).toContain(`href="/manage/venue/${slug}/table/${tableId}"`);
    expect(dashboardHtml).toContain('session-timer-pill');
    expect(dashboardHtml).toContain('Settlers of Catan');
    // Ensure Ionic web components and 4/3/2/1 responsive column sizes
    expect(dashboardHtml).toContain('<ion-grid');
    expect(dashboardHtml).toContain('<ion-row');
    expect(dashboardHtml).toContain('size="12" size-sm="6" size-lg="4" size-xl="3"');
    expect(dashboardHtml).toContain('<ion-card class="table-ion-card');
    expect(dashboardHtml).toContain('<ion-card-header>');
    expect(dashboardHtml).toContain('<ion-card-title>');
    // Ensure no raw asset ID displayed above the title and no archive or settings buttons on cards
    expect(dashboardHtml).not.toContain(`<div style="font-family: var(--font-mono); font-size: 0.7rem; color: var(--accent-cyan);">${tables[0].assetId}</div>`);
    expect(dashboardHtml).not.toContain('btn-action-archive');
    expect(dashboardHtml).not.toContain('⚙️ Settings');

    const tablesTabHtml = renderOperatorConsoleView(slug, 'tables');
    expect(tablesTabHtml).toContain(`href="/manage/venue/${slug}/table/${tableId}"`);
    expect(tablesTabHtml).toContain('session-timer-pill');
    expect(tablesTabHtml).toContain('Settlers of Catan');
    expect(tablesTabHtml).toContain('<ion-grid');
    expect(tablesTabHtml).toContain('size="12" size-sm="6" size-lg="4" size-xl="3"');
    expect(tablesTabHtml).toContain('<ion-card class="table-ion-card');
    expect(tablesTabHtml).not.toContain(`<div style="font-family: var(--font-mono); font-size: 0.7rem; color: var(--accent-cyan);">${tables[0].assetId}</div>`);
    expect(tablesTabHtml).not.toContain('btn-action-archive');
    expect(tablesTabHtml).not.toContain('⚙️ Settings');

    // 2. Check Table Settings View
    const { renderTableSettingsView } = await import('./views/table-settings.ts');
    const tableSettingsHtml = renderTableSettingsView(slug, tableId);
    expect(tableSettingsHtml).toContain('Physical Asset Properties');
    expect(tableSettingsHtml).toContain('btn-archive-table-asset');
    expect(tableSettingsHtml).toContain('Danger Zone');
    expect(tableSettingsHtml).toContain(`href="/venue/${slug}/t/${tableId}"`);

    // 3. Check Calendar & Library & Competitions tabs for title links and Ionic components
    const calendarTabHtml = renderOperatorConsoleView(slug, 'calendar');
    expect(calendarTabHtml).toContain(`href="/venue/${slug}"`);

    const libraryTabHtml = renderOperatorConsoleView(slug, 'library');
    expect(libraryTabHtml).toContain(`href="/venue/${slug}"`);
    expect(libraryTabHtml).toContain('<ion-grid');
    expect(libraryTabHtml).toContain('size="12" size-sm="6" size-lg="4" size-xl="3"');

    const tournamentsTabHtml = renderOperatorConsoleView(slug, 'tournaments');
    expect(tournamentsTabHtml).toContain(`href="/venue/${slug}"`);
    expect(tournamentsTabHtml).toContain('MTG Regional Championship Qualifier');
    expect(tournamentsTabHtml).toContain('Round 2 / 5 In Progress');
    expect(tournamentsTabHtml).toContain('Allocated Tables');
    expect(tournamentsTabHtml).toContain('Entrants');
    // Ensure no bracket match-level grids
    expect(tournamentsTabHtml).not.toContain('Score');
    expect(tournamentsTabHtml).not.toContain('Eoin McCarthy');

    // 3. Check Venues Directory for title links
    const { renderVenuesListView } = await import('./views/venues-list.ts');
    const venuesListHtml = renderVenuesListView();
    expect(venuesListHtml).toContain(`href="/venue/${slug}"`);
  });

  it('should support fetching and adding venue competition event summaries', async () => {
    const { getVenueCompetitions, addVenueCompetition } = await import('./venue-registry.ts');
    const slug = 'the-gathering';

    const competitions = getVenueCompetitions(slug);
    expect(competitions.length).toBeGreaterThan(0);

    const first = competitions[0];
    expect(first.title).toBeDefined();
    expect(first.stage).toBeDefined();
    expect(first.format).toBeDefined();

    const added = addVenueCompetition(slug, {
      title: 'Blood Bowl Spring Cup',
      gameTitle: 'Blood Bowl 3rd Season',
      format: 'Resurrection Swiss',
      stage: 'Registration Open',
      status: 'upcoming',
      tier: 'Sanctioned League',
      dateSchedule: 'Sunday 10:00 – 17:00',
      registeredPlayers: 12,
      maxPlayers: 16,
      allocatedTables: 'Tables 1–6',
      entryFee: '€10.00',
      prizePool: 'Golden NAF Trophy',
      description: 'Annual Spring Cup tournament for Blood Bowl coaches.',
    });

    expect(added.title).toBe('Blood Bowl Spring Cup');
    expect(getVenueCompetitions(slug).length).toBe(competitions.length + 1);
  });

  it('should support adding, editing, and previewing venue game profiles', async () => {
    const { getVenueGames, addVenueGame, updateVenueGame } = await import('./venue-registry.ts');
    const { renderGameSettingsView } = await import('./views/game-settings.ts');
    const slug = 'the-gathering';

    const initialGames = getVenueGames(slug);
    const initialCount = initialGames.length;

    // 1. Add a new game profile
    const newGame = addVenueGame(slug, {
      title: 'Terraforming Mars',
      category: 'Strategy',
      shelf: 'Bay C3',
      copies: 2,
      availableCopies: 2,
      condition: 'Mint',
      minPlayers: 1,
      maxPlayers: 5,
      playTimeMinutes: 120,
      complexity: 'Heavy / Expert',
      description: 'Corporations terraform Mars.',
    });

    expect(newGame.title).toBe('Terraforming Mars');
    expect(getVenueGames(slug).length).toBe(initialCount + 1);

    // 2. Update the game profile
    const updated = updateVenueGame(slug, newGame.id, {
      shelf: 'Bay C4',
      condition: 'Good',
    });
    expect(updated?.shelf).toBe('Bay C4');
    expect(updated?.condition).toBe('Good');

    // 3. Render New Game view
    const newGameHtml = renderGameSettingsView(slug);
    expect(newGameHtml).toContain('Add New Board Game Profile');
    expect(newGameHtml).toContain('Game Title *');
    expect(newGameHtml).toContain('Card Live Preview');

    // 4. Render Edit Game view
    const editGameHtml = renderGameSettingsView(slug, newGame.id);
    expect(editGameHtml).toContain('Edit Game: Terraforming Mars');
    expect(editGameHtml).toContain('Bay C4');
  });
});
