// Live bracket and standings for one competition, projected from Competios.
//
// the-gathering-pilot task-11: "players follow the bracket on their own
// phones". Competios owns every value here — fixtures, progression, standings,
// champion — and this file only renders what its public Tournament projection
// carries. Nothing is derived: if Competios has not scheduled a contest, this
// says so rather than inventing a time, and if a match has no result yet it
// shows the pairing without a winner.
//
// Physical table numbers are the one thing GameTable owns and Competios does
// not. They are not rendered yet: the venue's tables become real Assetus
// assets in task-9, and allocating a fixture to one is task-11's other half.
// A placeholder table number here would be a fabrication on a public page.

import {
  CompetiosMatch,
  CompetiosStanding,
  CompetiosTournamentDetail,
} from '../api/competios-api.ts';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Competios' contest status vocabulary (backend/competios/types.go), mapped to
 * something a player reading their phone understands. An unrecognised value is
 * shown verbatim rather than guessed at.
 */
const MATCH_STATUS_LABEL: Record<string, string> = {
  pending: 'Not started',
  ready: 'Ready to play',
  'awaiting-tiebreak': 'Awaiting tie-break',
  'awaiting-adjudication': 'Awaiting adjudication',
  started: 'In play',
  completed: 'Final',
  voided: 'Voided',
};

/**
 * Formats a Competios ISO timestamp for a player standing in the venue.
 *
 * Deliberately renders in the reader's own locale and timezone rather than the
 * venue's: someone checking the bracket on their phone wants their own clock.
 * An unparseable value is returned untouched instead of becoming "Invalid
 * Date".
 */
export function formatScheduledAt(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString(undefined, {
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Groups matches into rounds, preserving Competios' own round and position
 * ordering. Round names come from the projection ("Semifinals", "Final", or a
 * round-robin round label) — this never names a round itself, because the name
 * depends on a format only Competios knows.
 */
export function groupMatchesByRound(matches: CompetiosMatch[]): { name: string; matches: CompetiosMatch[] }[] {
  const rounds = new Map<number, { name: string; matches: CompetiosMatch[] }>();
  for (const match of matches) {
    const existing = rounds.get(match.round);
    if (existing) {
      existing.matches.push(match);
    } else {
      rounds.set(match.round, { name: match.roundName || `Round ${match.round}`, matches: [match] });
    }
  }
  return [...rounds.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, round]) => ({
      name: round.name,
      matches: [...round.matches].sort((a, b) => a.position - b.position),
    }));
}

function renderParticipantHtml(match: CompetiosMatch): string {
  if (match.participants.length === 0) {
    // A knockout fixture whose feeder match has not been played yet.
    return `<div style="color: var(--text-dim); font-style: italic;">Awaiting entrants</div>`;
  }
  return match.participants
    .map((participant) => {
      const advanced = participant.advanced === true;
      const eliminated = participant.advanced === false;
      const colour = advanced ? 'var(--accent-green)' : eliminated ? 'var(--text-dim)' : '#fff';
      const weight = advanced ? '800' : '600';
      const result = participant.result ? ` <span style="color: var(--text-muted); font-weight: 600;">${escapeHtml(participant.result)}</span>` : '';
      const rank = participant.rank ? `<span style="color: var(--text-dim); font-family: var(--font-mono); font-size: 0.7rem;">#${participant.rank}</span> ` : '';
      return `<div style="color: ${colour}; font-weight: ${weight}; display: flex; gap: 0.4rem; align-items: baseline;">${rank}<span>${escapeHtml(participant.displayName)}</span>${result}${advanced ? ' <span title="Advanced">▲</span>' : ''}</div>`;
    })
    .join('');
}

function renderMatchHtml(match: CompetiosMatch): string {
  const status = MATCH_STATUS_LABEL[match.status] ?? match.status;
  const scheduled = formatScheduledAt(match.scheduledAt);
  // Competios distinguishes "no time asked for" from "a time was requested and
  // not yet agreed". Collapsing both into "TBC" would hide the organiser's
  // outstanding action, so they read differently.
  const timing = scheduled
    ? `🕒 ${escapeHtml(scheduled)}`
    : match.schedulingStatus === 'negotiating'
      ? 'Time being agreed'
      : 'Time not set';
  return `
    <div class="bracket-match" style="background: rgba(15, 23, 42, 0.5); border: 1px solid var(--border-subtle); border-radius: 8px; padding: 0.7rem 0.85rem; display: flex; flex-direction: column; gap: 0.4rem;">
      <div style="display: flex; justify-content: space-between; gap: 0.5rem; font-size: 0.7rem; color: var(--text-dim); font-family: var(--font-mono); text-transform: uppercase;">
        <span>Match ${match.position}</span>
        <span>${escapeHtml(status)}</span>
      </div>
      <div style="display: flex; flex-direction: column; gap: 0.25rem; font-size: 0.9rem;">
        ${renderParticipantHtml(match)}
      </div>
      <div style="font-size: 0.75rem; color: var(--text-muted);">${timing}</div>
    </div>
  `;
}

function renderStandingsHtml(standings: CompetiosStanding[]): string {
  if (standings.length === 0) return '';
  return `
    <div style="margin-top: 1.25rem;">
      <h5 style="font-size: 0.95rem; font-weight: 700; margin: 0 0 0.6rem;">Standings</h5>
      <div style="overflow-x: auto;">
        <table style="width: 100%; border-collapse: collapse; font-size: 0.8rem; min-width: 22rem;">
          <thead>
            <tr style="color: var(--text-dim); text-align: left; font-family: var(--font-mono); font-size: 0.7rem; text-transform: uppercase;">
              <th style="padding: 0.35rem 0.5rem;">#</th>
              <th style="padding: 0.35rem 0.5rem;">Player</th>
              <th style="padding: 0.35rem 0.5rem;">P</th>
              <th style="padding: 0.35rem 0.5rem;">W</th>
              <th style="padding: 0.35rem 0.5rem;">D</th>
              <th style="padding: 0.35rem 0.5rem;">L</th>
              <th style="padding: 0.35rem 0.5rem;">Pts</th>
            </tr>
          </thead>
          <tbody>
            ${standings
              .map(
                (standing) => `
            <tr style="border-top: 1px solid var(--border-subtle);">
              <td style="padding: 0.4rem 0.5rem; color: var(--text-dim); font-family: var(--font-mono);">${standing.rank}</td>
              <td style="padding: 0.4rem 0.5rem; color: #fff; font-weight: 600;">${escapeHtml(standing.displayName)}</td>
              <td style="padding: 0.4rem 0.5rem;">${standing.played}</td>
              <td style="padding: 0.4rem 0.5rem; color: var(--accent-green); font-weight: 700;">${standing.wins}</td>
              <td style="padding: 0.4rem 0.5rem;">${standing.draws}</td>
              <td style="padding: 0.4rem 0.5rem;">${standing.losses}</td>
              <td style="padding: 0.4rem 0.5rem; font-weight: 800;">${standing.points}</td>
            </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

/**
 * The whole detail panel for one competition.
 *
 * A tournament that has not been locked yet has no fixtures at all, which is a
 * real and common state before the doors open — it gets an explicit message
 * rather than an empty panel that reads like a loading failure.
 */
export function renderTournamentDetailHtml(detail: CompetiosTournamentDetail): string {
  const rounds = groupMatchesByRound(detail.matches ?? []);
  const championHtml = detail.champion
    ? `<div style="margin-bottom: 1rem; padding: 0.7rem 1rem; background: rgba(245, 158, 11, 0.12); border: 1px solid rgba(245, 158, 11, 0.45); border-radius: 8px; color: #fde68a; font-weight: 700;">🏆 Champion: ${escapeHtml(detail.champion)}</div>`
    : '';

  const bracketHtml =
    rounds.length === 0
      ? `<div style="padding: 1.25rem; text-align: center; color: var(--text-muted); background: var(--bg-card); border: 1px solid var(--border-subtle); border-radius: 8px;">
           Fixtures are published once entries close.
         </div>`
      : `<div class="bracket-wrapper" style="display: flex; gap: 1rem; overflow-x: auto; padding-bottom: 0.5rem;">
           ${rounds
             .map(
               (round) => `
           <div style="min-width: 14rem; flex: 0 0 auto; display: flex; flex-direction: column; gap: 0.6rem;">
             <div style="font-size: 0.75rem; font-weight: 700; color: var(--accent-cyan); text-transform: uppercase; font-family: var(--font-mono);">${escapeHtml(round.name)}</div>
             ${round.matches.map(renderMatchHtml).join('')}
           </div>`,
             )
             .join('')}
         </div>`;

  return `${championHtml}${bracketHtml}${renderStandingsHtml(detail.standings ?? [])}`;
}
