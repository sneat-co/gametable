import { describe, it, expect } from 'vitest';
import {
  SEAT_RADIUS,
  defaultItemLabel,
  escapeAttribute,
  escapeText,
  renderItem,
  renderPlacementGrid,
  renderPlanSvg,
  renderVertexDraft,
  round,
} from './render.ts';
import { createItemFromPreset } from './operations.ts';
import { emptyPlan, type Plan, type PlanItem } from './model.ts';

function planWith(...items: PlanItem[]): Plan {
  return { ...emptyPlan(600, 400), items };
}

const countChairs = (svg: string) => (svg.match(/class="plan-seat plan-seat-chair"/g) ?? []).length;
const countBenches = (svg: string) => (svg.match(/class="plan-seat plan-seat-bench"/g) ?? []).length;

describe('renderPlanSvg', () => {
  it('draws an empty room for an empty plan — never anybody else’s tables', () => {
    const svg = renderPlanSvg(emptyPlan(600, 400));
    expect(svg).toContain('<svg');
    expect(svg).toContain('class="plan-floor"');
    expect(svg).not.toContain('plan-item');
    expect(countChairs(svg)).toBe(0);
  });

  it('sets a viewBox that covers the floor plus its padding', () => {
    expect(renderPlanSvg(emptyPlan(600, 400), { padding: 20 })).toContain('viewBox="-20 -20 640 440"');
  });

  it('names the figure when given a title and hides it when not', () => {
    expect(renderPlanSvg(emptyPlan(), { title: 'The Gathering floor plan' })).toContain(
      'role="img" aria-label="The Gathering floor plan"',
    );
    expect(renderPlanSvg(emptyPlan())).toContain('aria-hidden="true" focusable="false"');
  });

  it('uses CSS custom properties and no literal colours', () => {
    const svg = renderPlanSvg(planWith(createItemFromPreset('tbl-1', 'square', { x: 100, y: 100 })), {
      grid: { cols: 2, rows: 2 },
    });
    expect(svg).toContain('var(--plan-floor-fill)');
    expect(svg).toContain('var(--plan-item-fill)');
    expect(svg).toContain('var(--plan-seat-fill)');
    // The /manage surface runs the light theme while the console carries dark
    // inline styles; a literal hex here would be wrong in one of them.
    expect(svg).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(svg).not.toMatch(/\brgba?\(/);
  });

  it('draws one seat per seat the item has', () => {
    const svg = renderPlanSvg(
      planWith(
        createItemFromPreset('tbl-1', 'round', { x: 100, y: 100 }),
        createItemFromPreset('tbl-2', 'booth', { x: 300, y: 200 }),
      ),
    );
    expect(countChairs(svg)).toBe(6);
    expect(countBenches(svg)).toBe(2);
  });
});

describe('renderItem', () => {
  const item = createItemFromPreset('tbl-1', 'square', { x: 250, y: 150 }, {}, { label: 'Table 1', status: 'available' });

  it('applies exactly one rotation, on the item group', () => {
    const rotated = { ...item, rotationDeg: 45 };
    const svg = renderItem(rotated);
    expect(svg).toContain('transform="translate(250 150) rotate(45)"');
    // The counter-rotation of the label is the only other rotate on the group,
    // and every seat rotate belongs to a bench, of which a square has none.
    expect((svg.match(/rotate\(/g) ?? []).length).toBe(2);
  });

  it('draws seats in item-local coordinates, so they follow the rotation for free', () => {
    const svg = renderItem(item);
    expect(svg).toContain(`r="${SEAT_RADIUS}"`);
    // A seat above a square table sits at a negative local y, not near y=150.
    expect(svg).toMatch(/cy="-\d/);
  });

  it('keeps its label upright by counter-rotating it', () => {
    expect(renderItem({ ...item, rotationDeg: 90 })).toContain('transform="rotate(-90)"');
  });

  it('is a named image by default and a focusable button when interactive', () => {
    expect(renderItem(item)).toContain('role="img"');
    const interactive = renderItem(item, { interactive: true });
    expect(interactive).toContain('tabindex="0"');
    expect(interactive).toContain('role="button"');
    expect(interactive).toContain('aria-label="Table 1, square, 4 chairs, available"');
  });

  it('marks the selected item for CSS and for assistive tech', () => {
    const svg = renderItem(item, { interactive: true, selectedItemId: 'tbl-1' });
    expect(svg).toContain('is-selected');
    expect(svg).toContain('aria-current="true"');
  });

  it('exposes the item id and status as data attributes for the host to bind to', () => {
    const svg = renderItem(item);
    expect(svg).toContain('data-plan-item="tbl-1"');
    expect(svg).toContain('data-plan-status="available"');
  });

  it('draws a circle for a round item and a polygon for everything else', () => {
    expect(renderItem(createItemFromPreset('a', 'round', { x: 0, y: 0 }))).toContain('<circle class="plan-item-surface"');
    expect(renderItem(item)).toContain('<polygon class="plan-item-surface"');
  });

  it('rotates a bench to lie along its edge', () => {
    const booth = createItemFromPreset('b', 'booth', { x: 0, y: 0 }, { width: 200, height: 90 });
    const svg = renderItem(booth);
    expect(svg).toContain('plan-seat-bench');
    expect(svg).toMatch(/rotate\(270\)/);
  });

  it('escapes a label that contains markup', () => {
    const svg = renderItem({ ...item, label: '<script>&"x"' });
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;script&gt;');
    expect(svg).toContain('&quot;');
  });

  it('lets the host override the accessible name', () => {
    expect(renderItem(item, { itemLabel: () => 'Table one, ready' })).toContain('aria-label="Table one, ready"');
  });
});

describe('defaultItemLabel', () => {
  it('reads out the shape, the seating and the status', () => {
    expect(defaultItemLabel(createItemFromPreset('a', 'round', { x: 0, y: 0 }, {}, { label: 'RPG' }))).toBe(
      'RPG, round, 6 chairs',
    );
    expect(defaultItemLabel(createItemFromPreset('a', 'booth', { x: 0, y: 0 }, {}, { label: 'Booth' }))).toBe(
      'Booth, rectangular, 2 benches',
    );
  });

  it('says so when an item has no seats, and singularises one', () => {
    const bare = { ...createItemFromPreset('a', 'square', { x: 0, y: 0 }, {}, { label: 'Bare' }), seats: [] };
    expect(defaultItemLabel(bare)).toBe('Bare, square, no seats');
    const one = createItemFromPreset('a', 'square', { x: 0, y: 0 }, {}, { label: 'One', seatCount: 1 });
    expect(defaultItemLabel(one)).toBe('One, square, 1 chair');
  });

  it('names a custom outline by its number of sides', () => {
    const custom = {
      ...createItemFromPreset('a', 'square', { x: 0, y: 0 }, {}, { label: 'Custom' }),
      shape: {
        kind: 'polygon' as const,
        vertices: [
          { x: 0, y: 0 },
          { x: 10, y: 0 },
          { x: 5, y: 8 },
        ],
      },
    };
    expect(defaultItemLabel(custom)).toContain('custom 3-sided');
  });
});

describe('renderPlacementGrid', () => {
  it('draws one cell per grid position, addressable by column and row', () => {
    const svg = renderPlacementGrid(emptyPlan(400, 200), 4, 2);
    expect((svg.match(/data-plan-cell=/g) ?? []).length).toBe(8);
    expect(svg).toContain('data-plan-cell="3,1"');
    // The grid is a pointer convenience; the keyboard path is the X/Y inputs.
    expect(svg).toContain('aria-hidden="true"');
  });

  it('draws nothing for a degenerate grid', () => {
    expect(renderPlacementGrid(emptyPlan(), 0, 4)).toBe('');
  });
});

describe('renderVertexDraft', () => {
  it('draws the clicked corners in order, with numbered handles', () => {
    const svg = renderVertexDraft([
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
    ]);
    expect(svg).toContain('M0 0 L100 0 L100 100 Z');
    expect((svg.match(/data-plan-vertex=/g) ?? []).length).toBe(3);
  });

  it('leaves an outline of fewer than three points open', () => {
    const svg = renderVertexDraft([
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ]);
    expect(svg).toContain('M0 0 L100 0"');
  });

  it('draws nothing before the first click', () => {
    expect(renderVertexDraft([])).toBe('');
  });
});

describe('helpers', () => {
  it('rounds coordinates to two decimals so the SVG stays readable', () => {
    expect(round(1.23456)).toBe(1.23);
    expect(round(-0.005)).toBe(-0);
  });

  it('escapes attributes and text', () => {
    expect(escapeAttribute('a&b<c>"d"')).toBe('a&amp;b&lt;c&gt;&quot;d&quot;');
    expect(escapeText('a&b<c>')).toBe('a&amp;b&lt;c&gt;');
  });
});
