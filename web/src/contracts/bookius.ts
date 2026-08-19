// Bookius Contract Definitions for GameTable
// Models table bookable resources referencing underlying Assetus table assets, zones, and session reservations.

import { TableShapeType } from './assetus.ts';

export type TableOperationalStatus = 'available' | 'reserved' | 'in_play' | 'maintenance';

export interface BookableTableResource {
  id: string;
  assetId: string; // References the underlying Assetus table asset (category: 'table')
  spaceId: string;
  name: string;
  room: string;
  type: TableShapeType;
  dimensions: string;
  capacity: number;
  status: TableOperationalStatus;
  currentSession?: {
    sessionId: string;
    startedAt: string;
    expectedEndAt?: string;
    gameTitle?: string;
    groupName?: string;
    playerCount: number;
  };
  upcomingReservation?: {
    reservationId: string;
    customerName: string;
    startTime: string;
    endTime: string;
    partySize: number;
    notes?: string;
  };
}

export interface TableBookingRequest {
  resourceId: string;
  assetId: string;
  customerName: string;
  customerContact?: string;
  startTime: string;
  endTime: string;
  partySize: number;
  notes?: string;
}
