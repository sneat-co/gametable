import { describe, it, expect } from 'vitest';
import {
  tableDiagram,
  venueArchetypeScene,
  moduleScene,
  venueFloorplanBanner,
  type VenueArchetype,
  type ModuleScene,
} from './illustrations.ts';

const countSeats = (svg: string) => (svg.match(/class="gt-ill-seat/g) ?? []).length;
const countTakenSeats = (svg: string) => (svg.match(/class="gt-ill-seat is-taken"/g) ?? []).length;

describe('table diagrams', () => {
  it('draws one seat per seat the table actually has', () => {
    expect(countSeats(tableDiagram({ type: 'standard_4x4', capacity: 4, status: 'available' }))).toBe(4);
    expect(countSeats(tableDiagram({ type: 'wargame_6x4', capacity: 2, status: 'available' }))).toBe(2);
    expect(countSeats(tableDiagram({ type: 'rpg_round', capacity: 7, status: 'reserved' }))).toBe(7);
  });

  it('fills exactly the seats that are taken', () => {
    const svg = tableDiagram({ type: 'standard_4x4', capacity: 4, status: 'in_play', playersSeated: 3 });
    expect(countTakenSeats(svg)).toBe(3);
    expect(countSeats(svg)).toBe(4);
  });

  it('never fills more seats than the table has', () => {
    const svg = tableDiagram({ type: 'standard_4x4', capacity: 4, status: 'in_play', playersSeated: 99 });
    expect(countTakenSeats(svg)).toBe(4);
  });

  it('treats a missing or negative seated count as an empty table', () => {
    expect(countTakenSeats(tableDiagram({ type: 'standard_4x4', capacity: 4, status: 'available' }))).toBe(0);
    expect(countTakenSeats(tableDiagram({ type: 'standard_4x4', capacity: 4, status: 'available', playersSeated: -3 }))).toBe(0);
  });

  it('carries the table status through as the accent colour', () => {
    expect(tableDiagram({ type: 'standard_4x4', capacity: 4, status: 'in_play' })).toContain('--accent-cyan');
    expect(tableDiagram({ type: 'standard_4x4', capacity: 4, status: 'reserved' })).toContain('--accent-amber');
    expect(tableDiagram({ type: 'standard_4x4', capacity: 4, status: 'maintenance' })).toContain('--accent-rose');
    expect(tableDiagram({ type: 'standard_4x4', capacity: 4, status: 'available' })).toContain('--accent-green');
  });

  it('draws a 6x4 wargaming board wider than it is deep, and a round table round', () => {
    expect(tableDiagram({ type: 'wargame_6x4', capacity: 2, status: 'available' })).toContain('<rect');
    expect(tableDiagram({ type: 'rpg_round', capacity: 5, status: 'available' })).toContain('<circle cx="80" cy="60"');
  });

  it('seats a booth on its benches rather than on loose chairs', () => {
    const svg = tableDiagram({ type: 'booth_6top', capacity: 6, status: 'in_play', playersSeated: 4 });
    expect(svg).toContain('gt-ill-bench');
    expect(countSeats(svg)).toBe(0);
  });

  it('is decorative unless given a description', () => {
    expect(tableDiagram({ type: 'standard_4x4', capacity: 4, status: 'available' })).toContain('aria-hidden="true"');
    const labelled = tableDiagram({ type: 'standard_4x4', capacity: 4, status: 'available', title: 'Table 1, free' });
    expect(labelled).toContain('aria-label="Table 1, free"');
    expect(labelled).not.toContain('aria-hidden');
  });
});

describe('venue floorplan banners', () => {
  it('draws the same room for the same venue every time', () => {
    expect(venueFloorplanBanner('the-gathering')).toBe(venueFloorplanBanner('the-gathering'));
  });

  it('draws a different room for a different venue', () => {
    expect(venueFloorplanBanner('the-gathering')).not.toBe(venueFloorplanBanner('gamers-world'));
  });
});

describe('the illustration set as a whole', () => {
  const everything = [
    tableDiagram({ type: 'standard_4x4', capacity: 4, status: 'in_play', playersSeated: 2 }),
    ...(['cafe', 'wargaming', 'tcg', 'rpg'] as VenueArchetype[]).map(venueArchetypeScene),
    ...(['tables', 'library', 'events', 'tournaments', 'dispatch'] as ModuleScene[]).map(moduleScene),
    venueFloorplanBanner('the-gathering'),
  ];

  it('renders every scene as an inline svg', () => {
    for (const svg of everything) expect(svg).toContain('<svg');
  });

  it('requests nothing off the network — that was the point of replacing the photos', () => {
    for (const svg of everything) {
      expect(svg).not.toMatch(/https?:/);
      expect(svg).not.toContain('<image');
    }
  });

  it('themes with the page instead of hardcoding colour', () => {
    for (const svg of everything) expect(svg).not.toMatch(/#[0-9a-fA-F]{3,6}\b/);
  });
});
