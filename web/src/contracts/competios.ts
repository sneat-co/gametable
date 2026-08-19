// Competios Contract Definitions & Utilities for GameTable
// Models tournament formats, table pairing allocations, results integrity, and TRF export.

export type TournamentFormat = 'single_elimination' | 'round_robin';

export interface TournamentRecord {
  tournamentId: string;
  spaceId: string;
  title: string;
  gameTitle: string;
  format: TournamentFormat;
  status: 'draft' | 'in_progress' | 'completed';
  entrants: TournamentEntrant[];
  rounds: TournamentRound[];
  winnerId?: string;
  createdAt: string;
}

export interface TournamentEntrant {
  id: string;
  name: string;
  seed?: number;
  score: number;
}

export interface TournamentRound {
  roundNumber: number;
  name: string;
  matches: MatchRecord[];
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

/**
 * Generates a standard FIDE/ICU TRF (Tournament Report File) string
 * for rated chess and federation submission.
 */
export function exportToTRF(tournament: TournamentRecord): string {
  const lines: string[] = [];
  lines.push(`012 ${tournament.title}`);
  lines.push(`022 ${tournament.spaceId}`);
  lines.push(`032 IRL`);
  lines.push(`042 ${new Date().toISOString().slice(0, 10)}`);
  lines.push(`052 ${tournament.format}`);
  lines.push(`062 ${tournament.entrants.length}`);

  tournament.entrants.forEach((entrant, idx) => {
    const num = (idx + 1).toString().padStart(4, ' ');
    const name = entrant.name.padEnd(33, ' ');
    const score = entrant.score.toFixed(1).padStart(4, ' ');
    lines.push(`001 ${num} m  ${name} ${score}`);
  });

  return lines.join('\n');
}
