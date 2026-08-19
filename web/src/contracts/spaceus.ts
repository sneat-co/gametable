// Spaceus & Contactius Contract Definitions for GameTable
// Models venue Space tenancy in Firestore (/spaces/{spaceId}), member rosters, and staff roles.

export type SpaceRole = 'owner' | 'admin' | 'arbiter' | 'host' | 'member';

export type SpaceCategory = 'gaming_venue' | 'flgs' | 'boardgame_cafe' | 'wargaming_club' | 'tcg_store' | 'convention';

export interface VenueSpace {
  spaceId: string; // Firestore ID: "space-gathering-limerick"
  slug: string; // "the-gathering"
  name: string; // "The Gathering"
  tagline: string;
  category: SpaceCategory;
  firestorePath: string; // "/spaces/space-gathering-limerick"
  address: string;
  city: string;
  country: string;
  phone: string;
  email: string;
  website: string;
  openingHours: Record<string, string>;
  amenities: {
    wifi: boolean;
    wargamingTables: boolean;
    rpgRooms: boolean;
    licensedBar: boolean;
    foodAvailable: boolean;
    wheelchairAccessible: boolean;
    librarySize: number;
    tableCount: number;
  };
  socials: {
    discordUrl?: string;
    whatsappUrl?: string;
    facebookUrl?: string;
    instagramUrl?: string;
  };
  activeModules: ('assetus' | 'bookius' | 'calendarius' | 'eventius' | 'competios' | 'gametable')[];
  createdAt: string;
  updatedAt: string;
}

export interface SpaceMember {
  memberId: string;
  spaceId: string;
  displayName: string;
  email?: string;
  role: SpaceRole;
  joinedAt: string;
  attendedEventsCount: number;
}
