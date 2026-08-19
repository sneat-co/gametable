// Domain data and models for GameTable.space
// Architecture:
// 1. Each venue is a dedicated Space in Firestore (/spaces/{spaceId})
// 2. Each table is an Assetus table asset (/spaces/{spaceId}/assets/{assetId}) referenced by Bookius
// 3. Each event is a Calendarius happening (/spaces/{spaceId}/happenings/{happeningId})

import { VenueSpace } from './contracts/spaceus.ts';
import { CalendariusHappening } from './contracts/calendarius.ts';

export interface Table {
  id: string; // Bookius resource ID
  assetId: string; // Assetus table asset ID (category: 'table')
  name: string;
  type: 'standard_4x4' | 'wargame_6x4' | 'rpg_round' | 'booth_6top';
  dimensions: string;
  capacity: number;
  room: string;
  status: 'available' | 'reserved' | 'in_play' | 'maintenance';
  condition: 'Mint' | 'Good' | 'Worn';
  attachedEquipment?: string[];
  currentGame?: string;
  reservedFor?: string;
  reservedDate?: string;
  reservedTime?: string;
  sessionStartedAt?: string;
  sessionUntil?: string;
  playersSeated?: number;
  imageUrl?: string;
  isArchived?: boolean;
}

export interface GameItem {
  id: string;
  title: string;
  minPlayers: number;
  maxPlayers: number;
  playTimeMinutes: number;
  complexity: 'Light / Party' | 'Medium / Strategy' | 'Heavy / Expert';
  shelf: string;
  condition: 'Mint' | 'Good' | 'Worn';
  copies: number;
  availableCopies: number;
  category: string;
  description: string;
  imageUrl?: string;
}

export interface GamingEvent extends CalendariusHappening {
  dayOfWeek: string;
  genre: 'Board Games' | 'TCG' | 'Wargaming' | 'TTRPG' | 'Open Play';
}

export interface CompetitionItem {
  id: string;
  title: string;
  gameTitle: string;
  format: string;
  stage: string;
  status: 'upcoming' | 'in_progress' | 'completed';
  tier?: string;
  dateSchedule: string;
  registeredPlayers: number;
  maxPlayers: number;
  allocatedTables: string;
  entryFee?: string;
  prizePool?: string;
  description?: string;
}

export interface TournamentMatch {
  id: string;
  round: string;
  matchNumber: number;
  tableNumber: string;
  playerA: string;
  playerB: string;
  scoreA?: number;
  scoreB?: number;
  winner?: string;
  status: 'pending' | 'in_progress' | 'completed';
}

// Dedicated Venue Space in Firestore (/spaces/space-gathering-limerick)
export const THE_GATHERING_SPACE: VenueSpace = {
  spaceId: 'space-gathering-limerick',
  slug: 'the-gathering',
  name: 'The Gathering',
  tagline: "Ireland's Longest Running Organised Play & Games Club (Est. 1997)",
  category: 'flgs',
  firestorePath: '/spaces/space-gathering-limerick',
  address: '13 Thomas St, Limerick, Ireland',
  city: 'Limerick',
  country: 'IE',
  phone: '+353 (61) 315133',
  email: 'thegatheringlimerick25@gmail.com',
  website: 'https://www.gathering.ie',
  openingHours: {
    monday: '11:00 AM – 11:00 PM',
    tuesday: '11:00 AM – 11:00 PM',
    wednesday: '11:00 AM – 11:00 PM',
    thursday: '11:00 AM – 11:00 PM',
    friday: '11:00 AM – 11:00 PM',
    saturday: '10:30 AM – 11:00 PM',
    sunday: '12:00 PM – 10:00 PM',
  },
  amenities: {
    wifi: true,
    wargamingTables: true,
    rpgRooms: true,
    licensedBar: false,
    foodAvailable: true,
    wheelchairAccessible: true,
    librarySize: 250,
    tableCount: 8,
  },
  socials: {
    // No real Discord invite has been verified for The Gathering — do not
    // fabricate one (spec/plans/the-gathering-pilot.md task-3). Add it back
    // here only once a real invite link has been confirmed with the venue.
    facebookUrl: 'https://www.facebook.com/ConclaveLimerickGamingConvention',
  },
  activeModules: ['assetus', 'bookius', 'calendarius', 'eventius', 'competios', 'gametable'],
  createdAt: '1997-01-01T00:00:00Z',
  updatedAt: '2026-08-18T09:00:00Z',
};

// Physical Table Assets in Assetus (/spaces/space-gathering-limerick/assets/{assetId})
export const INITIAL_TABLES: Table[] = [
  {
    id: 't1',
    assetId: 'asset-tbl-01',
    name: 'Table 1',
    type: 'standard_4x4',
    dimensions: '4ft x 4ft',
    capacity: 4,
    room: 'Main Hall',
    status: 'in_play',
    condition: 'Good',
    currentGame: 'Catan',
    playersSeated: 4,
    imageUrl: 'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 't2',
    assetId: 'asset-tbl-02',
    name: 'Table 2',
    type: 'standard_4x4',
    dimensions: '4ft x 4ft',
    capacity: 4,
    room: 'Main Hall',
    status: 'in_play',
    condition: 'Mint',
    currentGame: 'Wingspan',
    playersSeated: 3,
    imageUrl: 'https://images.unsplash.com/photo-1563941402622-4e7a488bcc57?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 't3',
    assetId: 'asset-tbl-03',
    name: 'Table 3',
    type: 'standard_4x4',
    dimensions: '4ft x 4ft',
    capacity: 4,
    room: 'Main Hall',
    status: 'reserved',
    condition: 'Good',
    reservedFor: 'Board Games Monday (6:00 PM)',
    playersSeated: 0,
    imageUrl: 'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 't4',
    assetId: 'asset-tbl-04',
    name: 'Table 4',
    type: 'standard_4x4',
    dimensions: '4ft x 4ft',
    capacity: 4,
    room: 'Main Hall',
    status: 'available',
    condition: 'Mint',
    playersSeated: 0,
    imageUrl: 'https://images.unsplash.com/photo-1606167668584-78701c57f13d?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 't5',
    assetId: 'asset-tbl-05',
    name: 'Wargaming 1',
    type: 'wargame_6x4',
    dimensions: '6ft x 4ft',
    capacity: 2,
    room: 'Wargaming Zone',
    status: 'in_play',
    condition: 'Mint',
    attachedEquipment: ['40k Urban Terrain Set', 'Neoprene Desert Mat'],
    currentGame: 'Warhammer 40,000 (2000pts)',
    playersSeated: 2,
    imageUrl: 'https://images.unsplash.com/photo-1563089145-599997674d42?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 't6',
    assetId: 'asset-tbl-06',
    name: 'Wargaming 2',
    type: 'wargame_6x4',
    dimensions: '6ft x 4ft',
    capacity: 2,
    room: 'Wargaming Zone',
    status: 'available',
    condition: 'Good',
    attachedEquipment: ['AoS Ruins Terrain Set', 'Grass Mat'],
    playersSeated: 0,
    imageUrl: 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 't7',
    assetId: 'asset-tbl-07',
    name: 'The Dungeon',
    type: 'rpg_round',
    dimensions: '5ft Round',
    capacity: 7,
    room: 'Private RPG Room',
    status: 'reserved',
    condition: 'Mint',
    attachedEquipment: ['Battlemat & Markers', 'GM Privacy Screen', 'Dice Tower'],
    reservedFor: 'Cornelius Waterdeep Dragon Heist D&D (6:30 PM)',
    playersSeated: 0,
    imageUrl: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 't8',
    assetId: 'asset-tbl-08',
    name: 'Booth Alpha',
    type: 'booth_6top',
    dimensions: '6ft x 3.5ft',
    capacity: 6,
    room: 'Main Hall',
    status: 'available',
    condition: 'Worn',
    playersSeated: 0,
    imageUrl: 'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=600&q=80',
  },
];

export const INITIAL_GAMES: GameItem[] = [
  {
    id: 'g1',
    title: 'Catan',
    minPlayers: 3,
    maxPlayers: 4,
    playTimeMinutes: 75,
    complexity: 'Light / Party',
    shelf: 'A-01',
    condition: 'Good',
    copies: 3,
    availableCopies: 2,
    category: 'Gateway / Trading',
    description: 'Collect resources, trade sheep and ore, and build settlements on the island of Catan.',
    imageUrl: 'https://images.unsplash.com/photo-1606167668584-78701c57f13d?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'g2',
    title: 'Wingspan',
    minPlayers: 1,
    maxPlayers: 5,
    playTimeMinutes: 60,
    complexity: 'Medium / Strategy',
    shelf: 'A-04',
    condition: 'Mint',
    copies: 2,
    availableCopies: 1,
    category: 'Engine Building',
    description: 'Attract a diverse collection of birds to your wildlife preserve in this card-driven engine builder.',
    imageUrl: 'https://images.unsplash.com/photo-1563941402622-4e7a488bcc57?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'g3',
    title: 'Terraforming Mars',
    minPlayers: 1,
    maxPlayers: 5,
    playTimeMinutes: 120,
    complexity: 'Heavy / Expert',
    shelf: 'B-02',
    condition: 'Good',
    copies: 2,
    availableCopies: 2,
    category: 'Hard Sci-Fi Strategy',
    description: 'Giant corporations compete to transform the red planet into a habitable world.',
    imageUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'g4',
    title: 'Ticket to Ride: Europe',
    minPlayers: 2,
    maxPlayers: 5,
    playTimeMinutes: 45,
    complexity: 'Light / Party',
    shelf: 'A-02',
    condition: 'Good',
    copies: 4,
    availableCopies: 4,
    category: 'Route Building',
    description: 'Claim train routes connecting iconic European cities across mountains and ferries.',
    imageUrl: 'https://images.unsplash.com/photo-1563941402622-4e7a488bcc57?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'g5',
    title: 'Dune: Imperium',
    minPlayers: 1,
    maxPlayers: 4,
    playTimeMinutes: 90,
    complexity: 'Medium / Strategy',
    shelf: 'B-05',
    condition: 'Mint',
    copies: 2,
    availableCopies: 2,
    category: 'Worker Placement & Deckbuilding',
    description: 'Control the spice, command military forces, and navigate imperial politics on Arrakis.',
    imageUrl: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'g6',
    title: 'Azul',
    minPlayers: 2,
    maxPlayers: 4,
    playTimeMinutes: 35,
    complexity: 'Light / Party',
    shelf: 'A-05',
    condition: 'Good',
    copies: 3,
    availableCopies: 3,
    category: 'Tile Drafting',
    description: 'Draft beautifully patterned Moorish tiles to decorate the walls of the Royal Palace of Evora.',
    imageUrl: 'https://images.unsplash.com/photo-1584727638096-042c45049ebe?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'g7',
    title: 'Scythe',
    minPlayers: 1,
    maxPlayers: 5,
    playTimeMinutes: 115,
    complexity: 'Heavy / Expert',
    shelf: 'C-01',
    condition: 'Good',
    copies: 1,
    availableCopies: 1,
    category: '4X Dieselpunk Engine',
    description: 'Lead your 1920s alternate-history faction to glory, technology, and mech dominance.',
    imageUrl: 'https://images.unsplash.com/photo-1563089145-599997674d42?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'g8',
    title: 'Cascadia',
    minPlayers: 1,
    maxPlayers: 4,
    playTimeMinutes: 40,
    complexity: 'Light / Party',
    shelf: 'A-06',
    condition: 'Mint',
    copies: 2,
    availableCopies: 2,
    category: 'Spatial Puzzle',
    description: 'Create harmonious habitats for Pacific Northwest wildlife in an easy-to-learn tile-laying game.',
    imageUrl: 'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=600&q=80',
  },
];

// Happenings in Calendarius (/spaces/space-gathering-limerick/happenings/{id})
// Grabbed directly from live schedule at https://www.gathering.ie/events and https://www.gathering.ie/the-club
export const INITIAL_EVENTS: GamingEvent[] = [
  // 1. Board Games Monday
  {
    id: 'happening-gathering-board-games-monday',
    spaceId: 'space-gathering-limerick',
    firestorePath: '/spaces/space-gathering-limerick/happenings/happening-gathering-board-games-monday',
    title: 'Board Games Monday',
    summary: 'Open casual board gaming night with 250+ library games and dedicated tables.',
    category: 'Board Games',
    genre: 'Board Games',
    happeningType: 'recurring_night',
    dateOrDay: 'Every Monday',
    dayOfWeek: 'Every Monday',
    time: '6:00 PM – 10:30 PM',
    description: 'Casual open board gaming for all experience levels. Pick any title from our 250+ in-house library or bring your own to the table.',
    maxSeats: 24,
    currentRsvpCount: 16,
    rsvps: ['Eoin M.', 'Ciara K.', 'David O.', 'Aoife B.', 'Liam T.', 'Mark S.', 'Sarah P.', 'Niall C.'],
    allocatedAssetIds: ['asset-tbl-01', 'asset-tbl-02', 'asset-tbl-03', 'asset-tbl-04', 'asset-tbl-08'],
    allocatedTables: ['Table 1', 'Table 2', 'Table 3', 'Table 4', 'Booth Alpha'],
    entryFee: '€5 (Includes 1 soft drink / tea)',
    imageUrl: 'https://www.gathering.ie/storage/images/small/1684503037528.jpg',
    sourceUrl: 'https://www.gathering.ie/events/board-games-monday',
    status: 'scheduled',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-08-18T09:00:00Z',
  },
  // 2. MTG Modern Regional Qualifier (RCQ)
  {
    id: 'happening-gathering-mtg-rcq-2026',
    spaceId: 'space-gathering-limerick',
    firestorePath: '/spaces/space-gathering-limerick/happenings/happening-gathering-mtg-rcq-2026',
    title: 'Magic the Gathering Modern Regional Qualifier (RCQ)',
    summary: 'Competitive Modern format RCQ with European Championship qualification invitation.',
    category: 'Organised Play',
    genre: 'TCG',
    happeningType: 'tournament',
    dateOrDay: '26 July, 2026',
    dayOfWeek: 'Sunday, 26 July 2026',
    time: '10:30 AM – 7:30 PM',
    description: 'Premier competitive Magic event. Swiss rounds with Top 8 playoff. Decklists required. European Championship slot for the winner.',
    maxSeats: 32,
    currentRsvpCount: 28,
    rsvps: ['Brian D.', 'Sean F.', 'Conor H.', 'Patrick M.', 'Kevin R.', 'Darragh L.', 'Fionn C.', 'Oisin B.'],
    allocatedAssetIds: ['asset-tbl-01', 'asset-tbl-02', 'asset-tbl-03', 'asset-tbl-04'],
    allocatedTables: ['Table 1', 'Table 2', 'Table 3', 'Table 4'],
    entryFee: '€30 (Includes promo cards & pack prizes)',
    officialCode: 'WPN-RCQ-77291',
    imageUrl: 'https://www.gathering.ie/storage/images/small/1746033663825.jpg',
    sourceUrl: 'https://www.gathering.ie/events/magic-the-gathering-modern-regional-qualifier',
    status: 'scheduled',
    createdAt: '2026-02-01T00:00:00Z',
    updatedAt: '2026-08-18T09:00:00Z',
  },
  // 3. Battletech Irish Munster Championships
  {
    id: 'happening-gathering-battletech-munster-2026',
    spaceId: 'space-gathering-limerick',
    firestorePath: '/spaces/space-gathering-limerick/happenings/happening-gathering-battletech-munster-2026',
    title: 'Battletech Irish Munster Championships',
    summary: 'Official Munster regional Battletech championship on custom terrain battlemats.',
    category: 'Organised Play',
    genre: 'Wargaming',
    happeningType: 'tournament',
    dateOrDay: '27 June, 2026',
    dayOfWeek: 'Saturday, 27 June 2026',
    time: '11:00 AM – 6:30 PM',
    description: 'Classic Battletech and Alpha Strike tournament. Custom 3D printed trophies, prize support, and guest judges.',
    maxSeats: 16,
    currentRsvpCount: 14,
    rsvps: ['Tomas W.', 'Gareth B.', 'Ross M.', 'Declan P.', 'Alan S.', 'Stephen F.'],
    allocatedAssetIds: ['asset-tbl-05', 'asset-tbl-06'],
    allocatedTables: ['Wargaming 1', 'Wargaming 2'],
    entryFee: '€20 (Includes lunch & exclusive swag)',
    imageUrl: 'https://www.gathering.ie/storage/images/small/1781603316582.jpeg',
    sourceUrl: 'https://www.gathering.ie/events/battletech-irish-munster-championships',
    status: 'scheduled',
    createdAt: '2026-02-15T00:00:00Z',
    updatedAt: '2026-08-18T09:00:00Z',
  },
  // 4. Pokemon Pitch Black Pre Release
  {
    id: 'happening-gathering-pokemon-pitch-black-prerelease',
    spaceId: 'space-gathering-limerick',
    firestorePath: '/spaces/space-gathering-limerick/happenings/happening-gathering-pokemon-pitch-black-prerelease',
    title: 'Pokemon Pitch Black Pre Release',
    summary: 'Build & Battle prerelease event for the new Pokémon TCG set with promos and prize boosters.',
    category: 'Organised Play',
    genre: 'TCG',
    happeningType: 'prerelease',
    dateOrDay: '11 July, 2026',
    dayOfWeek: 'Saturday, 11 July 2026',
    time: '12:00 PM – 4:30 PM',
    description: 'Construct a 40-card deck from your Build & Battle Box and compete in 3 friendly rounds. 3 extra packs awarded upon completion.',
    maxSeats: 24,
    currentRsvpCount: 22,
    rsvps: ['Aisling R.', 'Cillian N.', 'Cathal O.', 'Sinead M.', 'Jamie H.', 'Tara K.'],
    allocatedAssetIds: ['asset-tbl-01', 'asset-tbl-02', 'asset-tbl-03', 'asset-tbl-04'],
    allocatedTables: ['Table 1', 'Table 2', 'Table 3', 'Table 4'],
    entryFee: '€32 (Includes Build & Battle Kit + 3 Boosters)',
    officialCode: 'PKMN-PR-8812',
    imageUrl: 'https://www.gathering.ie/storage/images/small/1783360391108.webp',
    sourceUrl: 'https://www.gathering.ie/events/pokemon-pitch-black-pre-release',
    status: 'scheduled',
    createdAt: '2026-03-01T00:00:00Z',
    updatedAt: '2026-08-18T09:00:00Z',
  },
  // 5. Yu-Gi-Oh OTS Championships
  {
    id: 'happening-gathering-yugioh-ots-2026',
    spaceId: 'space-gathering-limerick',
    firestorePath: '/spaces/space-gathering-limerick/happenings/happening-gathering-yugioh-ots-2026',
    title: 'Yu-Gi-Oh OTS Championships',
    summary: 'Official Tournament Store championship with exclusive OTS playmat and WCQ invites.',
    category: 'Organised Play',
    genre: 'TCG',
    happeningType: 'tournament',
    dateOrDay: '8 March, 2026',
    dayOfWeek: 'Sunday, 8 March 2026',
    time: '11:30 AM – 5:30 PM',
    description: 'Tier 2 sanctioned Yu-Gi-Oh tournament. Advanced format, Swiss rounds, OTS packs with entry, and Top 4 WCQ invites.',
    maxSeats: 24,
    currentRsvpCount: 20,
    rsvps: ['Mark K.', 'Shane O.', 'Paul M.', 'David C.'],
    allocatedAssetIds: ['asset-tbl-01', 'asset-tbl-02', 'asset-tbl-03', 'asset-tbl-04'],
    allocatedTables: ['Table 1', 'Table 2', 'Table 3', 'Table 4'],
    entryFee: '€20 (Includes 4 OTS booster packs)',
    officialCode: 'KONA-OTS-9941',
    imageUrl: 'https://www.gathering.ie/storage/images/small/1737832672756.webp',
    sourceUrl: 'https://www.gathering.ie/events/yu-gi-oh-ots-championships',
    status: 'scheduled',
    createdAt: '2026-01-10T00:00:00Z',
    updatedAt: '2026-08-18T09:00:00Z',
  },
  // 6. Warhammer 40k Kill Team Campaign
  {
    id: 'happening-gathering-warhammer-killteam-wednesday',
    spaceId: 'space-gathering-limerick',
    firestorePath: '/spaces/space-gathering-limerick/happenings/happening-gathering-warhammer-killteam-wednesday',
    title: 'Warhammer 40k & Kill Team Club Night',
    summary: 'Weekly narrative campaign and matched play on 6x4 terrain boards.',
    category: 'Wargaming',
    genre: 'Wargaming',
    happeningType: 'recurring_night',
    dateOrDay: 'Every Wednesday',
    dayOfWeek: 'Every Wednesday',
    time: '6:00 PM – 10:00 PM',
    description: 'Matched play on 6x4 modular terrain boards and Kill Team skirmish zones. ITC hobby scores recorded. Terrain sets provided.',
    maxSeats: 12,
    currentRsvpCount: 8,
    rsvps: ['Declan P.', 'Tomas W.', 'Gareth B.', 'Ross M.'],
    allocatedAssetIds: ['asset-tbl-05', 'asset-tbl-06'],
    allocatedTables: ['Wargaming 1', 'Wargaming 2'],
    entryFee: '€6 Table Cover',
    imageUrl: 'https://www.gathering.ie/storage/images/small/1725730707205.jpg',
    sourceUrl: 'https://www.gathering.ie/events/warhammer-40k-killteam-campaign',
    status: 'scheduled',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-08-18T09:00:00Z',
  },
  // 7. Lorcana Locals
  {
    id: 'happening-gathering-lorcana-locals',
    spaceId: 'space-gathering-limerick',
    firestorePath: '/spaces/space-gathering-limerick/happenings/happening-gathering-lorcana-locals',
    title: 'Disney Lorcana Saturday Locals',
    summary: 'Weekly Disney Lorcana constructed league with promo cards and booster pack prizing.',
    category: 'TCG',
    genre: 'TCG',
    happeningType: 'recurring_night',
    dateOrDay: 'Every Saturday',
    dayOfWeek: 'Every Saturday',
    time: '10:30 AM – 1:30 PM',
    description: 'Casual and competitive Lorcana players welcome. 3 Swiss rounds with league points towards end-of-season store champion pins.',
    maxSeats: 16,
    currentRsvpCount: 14,
    rsvps: ['Ciara K.', 'David O.', 'Aoife B.', 'Liam T.'],
    allocatedAssetIds: ['asset-tbl-01', 'asset-tbl-02', 'asset-tbl-03', 'asset-tbl-04'],
    allocatedTables: ['Table 1', 'Table 2', 'Table 3', 'Table 4'],
    entryFee: '€8 (Includes booster pack on entry)',
    officialCode: 'LORC-LOC-1102',
    imageUrl: 'https://www.gathering.ie/storage/images/small/1720282686843.jpg',
    sourceUrl: 'https://www.gathering.ie/events/lorcana-locals',
    status: 'scheduled',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-08-18T09:00:00Z',
  },
  // 8. Cornelius' Waterdeep Dragon Heist D&D Campaign
  {
    id: 'happening-gathering-dnd-dragon-heist',
    spaceId: 'space-gathering-limerick',
    firestorePath: '/spaces/space-gathering-limerick/happenings/happening-gathering-dnd-dragon-heist',
    title: "Cornelius' Waterdeep Dragon Heist D&D Campaign",
    summary: 'Private campaign room session hosted by veteran Dungeon Master Cornelius.',
    category: 'TTRPG',
    genre: 'TTRPG',
    happeningType: 'campaign',
    dateOrDay: 'Every Friday',
    dayOfWeek: 'Every Friday',
    time: '6:30 PM – 10:00 PM',
    description: 'Immersive 5th Edition D&D in The Dungeon private room. Battlemat, miniatures, atmospheric lighting, and soundscape included.',
    maxSeats: 7,
    currentRsvpCount: 6,
    rsvps: ['Aisling R.', 'Cillian N.', 'Cathal O.', 'Sinead M.', 'Eoin M.', 'Sarah P.'],
    allocatedAssetIds: ['asset-tbl-07'],
    allocatedTables: ['The Dungeon'],
    entryFee: '€7 (Includes GM Support & Beverage)',
    imageUrl: 'https://www.gathering.ie/storage/images/small/1684511098643.jpg',
    sourceUrl: 'https://www.gathering.ie/events/cornelius-waterdeep-dragon-heist-dd-campaign',
    status: 'scheduled',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-08-18T09:00:00Z',
  },
];

export const INITIAL_BRACKET: TournamentMatch[] = [
  {
    id: 'm1',
    round: 'Semifinals',
    matchNumber: 1,
    tableNumber: 'Table 1',
    playerA: 'Eoin McCarthy',
    playerB: 'Ciara Kelly',
    scoreA: 2,
    scoreB: 1,
    winner: 'Eoin McCarthy',
    status: 'completed',
  },
  {
    id: 'm2',
    round: 'Semifinals',
    matchNumber: 2,
    tableNumber: 'Table 2',
    playerA: 'David O’Brien',
    playerB: 'Aoife Burke',
    scoreA: 2,
    scoreB: 0,
    winner: 'David O’Brien',
    status: 'completed',
  },
  {
    id: 'm3',
    round: 'Grand Final',
    matchNumber: 3,
    tableNumber: 'Table 1',
    playerA: 'Eoin McCarthy',
    playerB: 'David O’Brien',
    scoreA: 1,
    scoreB: 2,
    winner: 'David O’Brien',
    status: 'completed',
  },
];

export const INITIAL_COMPETITIONS: CompetitionItem[] = [
  {
    id: 'comp-rcq-2026',
    title: 'MTG Regional Championship Qualifier',
    gameTitle: 'Magic: The Gathering (Pioneer Format)',
    format: 'Swiss 5-Rounds + Top 8 Cut',
    stage: 'Round 2 / 5 In Progress',
    status: 'in_progress',
    tier: 'Sanctioned Qualifier',
    dateSchedule: 'Saturday 10:30 – 19:00',
    registeredPlayers: 24,
    maxPlayers: 32,
    allocatedTables: 'Tables 1 – 12',
    entryFee: '€25.00',
    prizePool: 'Pro Tour Invite + €500 Cash',
    description: 'Premier competitive Magic qualifier awarding a Regional Championship invite and exclusive promo foils.',
  },
  {
    id: 'comp-wh40k-clash',
    title: 'Pariah Nexus 2,000pt 40k Tournament',
    gameTitle: 'Warhammer 40,000 10th Ed.',
    format: '3-Round Swiss Matched Play',
    stage: 'Registration Open (Starts 11:00)',
    status: 'upcoming',
    tier: 'Store Championship',
    dateSchedule: 'Sunday 11:00 – 18:30',
    registeredPlayers: 14,
    maxPlayers: 16,
    allocatedTables: 'Scenic 6x4 Tables 1 – 8',
    entryFee: '€15.00',
    prizePool: 'Store Credit & Trophy',
    description: 'Competitive 2,000 point strike force tournament using standard Pariah Nexus mission decks and terrain layouts.',
  },
  {
    id: 'comp-fide-rapid',
    title: 'Munster Rapid Chess Grand Prix',
    gameTitle: 'Chess (FIDE Rapid 15+10)',
    format: 'Swiss 6-Rounds FIDE Rated',
    stage: 'Upcoming (Next Weekend)',
    status: 'upcoming',
    tier: 'FIDE / ICU Rated',
    dateSchedule: 'Next Saturday 12:00 – 18:00',
    registeredPlayers: 18,
    maxPlayers: 30,
    allocatedTables: 'Tables 1 – 15',
    entryFee: '€10.00',
    prizePool: 'ICU Rating Points & Medals',
    description: 'Officially rated ICU rapid tournament with automatic TRF export for federation rating submission.',
  },
];
