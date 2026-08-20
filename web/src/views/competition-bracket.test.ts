import { describe, it, expect } from 'vitest';
import {
  formatScheduledAt,
  groupMatchesByRound,
  renderTournamentDetailHtml,
} from './competition-bracket.ts';
import { CompetiosTournamentDetail } from '../api/competios-api.ts';

const TOURNAMENT: CompetiosTournamentDetail = {
  eventCanonicalPath: '/events/the-gathering-lorcana-summer-cup',
  tournament: {
    slug: 'main',
    canonicalPath: '/events/the-gathering-lorcana-summer-cup/tournaments/main',
    name: 'Main Bracket',
    activityKey: 'organiser-scored',
    entryKind: 'individual',
    format: 'single-elimination',
    capacity: 4,
    admission: 'invite-only',
    lifecycle: 'published',
    status: 'active',
    version: 1,
    competitionVersion: 5,
    enrolledCount: 4,
    waitlistedCount: 0,
    price: {
      offerID: 'o', offerVersion: 1, amountMinor: 0, currency: 'EUR',
      chargeBasis: 'per-entry', offerChecksum: 'c', fulfilmentMode: 'at-venue',
    },
  },
  matches: [
    {
      round: 2, roundName: 'Final', position: 1, status: 'pending',
      schedulingStatus: 'not-requested', participants: [],
    },
    {
      round: 1, roundName: 'Semifinals', position: 2, status: 'started',
      schedulingStatus: 'negotiating',
      participants: [{ displayName: 'Cara Ní Bhriain' }, { displayName: 'Tom Walsh' }],
    },
    {
      round: 1, roundName: 'Semifinals', position: 1, status: 'completed',
      schedulingStatus: 'confirmed', scheduledAt: '2026-08-22T18:30:00Z',
      participants: [
        { displayName: 'Aoife Byrne', rank: 1, result: 'win', advanced: true },
        { displayName: 'Seán O’Neill', rank: 2, result: 'loss', advanced: false },
      ],
    },
  ],
  standings: [
    { rank: 1, displayName: 'Aoife Byrne', played: 1, wins: 1, draws: 0, losses: 0, points: 3 },
    { rank: 2, displayName: 'Seán O’Neill', played: 1, wins: 0, draws: 0, losses: 1, points: 0 },
  ],
};

describe('groupMatchesByRound', () => {
  it('orders rounds and positions by what Competios says, not input order', () => {
    const rounds = groupMatchesByRound(TOURNAMENT.matches);
    expect(rounds.map((r) => r.name)).toEqual(['Semifinals', 'Final']);
    expect(rounds[0].matches.map((m) => m.position)).toEqual([1, 2]);
  });

  it('falls back to a numbered round only when Competios sent no name', () => {
    const rounds = groupMatchesByRound([
      { round: 3, roundName: '', position: 1, status: 'pending', schedulingStatus: 'not-requested', participants: [] },
    ]);
    expect(rounds[0].name).toBe('Round 3');
  });

  it('handles an empty fixture list', () => {
    expect(groupMatchesByRound([])).toEqual([]);
  });
});

describe('formatScheduledAt', () => {
  it('returns undefined when Competios has no time', () => {
    expect(formatScheduledAt(undefined)).toBeUndefined();
    expect(formatScheduledAt('')).toBeUndefined();
  });

  it('returns an unparseable value untouched rather than "Invalid Date"', () => {
    expect(formatScheduledAt('not-a-date')).toBe('not-a-date');
  });

  it('formats a real timestamp', () => {
    const formatted = formatScheduledAt('2026-08-22T18:30:00Z');
    expect(formatted).toBeTruthy();
    expect(formatted).not.toBe('Invalid Date');
  });
});

describe('renderTournamentDetailHtml', () => {
  it('renders every round, entrant and standing from the projection', () => {
    const html = renderTournamentDetailHtml(TOURNAMENT);
    expect(html).toContain('Semifinals');
    expect(html).toContain('Final');
    expect(html).toContain('Aoife Byrne');
    expect(html).toContain('Cara Ní Bhriain');
    expect(html).toContain('Standings');
    // Standings row: played / wins / draws / losses / points all rendered.
    expect(html).toContain('>3</td>');
  });

  it('shows an unplayed knockout slot as awaiting entrants, never as a bye', () => {
    const html = renderTournamentDetailHtml(TOURNAMENT);
    expect(html).toContain('Awaiting entrants');
  });

  it('distinguishes "time being agreed" from "time not set"', () => {
    const html = renderTournamentDetailHtml(TOURNAMENT);
    // The negotiating semifinal and the not-requested final must read
    // differently — collapsing both to "TBC" would hide the organiser's
    // outstanding action.
    expect(html).toContain('Time being agreed');
    expect(html).toContain('Time not set');
  });

  it('says fixtures are pending rather than rendering an empty bracket', () => {
    const html = renderTournamentDetailHtml({ ...TOURNAMENT, matches: [], standings: [] });
    expect(html).toContain('Fixtures are published once entries close');
    expect(html).not.toContain('bracket-wrapper');
    expect(html).not.toContain('Standings');
  });

  it('shows the champion only once Competios has declared one', () => {
    expect(renderTournamentDetailHtml(TOURNAMENT)).not.toContain('Champion:');
    const finished = { ...TOURNAMENT, champion: 'Aoife Byrne' };
    expect(renderTournamentDetailHtml(finished)).toContain('🏆 Champion: Aoife Byrne');
  });

  it('never invents a physical table number', () => {
    // Table allocation is GameTable's own job and is not built yet
    // (the-gathering-pilot task-11's other half). A placeholder here would be
    // a fabrication on a public page.
    const html = renderTournamentDetailHtml(TOURNAMENT);
    expect(html).not.toMatch(/Table\s*\d/i);
  });

  it('escapes entrant names so a display name cannot inject markup', () => {
    const hostile: CompetiosTournamentDetail = {
      ...TOURNAMENT,
      champion: '<img src=x onerror=alert(1)>',
      matches: [
        {
          round: 1, roundName: '<b>R</b>', position: 1, status: 'completed',
          schedulingStatus: 'confirmed',
          participants: [{ displayName: '<script>alert(1)</script>' }],
        },
      ],
      standings: [
        { rank: 1, displayName: '"><script>x</script>', played: 1, wins: 1, draws: 0, losses: 0, points: 3 },
      ],
    };
    const html = renderTournamentDetailHtml(hostile);
    // What matters is that no attacker-supplied value opens a tag. The literal
    // text "onerror=" surviving inside an escaped string is harmless, so this
    // asserts on raw tag openings rather than on scary-looking substrings.
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('<b>R</b>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('&lt;img');
    expect(html).toContain('&lt;b&gt;R&lt;/b&gt;');
  });
});
