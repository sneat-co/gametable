// Central Registry of Verified & Registered Venue Spaces for GameTable.space
// Synchronized with Sneat /spaces/{spaceId} and persisted in localStorage

import { INITIAL_TABLES, INITIAL_GAMES, INITIAL_EVENTS, INITIAL_COMPETITIONS, Table, GameItem, GamingEvent, CompetitionItem } from './data.ts';
import { storedSubscription, type VenueSubscription } from './subscription.ts';

export interface VenueRecord {
  spaceId: string;
  slug: string;
  name: string;
  tagline: string;
  city: string;
  country?: string;
  plan?: 'community_free' | 'founding_pilot';
  address: string;
  type: string;
  hours: string;
  phone: string;
  email: string;
  tableCount: number;
  gameCount: number;
  imageUrl: string;
  description: string;
  tags: string[];
  tables: Table[];
  games: GameItem[];
  happenings: GamingEvent[];
  competitions?: CompetitionItem[];
  discordUrl?: string;
  websiteUrl?: string;
  isRegistered?: boolean;
  featured?: boolean;
  /**
   * Where the venue stands with us commercially. Read through
   * getVenueBySlug, which hydrates it, rather than off a stored record —
   * until sneat-go's provisioner writes this server-side, the truth lives
   * beside the browser that completed checkout.
   */
  subscription?: VenueSubscription;
}

// Canonical pilot venues
export const CANONICAL_VENUES: VenueRecord[] = [
  {
    spaceId: 'space-gathering-limerick',
    slug: 'the-gathering',
    name: 'The Gathering',
    tagline: "Ireland's Longest Running Organised Play & Games Club (Est. 1997)",
    city: 'Limerick',
    address: '13 Thomas St, Limerick, Ireland',
    type: 'FLGS & Board Game Café',
    hours: 'Open 11:00 AM – 11:00 PM',
    phone: '+353 (61) 315133',
    email: 'thegatheringlimerick25@gmail.com',
    tableCount: 8,
    gameCount: 250,
    imageUrl: 'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=1200&q=80',
    description: "Limerick's premier friendly local game store & tabletop hub. Featuring social board game nights, MTG booster drafts, Warhammer 40k terrain tables, and drop-in D&D 5e.",
    tags: ['Board Games', 'Warhammer 40k', 'Magic: The Gathering', 'D&D 5e', 'Café'],
    tables: INITIAL_TABLES,
    games: INITIAL_GAMES,
    happenings: INITIAL_EVENTS,
    // No real Discord invite has been verified for The Gathering, a real
    // business — do not fabricate one (spec/plans/the-gathering-pilot.md
    // task-3). Add it back only once a real invite link is confirmed.
    websiteUrl: 'https://www.gathering.ie',
    featured: true,
  },
  {
    spaceId: 'space-trading-post-limerick',
    slug: 'trading-post',
    name: 'The Trading Post',
    tagline: 'Specialist Trading Card Game & Tournament Venue',
    city: 'Limerick',
    address: 'Limerick City, Ireland',
    type: 'TCG & Hobby Centre',
    hours: 'Open 12:00 PM – 9:00 PM',
    phone: '+353 (61) 400100',
    email: 'tradingpostlimerick@gmail.com',
    tableCount: 6,
    gameCount: 80,
    imageUrl: 'https://images.unsplash.com/photo-1613771404784-3a5686aa2be3?auto=format&fit=crop&w=800&q=80',
    description: 'Specialist Trading Card Game store with weekly Pokémon TCG, Magic: The Gathering, Yu-Gi-Oh!, and Disney Lorcana tournament play.',
    tags: ['TCG', 'Pokémon', 'Magic: The Gathering', 'Lorcana', 'Tournaments'],
    tables: generateTablesForVenue('The Trading Post', 'trading-post', 6),
    games: INITIAL_GAMES.slice(0, 6),
    happenings: [
      {
        id: 'evt-tp-pokemon',
        spaceId: 'space-trading-post-limerick',
        firestorePath: '/spaces/space-trading-post-limerick/happenings/evt-tp-pokemon',
        title: 'Sunday Pokémon League & Gym Battles',
        summary: 'Official Play! Pokémon league for Standard format battles and trade tables.',
        category: 'TCG',
        genre: 'TCG',
        happeningType: 'recurring_night',
        dayOfWeek: 'Sunday',
        dateOrDay: 'Every Sunday',
        time: '13:00 – 17:00',
        entryFee: '€6.00',
        description: 'Standard format constructed tournament and free trade tables for junior and master divisions.',
        maxSeats: 24,
        currentRsvpCount: 14,
        allocatedAssetIds: ['asset-tp-tbl-01', 'asset-tp-tbl-02', 'asset-tp-tbl-03'],
        allocatedTables: ['Table 1', 'Table 2', 'Table 3'],
        imageUrl: 'https://images.unsplash.com/photo-1613771404784-3a5686aa2be3?auto=format&fit=crop&w=600&q=80',
        status: 'scheduled',
        createdAt: '2026-08-18T09:00:00Z',
        updatedAt: '2026-08-18T09:00:00Z',
      },
      {
        id: 'evt-tp-lorcana',
        spaceId: 'space-trading-post-limerick',
        firestorePath: '/spaces/space-trading-post-limerick/happenings/evt-tp-lorcana',
        title: 'Friday Disney Lorcana Illumineer Night',
        summary: 'Weekly Disney Lorcana League with booster promos and lore counters.',
        category: 'TCG',
        genre: 'TCG',
        happeningType: 'recurring_night',
        dayOfWeek: 'Friday',
        dateOrDay: 'Every Friday',
        time: '18:30 – 21:30',
        entryFee: '€7.50',
        description: 'Constructed Core format swiss rounds with official Disney Lorcana League pins.',
        maxSeats: 16,
        currentRsvpCount: 11,
        allocatedAssetIds: ['asset-tp-tbl-01', 'asset-tp-tbl-02'],
        allocatedTables: ['Table 1', 'Table 2'],
        imageUrl: 'https://images.unsplash.com/photo-1563089145-599997674d42?auto=format&fit=crop&w=600&q=80',
        status: 'scheduled',
        createdAt: '2026-08-18T09:00:00Z',
        updatedAt: '2026-08-18T09:00:00Z',
      },
    ],
    discordUrl: 'https://discord.gg/tradingpostlimerick',
  },
  {
    spaceId: 'space-gamers-world-dublin',
    slug: 'gamers-world',
    name: 'Gamers World',
    tagline: 'Central Dublin Miniature & Tabletop Wargaming Hub',
    city: 'Dublin',
    address: '1 Jervis St, Dublin 1, Ireland',
    type: 'Miniature & Tabletop Gaming Hub',
    hours: 'Open 11:00 AM – 10:30 PM',
    phone: '+353 (1) 8724118',
    email: 'info@gamersworld.ie',
    tableCount: 14,
    gameCount: 150,
    imageUrl: 'https://images.unsplash.com/photo-1563089145-599997674d42?auto=format&fit=crop&w=800&q=80',
    description: "Dublin's central wargaming institution featuring 6x4 terrain tables for Warhammer 40k, Age of Sigmar, Star Wars: Legion, and hobby painting sessions.",
    tags: ['Wargaming', 'Warhammer 40k', 'Age of Sigmar', 'Tournaments', 'Hobby'],
    tables: generateTablesForVenue('Gamers World', 'gamers-world', 14),
    games: INITIAL_GAMES,
    happenings: [
      {
        id: 'evt-gw-40k',
        spaceId: 'space-gamers-world-dublin',
        firestorePath: '/spaces/space-gamers-world-dublin/happenings/evt-gw-40k',
        title: 'Thursday Warhammer 40k 2,000pt Battle Night',
        summary: 'Matched Play 2,000pt games across 7 scenic 6x4 tables with tournament terrain.',
        category: 'Wargaming',
        genre: 'Wargaming',
        happeningType: 'recurring_night',
        dayOfWeek: 'Thursday',
        dateOrDay: 'Every Thursday',
        time: '18:00 – 22:30',
        entryFee: '€8.00',
        description: 'Casual and tournament practice 2,000pt games with Pariah Nexus mission decks.',
        maxSeats: 28,
        currentRsvpCount: 20,
        allocatedAssetIds: ['asset-gw-tbl-01', 'asset-gw-tbl-02', 'asset-gw-tbl-03'],
        allocatedTables: ['Table 1', 'Table 2', 'Table 3'],
        imageUrl: 'https://images.unsplash.com/photo-1563089145-599997674d42?auto=format&fit=crop&w=600&q=80',
        status: 'scheduled',
        createdAt: '2026-08-18T09:00:00Z',
        updatedAt: '2026-08-18T09:00:00Z',
      },
    ],
    discordUrl: 'https://discord.gg/gamersworlddublin',
  },
  {
    spaceId: 'space-underworld-dublin',
    slug: 'underworld-gaming',
    name: 'Underworld Gaming',
    tagline: 'Community Card Game & Board Gaming Hub',
    city: 'Dublin',
    address: 'Tallaght, Dublin 24, Ireland',
    type: 'Card Game & Community Space',
    hours: 'Open 12:00 PM – 10:00 PM',
    phone: '+353 (1) 4598000',
    email: 'underworldgamingireland@gmail.com',
    tableCount: 10,
    gameCount: 120,
    imageUrl: 'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?auto=format&fit=crop&w=800&q=80',
    description: 'Community-driven game shop hosting weekly prerelease tournaments, casual board game meetups, and card leagues.',
    tags: ['TCG', 'Board Games', 'Prereleases', 'Casual Play'],
    tables: generateTablesForVenue('Underworld Gaming', 'underworld-gaming', 10),
    games: INITIAL_GAMES,
    happenings: [
      {
        id: 'evt-ug-fnm',
        spaceId: 'space-underworld-dublin',
        firestorePath: '/spaces/space-underworld-dublin/happenings/evt-ug-fnm',
        title: 'Friday Night Magic Modern & Pioneer',
        summary: 'WPN Sanctioned Modern & Pioneer swiss rounds with store credit prizes.',
        category: 'TCG',
        genre: 'TCG',
        happeningType: 'recurring_night',
        dayOfWeek: 'Friday',
        dateOrDay: 'Every Friday',
        time: '19:00 – 23:00',
        entryFee: '€7.00',
        description: 'Sanctioned Magic: The Gathering Swiss rounds with promo packs.',
        maxSeats: 32,
        currentRsvpCount: 22,
        allocatedAssetIds: ['asset-ug-tbl-01', 'asset-ug-tbl-02'],
        allocatedTables: ['Table 1', 'Table 2'],
        imageUrl: 'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?auto=format&fit=crop&w=600&q=80',
        status: 'scheduled',
        createdAt: '2026-08-18T09:00:00Z',
        updatedAt: '2026-08-18T09:00:00Z',
      },
    ],
    discordUrl: 'https://discord.gg/underworldgaming',
  },
  {
    spaceId: 'space-knavecon-limerick',
    slug: 'knavecon',
    name: 'Knavecon',
    tagline: 'Board Game Convention & Giant Pop-up Library',
    city: 'Regional Convention',
    address: 'Castletroy Park Hotel, Limerick, Ireland',
    type: 'Board Game Convention & Pop-up Space',
    hours: 'Convention Days: 10:00 AM – Midnight',
    phone: '+353 (61) 335566',
    email: 'victor@knavecon.com',
    tableCount: 40,
    gameCount: 500,
    imageUrl: 'https://images.unsplash.com/photo-1543269865-cbf427effbad?auto=format&fit=crop&w=800&q=80',
    description: "Ireland's beloved long-running board game convention bringing hundreds of players together for weekend marathon tabletop gaming.",
    tags: ['Convention', 'Board Games', 'Giant Library', 'Pop-up Tables'],
    tables: generateTablesForVenue('Knavecon', 'knavecon', 40),
    games: INITIAL_GAMES,
    happenings: [
      {
        id: 'evt-knavecon-main',
        spaceId: 'space-knavecon-limerick',
        firestorePath: '/spaces/space-knavecon-limerick/happenings/evt-knavecon-main',
        title: 'Knavecon Mega Gaming Marathon',
        summary: 'All-day open gaming, trade tables, raffle, and 500+ board game open library.',
        category: 'Board Games',
        genre: 'Board Games',
        happeningType: 'tournament',
        dayOfWeek: 'Saturday',
        dateOrDay: 'Saturday All-Day',
        time: '10:00 – 24:00',
        entryFee: '€20.00',
        description: 'Over 40 tables of continuous tabletop action with open library access.',
        maxSeats: 160,
        currentRsvpCount: 94,
        allocatedAssetIds: ['asset-kc-tbl-01', 'asset-kc-tbl-02', 'asset-kc-tbl-03', 'asset-kc-tbl-04'],
        allocatedTables: ['Table 1', 'Table 2', 'Table 3', 'Table 4'],
        imageUrl: 'https://images.unsplash.com/photo-1543269865-cbf427effbad?auto=format&fit=crop&w=600&q=80',
        status: 'scheduled',
        createdAt: '2026-08-18T09:00:00Z',
        updatedAt: '2026-08-18T09:00:00Z',
      },
    ],
    websiteUrl: 'https://knavecon.com',
  },
];

// Helper to generate physical table assets for a venue
function generateTablesForVenue(venueName: string, slug: string, count: number): Table[] {
  const tables: Table[] = [];
  for (let i = 1; i <= count; i++) {
    const isWargaming = i > 4 && count >= 8;
    const isRpg = i === 6;
    tables.push({
      id: `t${i}`,
      assetId: `asset-${slug}-tbl-${String(i).padStart(2, '0')}`,
      name: `Table ${i}`,
      type: isWargaming ? 'wargame_6x4' : isRpg ? 'rpg_round' : 'standard_4x4',
      dimensions: isWargaming ? '6ft x 4ft' : isRpg ? '5ft Round' : '4ft x 4ft',
      capacity: isRpg ? 6 : 4,
      room: isWargaming ? 'Wargaming Hall' : isRpg ? 'RPG Sanctum' : 'Main Hall',
      status: i <= 2 ? 'in_play' : i === 3 ? 'reserved' : 'available',
      condition: i % 3 === 0 ? 'Good' : 'Mint',
      currentGame: i === 1 ? 'Catan' : i === 2 ? 'Wingspan' : undefined,
      reservedFor: i === 3 ? `${venueName} Weekly Game Night` : undefined,
      playersSeated: i === 1 ? 4 : i === 2 ? 3 : 0,
      imageUrl: i % 2 === 0
        ? 'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?auto=format&fit=crop&w=600&q=80'
        : 'https://images.unsplash.com/photo-1563941402622-4e7a488bcc57?auto=format&fit=crop&w=600&q=80',
    });
  }
  return tables;
}

// Global in-memory registry of spaces loaded from backend / canonical dataset
const inMemoryRegisteredVenues = new Map<string, VenueRecord>();

export function getRegisteredVenuesMap(): Map<string, VenueRecord> {
  return inMemoryRegisteredVenues;
}

export function getAllVenues(): VenueRecord[] {
  const list = [...CANONICAL_VENUES];
  inMemoryRegisteredVenues.forEach((venue) => {
    if (!list.some((v) => v.slug.toLowerCase() === venue.slug.toLowerCase())) {
      list.push(venue);
    }
  });
  return list;
}

// Lookup a specific venue by slug. Returns NULL if not found / not registered!
export function getVenueBySlug(slug: string): VenueRecord | null {
  if (!slug) return null;
  const normalizedSlug = slug.toLowerCase().trim();

  // Check canonical first
  const canonical = CANONICAL_VENUES.find((v) => v.slug.toLowerCase() === normalizedSlug);
  if (canonical) return withSubscription(canonical);

  // Check in-memory registered venues
  const registered = inMemoryRegisteredVenues.get(normalizedSlug);
  if (registered) return withSubscription(registered);

  return null;
}

/**
 * Attach whatever we know about the venue's subscription. Kept out of the
 * stored record so a completed checkout is picked up without rewriting the
 * venue, and so there is one place to delete when sneat-go's provisioner
 * starts writing this onto the space instead.
 */
function withSubscription(venue: VenueRecord): VenueRecord {
  const subscription = storedSubscription(venue.slug);
  return subscription ? { ...venue, subscription } : venue;
}

export function registerVenue(venue: VenueRecord): void {
  inMemoryRegisteredVenues.set(venue.slug, venue);
}

export function createVenueRecordFromRegistration(data: {
  name: string;
  slug: string;
  country?: string;
  city: string;
  address?: string;
  type?: string;
  plan?: 'community_free' | 'founding_pilot';
  tableCount?: string | number;
  gameCount?: string | number;
  eventTitle?: string;
  eventDay?: string;
  phone?: string;
  email?: string;
}): VenueRecord {
  const plan = data.plan || 'founding_pilot';
  const tableCount = Number(data.tableCount) || (plan === 'community_free' ? 1 : 8);
  const gameCount = Number(data.gameCount) || 150;
  const slug = data.slug.toLowerCase().trim();
  const country = data.country || 'IE';
  const tables = generateTablesForVenue(data.name, slug, tableCount);

  const happenings: GamingEvent[] = data.eventTitle
    ? [
        {
          id: `evt-${slug}-featured`,
          spaceId: `space-${slug}`,
          firestorePath: `/spaces/space-${slug}/happenings/evt-${slug}-featured`,
          title: data.eventTitle,
          summary: `Weekly ${data.eventTitle} hosted at ${data.name}. Open to all tabletop players.`,
          category: 'Board Games',
          genre: 'Board Games',
          happeningType: 'recurring_night',
          dayOfWeek: data.eventDay || 'Monday',
          dateOrDay: `Every ${data.eventDay || 'Monday'}`,
          time: '18:30 – 22:30',
          entryFee: '€5.00',
          description: `Join us for ${data.eventTitle} at ${data.name} (${data.city}). Reserve a table or drop in for open play!`,
          maxSeats: Math.min(tableCount * 4, 32),
          currentRsvpCount: 1,
          allocatedAssetIds: [`asset-${slug}-tbl-01`],
          allocatedTables: ['Table 1'],
          imageUrl: 'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=600&q=80',
          status: 'scheduled',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ]
    : [];

  return {
    spaceId: `space-${slug}`,
    slug,
    name: data.name,
    tagline: `${data.type || 'Gaming Venue'} · Managed with GameTable.space`,
    city: data.city,
    country,
    plan,
    address: data.address || `${data.city}, ${country}`,
    type: data.type || 'FLGS & Tabletop Hub',
    hours: 'Open 12:00 PM – 11:00 PM',
    phone: data.phone || '+353 (61) 000000',
    email: data.email || `contact@${slug}.ie`,
    tableCount,
    gameCount,
    imageUrl: 'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=1200&q=80',
    description: `${data.name} is a dedicated gaming space in ${data.city} featuring ${tableCount} physical table${tableCount > 1 ? 's' : ''} and ${gameCount}+ games.`,
    tags: ['Board Games', 'Organised Play', 'Open Tables'],
    tables,
    games: INITIAL_GAMES,
    happenings,
    isRegistered: true,
  };
}

export function getVenueBySpaceId(spaceId: string): VenueRecord | null {
  return getAllVenues().find((v) => v.spaceId === spaceId) || null;
}

export function getVenueTables(slugOrSpaceId: string, includeArchived = false): Table[] {
  const venue = getVenueBySlug(slugOrSpaceId) || getVenueBySpaceId(slugOrSpaceId);
  const slug = venue ? venue.slug : slugOrSpaceId.replace('space-', '');
  
  let tables: Table[] = [];
  if (typeof localStorage !== 'undefined') {
    const raw = localStorage.getItem(`gametable_tables_${slug}`);
    if (raw) {
      try {
        tables = JSON.parse(raw);
      } catch {
        // fallback
      }
    }
  }

  if (!tables.length && venue) {
    tables = venue.tables || [];
  }

  if (includeArchived) {
    return tables;
  }
  return tables.filter((t) => !t.isArchived);
}

export function saveVenueTables(slugOrSpaceId: string, tables: Table[]): void {
  const venue = getVenueBySlug(slugOrSpaceId) || getVenueBySpaceId(slugOrSpaceId);
  const slug = venue ? venue.slug : slugOrSpaceId.replace('space-', '');

  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(`gametable_tables_${slug}`, JSON.stringify(tables));
  }

  if (venue) {
    venue.tables = tables;
    venue.tableCount = tables.filter((t) => !t.isArchived).length;
  }
}

export function addVenueTable(
  slugOrSpaceId: string,
  tableData: {
    name: string;
    type: Table['type'];
    dimensions: string;
    capacity: number;
    room: string;
    condition?: Table['condition'];
    imageUrl?: string;
  }
): Table {
  const tables = getVenueTables(slugOrSpaceId, true);
  const nextNum = tables.length + 1;
  const venue = getVenueBySlug(slugOrSpaceId) || getVenueBySpaceId(slugOrSpaceId);
  const slug = venue ? venue.slug : slugOrSpaceId.replace('space-', '');

  const newTable: Table = {
    id: `t${nextNum}`,
    assetId: `asset-${slug}-tbl-${String(nextNum).padStart(2, '0')}`,
    name: tableData.name || `Table ${nextNum}`,
    type: tableData.type || 'standard_4x4',
    dimensions: tableData.dimensions || '4ft x 4ft',
    capacity: Number(tableData.capacity) || 4,
    room: tableData.room || 'Main Hall',
    condition: tableData.condition || 'Mint',
    status: 'available',
    imageUrl:
      tableData.imageUrl ||
      'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?auto=format&fit=crop&w=600&q=80',
    isArchived: false,
  };

  tables.push(newTable);
  saveVenueTables(slugOrSpaceId, tables);
  return newTable;
}

export function archiveVenueTable(slugOrSpaceId: string, tableId: string): boolean {
  const tables = getVenueTables(slugOrSpaceId, true);
  const table = tables.find((t) => t.id === tableId || t.assetId === tableId);
  if (!table) return false;

  table.isArchived = true;
  saveVenueTables(slugOrSpaceId, tables);
  return true;
}

export function restoreVenueTable(slugOrSpaceId: string, tableId: string): boolean {
  const tables = getVenueTables(slugOrSpaceId, true);
  const table = tables.find((t) => t.id === tableId || t.assetId === tableId);
  if (!table) return false;

  table.isArchived = false;
  saveVenueTables(slugOrSpaceId, tables);
  return true;
}

export function updateVenueTable(
  slugOrSpaceId: string,
  tableId: string,
  updates: Partial<Table>
): Table | null {
  const tables = getVenueTables(slugOrSpaceId, true);
  const table = tables.find((t) => t.id === tableId || t.assetId === tableId);
  if (!table) return null;

  Object.assign(table, updates);
  saveVenueTables(slugOrSpaceId, tables);
  return table;
}

// ----------------------------------------------------
// Game Library Asset Persistence & CRUD per Venue Space
// ----------------------------------------------------

export function getVenueGames(slugOrSpaceId: string): GameItem[] {
  const venue = getVenueBySlug(slugOrSpaceId) || getVenueBySpaceId(slugOrSpaceId);
  const slug = venue ? venue.slug : slugOrSpaceId.replace('space-', '');

  let games: GameItem[] = [];
  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(`gametable_games_${slug}`);
      if (raw) {
        games = JSON.parse(raw);
      }
    } catch (e) {
      console.error('Failed to read games from localStorage:', e);
    }
  }

  if (!games.length && venue && venue.games && venue.games.length > 0) {
    games = [...venue.games];
  } else if (!games.length) {
    games = [...INITIAL_GAMES];
  }

  return games;
}

export function saveVenueGames(slugOrSpaceId: string, games: GameItem[]): void {
  const venue = getVenueBySlug(slugOrSpaceId) || getVenueBySpaceId(slugOrSpaceId);
  const slug = venue ? venue.slug : slugOrSpaceId.replace('space-', '');

  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(`gametable_games_${slug}`, JSON.stringify(games));
    } catch (e) {
      console.error('Failed to write games to localStorage:', e);
    }
  }

  if (venue) {
    venue.games = games;
    venue.gameCount = games.length;
  }
}

export function addVenueGame(
  slugOrSpaceId: string,
  gameData: Omit<GameItem, 'id'> & { id?: string }
): GameItem {
  const games = getVenueGames(slugOrSpaceId);
  const nextNum = games.length + 1;
  const newId = gameData.id || `game-${Date.now().toString(36)}-${nextNum}`;

  const newGame: GameItem = {
    id: newId,
    title: gameData.title || 'Untitled Game',
    minPlayers: Number(gameData.minPlayers) || 1,
    maxPlayers: Number(gameData.maxPlayers) || 4,
    playTimeMinutes: Number(gameData.playTimeMinutes) || 45,
    complexity: gameData.complexity || 'Medium / Strategy',
    shelf: gameData.shelf || 'A1',
    condition: gameData.condition || 'Mint',
    copies: Number(gameData.copies) || 1,
    availableCopies: Number(gameData.availableCopies ?? gameData.copies ?? 1),
    category: gameData.category || 'Board Game',
    description: gameData.description || '',
    imageUrl:
      gameData.imageUrl ||
      'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?auto=format&fit=crop&w=600&q=80',
  };

  games.unshift(newGame);
  saveVenueGames(slugOrSpaceId, games);
  return newGame;
}

export function updateVenueGame(
  slugOrSpaceId: string,
  gameId: string,
  updates: Partial<GameItem>
): GameItem | null {
  const games = getVenueGames(slugOrSpaceId);
  const game = games.find((g) => g.id === gameId);
  if (!game) return null;

  Object.assign(game, updates);
  saveVenueGames(slugOrSpaceId, games);
  return game;
}

// ----------------------------------------------------
// Competitions & Tournament Event Summaries per Venue
// ----------------------------------------------------

const inMemoryVenueCompetitions = new Map<string, CompetitionItem[]>();

/**
 * Competitions this venue has actually had stored against it, or null when it
 * has never had any.
 *
 * Split out of getVenueCompetitions so a caller can tell "no competitions" from
 * "fall back to the demo seed". The public venue portal must never show the
 * seed: it is fabricated content (an invented prize pool, an invented
 * sanctioning tier) and the portal renders under a real venue's name.
 */
export function getStoredVenueCompetitions(slugOrSpaceId: string): CompetitionItem[] | null {
  const venue = getVenueBySlug(slugOrSpaceId) || getVenueBySpaceId(slugOrSpaceId);
  const slug = venue ? venue.slug : slugOrSpaceId.replace('space-', '');

  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(`gametable_competitions_${slug}`);
      if (raw) {
        return JSON.parse(raw);
      }
    } catch (e) {
      console.error('Failed to read competitions from localStorage:', e);
    }
  }

  if (inMemoryVenueCompetitions.has(slug)) {
    return inMemoryVenueCompetitions.get(slug)!;
  }

  if (venue && venue.competitions && venue.competitions.length > 0) {
    return [...venue.competitions];
  }

  return null;
}

export function getVenueCompetitions(slugOrSpaceId: string): CompetitionItem[] {
  return getStoredVenueCompetitions(slugOrSpaceId) ?? [...INITIAL_COMPETITIONS];
}

export function saveVenueCompetitions(slugOrSpaceId: string, competitions: CompetitionItem[]): void {
  const venue = getVenueBySlug(slugOrSpaceId) || getVenueBySpaceId(slugOrSpaceId);
  const slug = venue ? venue.slug : slugOrSpaceId.replace('space-', '');

  inMemoryVenueCompetitions.set(slug, competitions);

  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(`gametable_competitions_${slug}`, JSON.stringify(competitions));
    } catch (e) {
      console.error('Failed to write competitions to localStorage:', e);
    }
  }

  if (venue) {
    venue.competitions = competitions;
  }
}

export function addVenueCompetition(
  slugOrSpaceId: string,
  compData: Omit<CompetitionItem, 'id'> & { id?: string }
): CompetitionItem {
  const competitions = getVenueCompetitions(slugOrSpaceId);
  const nextNum = competitions.length + 1;
  const newId = compData.id || `comp-${Date.now().toString(36)}-${nextNum}`;

  const newComp: CompetitionItem = {
    id: newId,
    title: compData.title || 'Untitled Competition',
    gameTitle: compData.gameTitle || 'Board Game',
    format: compData.format || 'Swiss Rounds',
    stage: compData.stage || 'Registration Open',
    status: compData.status || 'upcoming',
    tier: compData.tier || 'Store Tournament',
    dateSchedule: compData.dateSchedule || 'Saturday 12:00 – 18:00',
    registeredPlayers: Number(compData.registeredPlayers) || 0,
    maxPlayers: Number(compData.maxPlayers) || 16,
    allocatedTables: compData.allocatedTables || 'Tables 1–4',
    entryFee: compData.entryFee || 'Free',
    prizePool: compData.prizePool || 'Store Credit',
    description: compData.description || '',
  };

  competitions.unshift(newComp);
  saveVenueCompetitions(slugOrSpaceId, competitions);
  return newComp;
}


