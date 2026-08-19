import type {
  MatchRecord,
  TournamentEntrant,
  TournamentRecord,
  TournamentRound,
  VenueSummary,
} from './tournament.types';

/**
 * ⚠️ FIXTURE DATA — NOT REAL. ⚠️
 *
 * Hard-coded, in-memory sample data for the venue competition page scaffold.
 * Production Firestore (`sneat-eur3-1`) has zero Competios competitions as of
 * 2026-08-19 — Competios has never written one — so there is nothing real to
 * fetch yet. This constant exists only to prove the page renders against the
 * real DTO shapes (see `./tournament.types.ts`); it is not wired to any
 * service, HTTP client, or Firestore read, and nothing here should ever be
 * mistaken for a live read path.
 */

const ENTRANTS: TournamentEntrant[] = [
  { id: 'e1', name: 'Ari Voss', seed: 1, score: 3 },
  { id: 'e2', name: 'Priya Nandan', seed: 2, score: 2 },
  { id: 'e3', name: 'Leo Marchetti', seed: 3, score: 2 },
  { id: 'e4', name: 'Sana Okafor', seed: 4, score: 1 },
  { id: 'e5', name: 'Tomas Reyes', seed: 5, score: 1 },
  { id: 'e6', name: 'Nadia Kessler', seed: 6, score: 1 },
  { id: 'e7', name: 'Owen Bright', seed: 7, score: 0 },
  { id: 'e8', name: 'Mika Sorensen', seed: 8, score: 0 },
];

const QUARTERFINALS: MatchRecord[] = [
  {
    matchId: 'm-r1-1',
    tableNumber: '1',
    playerAId: 'e1',
    playerBId: 'e8',
    scoreA: 2,
    scoreB: 0,
    winnerId: 'e1',
    isComplete: true,
  },
  {
    matchId: 'm-r1-2',
    tableNumber: '2',
    playerAId: 'e4',
    playerBId: 'e5',
    scoreA: 1,
    scoreB: 2,
    winnerId: 'e5',
    isComplete: true,
  },
  {
    matchId: 'm-r1-3',
    tableNumber: '3',
    playerAId: 'e3',
    playerBId: 'e6',
    scoreA: 2,
    scoreB: 1,
    winnerId: 'e3',
    isComplete: true,
  },
  {
    matchId: 'm-r1-4',
    tableNumber: '4',
    playerAId: 'e2',
    playerBId: 'e7',
    scoreA: 2,
    scoreB: 0,
    winnerId: 'e2',
    isComplete: true,
  },
];

const SEMIFINALS: MatchRecord[] = [
  {
    matchId: 'm-r2-1',
    tableNumber: '1',
    playerAId: 'e1',
    playerBId: 'e5',
    scoreA: 2,
    scoreB: 1,
    winnerId: 'e1',
    isComplete: true,
  },
  {
    matchId: 'm-r2-2',
    tableNumber: '2',
    playerAId: 'e3',
    playerBId: 'e2',
    scoreA: 1,
    scoreB: 2,
    winnerId: 'e2',
    isComplete: true,
  },
];

const FINAL: MatchRecord[] = [
  {
    matchId: 'm-r3-1',
    tableNumber: '1',
    playerAId: 'e1',
    playerBId: 'e2',
    scoreA: 1,
    scoreB: 1,
    isComplete: false,
  },
];

const ROUNDS: TournamentRound[] = [
  { roundNumber: 1, name: 'Quarterfinals', matches: QUARTERFINALS },
  { roundNumber: 2, name: 'Semifinals', matches: SEMIFINALS },
  { roundNumber: 3, name: 'Final', matches: FINAL },
];

export const FIXTURE_TOURNAMENT: TournamentRecord = {
  tournamentId: 'fixture-tournament-1',
  title: 'Friday Night Skirmish — Summer Cup',
  gameTitle: 'Star Realms',
  format: 'single_elimination',
  status: 'in_progress',
  entrants: ENTRANTS,
  rounds: ROUNDS,
  createdAt: '2026-08-14T18:00:00.000Z',
};

export const FIXTURE_VENUE: VenueSummary = {
  name: 'The Gathering — Limerick',
  address: '14 Catherine Street, Limerick, Ireland',
};
