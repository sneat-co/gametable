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
 *
 * The EVENT identity below (venue name, tournament title, game, date) is
 * real — sourced from https://www.gathering.ie/events on 2026-08-19. The
 * PARTICIPANTS and every match RESULT are synthetic (Player A..H, made-up
 * scores) — The Gathering's site publishes no player names, entry fees,
 * formats, or capacities, and none are invented here. Do not mistake the
 * real event name for a real bracket: no Competios backend is connected.
 */

const ENTRANTS: TournamentEntrant[] = [
  { id: 'e1', name: 'Player A', seed: 1, score: 3 },
  { id: 'e2', name: 'Player B', seed: 2, score: 2 },
  { id: 'e3', name: 'Player C', seed: 3, score: 2 },
  { id: 'e4', name: 'Player D', seed: 4, score: 1 },
  { id: 'e5', name: 'Player E', seed: 5, score: 1 },
  { id: 'e6', name: 'Player F', seed: 6, score: 1 },
  { id: 'e7', name: 'Player G', seed: 7, score: 0 },
  { id: 'e8', name: 'Player H', seed: 8, score: 0 },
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
  // Real event name and game, reproduced exactly as gathering.ie writes
  // them. Chosen over the site's other listings because a championship
  // plausibly runs single elimination — the only shape this scaffold's
  // organization-chart bracket can represent.
  title: 'Battletech Irish Munster Championships',
  gameTitle: 'Battletech',
  format: 'single_elimination',
  status: 'in_progress',
  entrants: ENTRANTS,
  rounds: ROUNDS,
  // Event date per gathering.ie (27 June 2026); no real match results
  // exist yet, so this is not a "created" timestamp in any live-data sense.
  createdAt: '2026-06-27T00:00:00.000Z',
};

export const FIXTURE_VENUE: VenueSummary = {
  name: 'The Gathering',
  // Matches the address already used for this same venue in web/src (data.ts,
  // venue-registry.ts, operator-console.ts) — reused for consistency across
  // the demo, not independently invented here.
  address: '13 Thomas St, Limerick, Ireland',
};
