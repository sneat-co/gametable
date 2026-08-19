/**
 * Bracket data shapes for the GameTable venue competition page.
 *
 * These mirror the shapes already sketched in
 * `gametable/web/src/contracts/competios.ts` (`TournamentRecord`,
 * `TournamentRound`, `MatchRecord`, `TournamentEntrant`,
 * `TournamentFormat`) rather than importing that file directly — `web/` is
 * a separate Vite app outside this pnpm workspace and must stay untouched,
 * and `sneat-co/ext-gametable` (the real published contract package) does
 * not exist yet (founder ruling: it waits until something outside GameTable
 * consumes it).
 *
 * One deliberate difference: `TournamentRecord` in `web/src/contracts` carries
 * a `spaceId` field. `dal4competios/repository.go` states Competios
 * competitions are intentionally global, not space-scoped, and how a
 * GameTable venue Space links to a competition is still an open design
 * question the founder is writing up. This mirror omits `spaceId` rather
 * than perpetuating an assumption that hasn't been decided yet — venue
 * context for this page is carried separately (see `VenueSummary` below),
 * not folded into the tournament record.
 */

export type TournamentFormat = 'single_elimination' | 'round_robin';

export interface TournamentEntrant {
  id: string;
  name: string;
  seed?: number;
  score: number;
}

export interface MatchRecord {
  matchId: string;
  tableNumber: string;
  playerAId: string;
  playerBId: string;
  scoreA?: number;
  scoreB?: number;
  winnerId?: string;
  isComplete: boolean;
}

export interface TournamentRound {
  roundNumber: number;
  name: string;
  matches: MatchRecord[];
}

export interface TournamentRecord {
  tournamentId: string;
  title: string;
  gameTitle: string;
  format: TournamentFormat;
  status: 'draft' | 'in_progress' | 'completed';
  entrants: TournamentEntrant[];
  rounds: TournamentRound[];
  winnerId?: string;
  createdAt: string;
}

/** GameTable-owned venue context — not part of any Competios contract. */
export interface VenueSummary {
  name: string;
  address: string;
}
