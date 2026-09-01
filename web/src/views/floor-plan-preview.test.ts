import { describe, it, expect } from 'vitest';
import { DEMO_DATA_LABEL, planFromLocalTables, renderLocalFloorPlanPreviewHtml } from './floor-plan-preview.ts';
import type { Table } from '../data.ts';

function table(overrides: Partial<Table> = {}): Table {
  return {
    id: 'tbl-1',
    assetId: 'asset-1',
    name: 'Table 1',
    type: 'standard_4x4',
    dimensions: '4ft x 4ft',
    capacity: 4,
    room: 'Main Hall',
    status: 'available',
    condition: 'Good',
    ...overrides,
  };
}

describe('planFromLocalTables', () => {
  it('draws one item per table, keeping its id, name and status', () => {
    const plan = planFromLocalTables([table(), table({ id: 'tbl-2', name: 'Table 2', status: 'in_play' })]);
    expect(plan.items).toHaveLength(2);
    expect(plan.items.map((i) => i.id)).toEqual(['tbl-1', 'tbl-2']);
    expect(plan.items[1]).toMatchObject({ label: 'Table 2', status: 'in_play' });
  });

  it('seats each table from its own capacity, so the picture states a fact', () => {
    const plan = planFromLocalTables([
      table({ capacity: 4 }),
      table({ id: 'tbl-2', type: 'rpg_round', capacity: 7 }),
      table({ id: 'tbl-3', type: 'wargame_6x4', capacity: 2 }),
    ]);
    expect(plan.items[0].seats).toHaveLength(4);
    expect(plan.items[1].seats).toHaveLength(7);
    expect(plan.items[2].seats).toHaveLength(2);
  });

  it('seats a booth on the two benches its shape has, not on its cover count', () => {
    const plan = planFromLocalTables([table({ type: 'booth_6top', capacity: 6 })]);
    expect(plan.items[0].seats).toHaveLength(2);
    expect(plan.items[0].seats.every((s) => s.kind === 'bench')).toBe(true);
  });

  it('spreads the tables across the floor without overlapping their positions', () => {
    const tables = Array.from({ length: 6 }, (_, i) => table({ id: `tbl-${i}`, name: `Table ${i}` }));
    const plan = planFromLocalTables(tables);
    const positions = new Set(plan.items.map((i) => `${i.x},${i.y}`));
    expect(positions.size).toBe(6);
    plan.items.forEach((item) => {
      expect(item.x).toBeGreaterThan(0);
      expect(item.x).toBeLessThan(plan.width);
      expect(item.y).toBeGreaterThan(0);
      expect(item.y).toBeLessThan(plan.height);
    });
  });

  it('gives an empty plan for no tables', () => {
    expect(planFromLocalTables([]).items).toEqual([]);
  });

  it('tolerates a table with no capacity', () => {
    const plan = planFromLocalTables([table({ capacity: 0 })]);
    expect(plan.items).toHaveLength(1);
    expect(plan.items[0].seats).toEqual([]);
  });
});

describe('renderLocalFloorPlanPreviewHtml', () => {
  // The data really is browser-local. Showing it unlabelled next to a real
  // editor would invite exactly the wrong conclusion.
  it('labels the data as this browser’s only, verbatim', () => {
    const html = renderLocalFloorPlanPreviewHtml([table()], 'the-gathering');
    expect(html).toContain(DEMO_DATA_LABEL);
    expect(DEMO_DATA_LABEL).toBe('Demo data (this browser only — not saved to your venue)');
  });

  it('links through to the editor for that venue', () => {
    expect(renderLocalFloorPlanPreviewHtml([table()], 'the-gathering')).toContain(
      'href="/manage/venue/the-gathering/floor-plan"',
    );
  });

  it('draws the tables and names the figure', () => {
    const html = renderLocalFloorPlanPreviewHtml([table(), table({ id: 'tbl-2' })], 'the-gathering');
    expect(html).toContain('<svg');
    expect(html).toContain('aria-label="Preview layout of 2 tables"');
    expect((html.match(/data-plan-item="/g) ?? []).length).toBe(2);
  });

  it('says when there is nothing to draw yet', () => {
    expect(renderLocalFloorPlanPreviewHtml([], 'the-gathering')).toContain('No tables yet');
  });

  it('singularises one table', () => {
    expect(renderLocalFloorPlanPreviewHtml([table()], 'x')).toContain('Preview layout of 1 table"');
  });
});
