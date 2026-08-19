import type { TreeNode } from 'primeng/api';

import type { MatchRecord, TournamentRecord } from './tournament.types';

/** Data payload carried by each org-chart node — one bracket match. */
export interface BracketNodeData {
  match: MatchRecord;
  roundName: string;
  playerAName: string;
  playerBName: string;
}

/**
 * Builds a PrimeNG `p-organizationchart` tree from a single-elimination
 * `TournamentRecord`. A tree only maps onto single-elimination — round-robin
 * has no such parent/child structure — which is why this page is scoped to
 * `format === 'single_elimination'` (see AGENTS.md: round-robin is explicitly
 * out of scope here).
 *
 * Bracket convention: within each round, match `i` (0-indexed) is fed by
 * matches `2i` and `2i+1` of the previous round. The final round therefore
 * has exactly one match, which becomes the tree root; org charts read root
 * at the top with children below, so the final sits at the top and the
 * earliest round renders as the leaves.
 */
export function buildBracketTree(tournament: TournamentRecord): TreeNode<BracketNodeData>[] {
  const roundsAscending = [...tournament.rounds].sort((a, b) => a.roundNumber - b.roundNumber);
  if (roundsAscending.length === 0) return [];

  const entrantName = (id: string): string =>
    tournament.entrants.find((e) => e.id === id)?.name ?? id;

  const nodeFor = (roundIndexDesc: number, matchIndex: number): TreeNode<BracketNodeData> => {
    const round = roundsAscending[roundsAscending.length - 1 - roundIndexDesc];
    const match = round.matches[matchIndex];
    const node: TreeNode<BracketNodeData> = {
      key: match.matchId,
      expanded: true,
      data: {
        match,
        roundName: round.name,
        playerAName: entrantName(match.playerAId),
        playerBName: entrantName(match.playerBId),
      },
    };
    const hasPreviousRound = roundIndexDesc + 1 < roundsAscending.length;
    if (hasPreviousRound) {
      node.children = [
        nodeFor(roundIndexDesc + 1, matchIndex * 2),
        nodeFor(roundIndexDesc + 1, matchIndex * 2 + 1),
      ];
    }
    return node;
  };

  return [nodeFor(0, 0)];
}
