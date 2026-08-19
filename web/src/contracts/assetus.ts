// Assetus Contract Definitions for GameTable
// Models physical board games, tables, rooms, conditions, and asset tracking.

export type AssetCategory = 'game' | 'table' | 'room' | 'equipment';
export type GameComplexity = 'Light / Party' | 'Medium / Strategy' | 'Heavy / Expert';
export type AssetCondition = 'Mint' | 'Good' | 'Worn' | 'Damaged';
export type TableShapeType = 'standard_4x4' | 'wargame_6x4' | 'rpg_round' | 'booth_6top';

export interface BaseAsset {
  id: string;
  spaceId: string;
  category: AssetCategory;
  title: string;
  condition: AssetCondition;
  notes?: string;
}

/**
 * Each physical board game in the venue library is an Assetus asset.
 */
export interface GameAsset extends BaseAsset {
  category: 'game';
  publisher?: string;
  yearPublished?: number;
  minPlayers: number;
  maxPlayers: number;
  playTimeMinutes: number;
  complexity: GameComplexity;
  shelfLocation: string;
  missingComponentsNote?: string;
  totalCopies: number;
  availableCopies: number;
  bggId?: string;
  description: string;
  tags: string[];
}

/**
 * Each physical table in the venue is an Assetus asset (category: 'table').
 */
export interface TableAsset extends BaseAsset {
  category: 'table';
  tableNumber: string;
  room: string;
  shape: TableShapeType;
  dimensions: string;
  capacity: number;
  attachedEquipment?: string[];
}

export interface GameCheckoutRecord {
  checkoutId: string;
  gameId: string;
  tableAssetId: string;
  checkedOutAt: string;
  checkedInAt?: string;
  checkedOutByStaff: string;
  conditionOnReturn?: AssetCondition;
  notes?: string;
}
