import { describe, it, expect } from 'vitest';
import {
  DEMO_DATA_LABEL,
  STORED_PLAN_EMPTY_MESSAGE,
  STORED_PLAN_LABEL,
  formatSavedAt,
  planFromLocalTables,
  renderLocalFloorPlanPreviewHtml,
  renderStoredFloorPlanHtml,
  renderUnreadablePlanNoticeHtml,
  storedPlanPanelAction,
} from './floor-plan-preview.ts';
import { createItemFromPreset, emptyPlan, type Plan } from '../plan-editor/index.ts';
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

describe('renderStoredFloorPlanHtml', () => {
  function storedPlan(): Plan {
    return {
      ...emptyPlan(1200, 800),
      items: [
        createItemFromPreset('tbl-1', 'square', { x: 200, y: 200 }),
        createItemFromPreset('tbl-2', 'round', { x: 600, y: 400 }),
      ],
    };
  }

  it('says the layout is the venue’s stored one, not this browser’s', () => {
    const html = renderStoredFloorPlanHtml(storedPlan(), 'the-gathering');
    expect(html).toContain(STORED_PLAN_LABEL);
    expect(html).not.toContain(DEMO_DATA_LABEL);
  });

  it('draws every stored placement through the same renderer as the editor', () => {
    const html = renderStoredFloorPlanHtml(storedPlan(), 'the-gathering');
    expect((html.match(/data-plan-item="/g) ?? []).length).toBe(2);
    expect(html).toContain('aria-label="Saved layout of 2 tables"');
  });

  it('keeps the render read-only — nothing here is in the tab order', () => {
    // Only the editor writes a layout. A focusable, activatable table on a
    // dashboard panel would promise an edit this panel cannot make.
    expect(renderStoredFloorPlanHtml(storedPlan(), 'x')).not.toContain('tabindex');
  });

  it('names when it was last saved, when the record says', () => {
    expect(renderStoredFloorPlanHtml(storedPlan(), 'x', { updatedAt: '2026-09-01T10:00:00Z' })).toContain(
      `last saved ${formatSavedAt('2026-09-01T10:00:00Z')}`,
    );
    expect(renderStoredFloorPlanHtml(storedPlan(), 'x', { updatedAt: '' })).not.toContain('last saved');
  });

  it('shows an empty room honestly rather than falling back to demo tables', () => {
    const html = renderStoredFloorPlanHtml(emptyPlan(1200, 800), 'the-gathering');
    expect(html).toContain(STORED_PLAN_EMPTY_MESSAGE);
    expect(html).toContain(STORED_PLAN_LABEL);
    expect(html).not.toContain('data-plan-item=');
  });

  it('still links through to the editor', () => {
    expect(renderStoredFloorPlanHtml(storedPlan(), 'the-gathering')).toContain(
      'href="/manage/venue/the-gathering/floor-plan"',
    );
  });
});

describe('formatSavedAt', () => {
  it('turns a record timestamp into something an operator reads', () => {
    const shown = formatSavedAt('2026-09-01T10:00:00Z');
    expect(shown).not.toBe('2026-09-01T10:00:00Z');
    expect(shown).toMatch(/2026/);
  });

  it('hands back an unparseable value untouched rather than inventing a date', () => {
    expect(formatSavedAt('not a timestamp')).toBe('not a timestamp');
    expect(formatSavedAt('')).toBe('');
  });
});

describe('storedPlanPanelAction — the honesty rules, without a DOM', () => {
  const plan = (): Plan => ({
    ...emptyPlan(1200, 800),
    items: [createItemFromPreset('tbl-1', 'square', { x: 200, y: 200 })],
  });

  it('replaces the demo preview when the venue’s own record was read', () => {
    const action = storedPlanPanelAction({ kind: 'loaded', plan: plan(), updatedAt: '' }, 'the-gathering');
    expect(action.kind).toBe('replace');
    expect(action.kind === 'replace' && action.html).toContain(STORED_PLAN_LABEL);
  });

  it('replaces it for an EMPTY stored plan too', () => {
    // Once this browser can see the real record, demo furniture in its place
    // would be less true than an empty room and a sentence.
    const action = storedPlanPanelAction(
      { kind: 'loaded', plan: emptyPlan(1200, 800), updatedAt: '' },
      'the-gathering',
    );
    expect(action.kind).toBe('replace');
    expect(action.kind === 'replace' && action.html).toContain(STORED_PLAN_EMPTY_MESSAGE);
  });

  it('keeps the labelled demo preview when nothing was learned about the layout', () => {
    // "Not registered in this browser" and "could not check which venues you
    // manage" are facts about the session. A transport failure is a missing
    // route, a CORS rejection or a dead network, indistinguishable from here.
    expect(storedPlanPanelAction({ kind: 'unresolved' }, 'x')).toEqual({ kind: 'keep' });
    expect(storedPlanPanelAction({ kind: 'unreachable' }, 'x')).toEqual({ kind: 'keep' });
  });

  it('speaks up for the one failure the browser genuinely knows about', () => {
    const action = storedPlanPanelAction({ kind: 'unreadable', detail: 'unknown outline kind' }, 'x');
    expect(action.kind).toBe('notice');
    expect(action.kind === 'notice' && action.html).toContain('cannot read');
  });
});

describe('renderUnreadablePlanNoticeHtml', () => {
  it('says a record exists and that the picture below is not it', () => {
    const html = renderUnreadablePlanNoticeHtml('unknown outline kind "hexagon"');
    expect(html).toContain('cannot read');
    expect(html).toContain('data-floor-plan-unreadable');
    expect(html).toContain('unknown outline kind "hexagon"');
  });

  it('escapes the detail, which comes from a stored record', () => {
    expect(renderUnreadablePlanNoticeHtml('<script>alert(1)</script>')).not.toContain('<script>');
  });
});
