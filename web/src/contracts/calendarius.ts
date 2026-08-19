// Calendarius & Eventius Contract Definitions for GameTable
// Models Happenings in Firestore (/spaces/{spaceId}/happenings/{happeningId})
// Each happening maps to physical table assets in Assetus (/spaces/{spaceId}/assets/{assetId})

export type HappeningCategory = 'Organised Play' | 'TCG' | 'Wargaming' | 'TTRPG' | 'Board Games' | 'Open Play' | 'Convention';

export type HappeningType = 'tournament' | 'recurring_night' | 'league' | 'prerelease' | 'campaign' | 'open_play';

export interface CalendariusHappening {
  id: string; // Firestore document ID e.g. "happening-gathering-mtg-rcq"
  spaceId: string; // References /spaces/{spaceId}
  firestorePath: string; // "/spaces/{spaceId}/happenings/{id}"
  title: string;
  summary?: string;
  category: HappeningCategory;
  happeningType: HappeningType;
  dateOrDay: string;
  time: string;
  entryFee: string;
  description: string;
  maxSeats: number;
  currentRsvpCount: number;
  allocatedAssetIds: string[]; // references TableAsset ids in assetus: ['asset-tbl-01', 'asset-tbl-02', ...]
  allocatedTables: string[]; // ['Table 1', 'Table 2', ...]
  officialCode?: string; // e.g. WPN sanctioned code "WP-8291KZ"
  imageUrl: string;
  sourceUrl?: string; // e.g. "https://www.gathering.ie/events/magic-the-gathering-modern-regional-qualifier"
  rsvps?: string[];
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  createdAt: string;
  updatedAt: string;
}

export interface EventParticipant {
  id: string;
  spaceId: string;
  happeningId: string;
  displayName: string;
  status: 'going' | 'maybe' | 'cancelled';
  respondedAt: string;
  note?: string;
}
