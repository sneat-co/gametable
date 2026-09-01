import { describe, it, expect } from 'vitest';
import {
  DEFAULT_PLAN_HEIGHT,
  DEFAULT_PLAN_WIDTH,
  MAX_ITEMS,
  MAX_POLYGON_VERTICES,
  MAX_SEATS_PER_ITEM,
  PLAN_SCHEMA_VERSION,
  emptyPlan,
  isConvexPolygon,
  parsePlan,
  serializePlan,
  toPlanJson,
  totalTurning,
  validateConvexPolygon,
  validatePlan,
  type Plan,
  type PlanItem,
  type Point,
} from './model.ts';

function item(overrides: Partial<PlanItem> = {}): PlanItem {
  return {
    id: 'tbl-1',
    label: 'Table 1',
    shape: { kind: 'rect', width: 120, height: 120 },
    x: 100,
    y: 200,
    rotationDeg: 15,
    seats: [{ id: 'tbl-1-seat-1', kind: 'chair', x: 0, y: -86, facingDeg: 270 }],
    ...overrides,
  };
}

function plan(overrides: Partial<Plan> = {}): Plan {
  return { ...emptyPlan(), items: [item()], ...overrides };
}

describe('emptyPlan', () => {
  it('is empty — an empty plan renders an empty room, never seeded data', () => {
    const p = emptyPlan();
    expect(p.items).toEqual([]);
    expect(p.schemaVersion).toBe(PLAN_SCHEMA_VERSION);
    expect(p.width).toBe(DEFAULT_PLAN_WIDTH);
    expect(p.height).toBe(DEFAULT_PLAN_HEIGHT);
  });
});

describe('validateConvexPolygon', () => {
  const square: Point[] = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 0, y: 10 },
  ];

  it('accepts convex outlines in either winding', () => {
    expect(validateConvexPolygon(square).ok).toBe(true);
    expect(validateConvexPolygon([...square].reverse()).ok).toBe(true);
    expect(isConvexPolygon(square)).toBe(true);
  });

  it('tolerates a collinear point on an edge', () => {
    expect(
      isConvexPolygon([
        { x: 0, y: 0 },
        { x: 5, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
        { x: 0, y: 10 },
      ]),
    ).toBe(true);
  });

  it('rejects a concave outline with a message the editor can show', () => {
    const result = validateConvexPolygon([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 5, y: 4 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('convex');
  });

  // A pentagram turns the SAME way at every vertex, so a pure sign-of-cross
  // test calls it convex. It is self-intersecting. This is the case the
  // turning check exists for.
  it('rejects self-intersecting star polygons that wind the same way throughout', () => {
    const star = (points: number, step: number): Point[] =>
      Array.from({ length: points }, (_, i) => {
        const angle = (2 * Math.PI * ((i * step) % points)) / points;
        return { x: 100 * Math.cos(angle), y: 100 * Math.sin(angle) };
      });

    const pentagram = star(5, 2);
    const result = validateConvexPolygon(pentagram);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('crosses itself');
    // The property that gives it away: it goes round twice.
    expect(Math.abs(totalTurning(pentagram))).toBeCloseTo(4 * Math.PI, 6);

    expect(isConvexPolygon(star(7, 2))).toBe(false);
    expect(isConvexPolygon(star(7, 3))).toBe(false);

    // The convex pentagon from the same points still passes.
    expect(isConvexPolygon(star(5, 1))).toBe(true);
    expect(Math.abs(totalTurning(star(5, 1)))).toBeCloseTo(2 * Math.PI, 6);
  });

  it('rejects fewer than three points, a degenerate line, and non-finite points', () => {
    expect(validateConvexPolygon(square.slice(0, 2)).ok).toBe(false);
    expect(
      validateConvexPolygon([
        { x: 0, y: 0 },
        { x: 5, y: 0 },
        { x: 10, y: 0 },
      ]).ok,
    ).toBe(false);
    expect(validateConvexPolygon([{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: NaN, y: 2 }]).ok).toBe(false);
  });
});

describe('validatePlan', () => {
  it('accepts a well-formed plan', () => {
    expect(validatePlan(plan())).toEqual([]);
  });

  it('rejects a plan over the item cap — the same cap the backend enforces', () => {
    const many = Array.from({ length: MAX_ITEMS + 1 }, (_, i) => item({ id: `tbl-${i}` }));
    const issues = validatePlan(plan({ items: many }));
    expect(issues.some((i) => i.path === 'items' && i.message.includes(String(MAX_ITEMS)))).toBe(true);
  });

  it('rejects an item over the seat cap', () => {
    const seats = Array.from({ length: MAX_SEATS_PER_ITEM + 1 }, (_, i) => ({
      id: `s-${i}`,
      kind: 'chair' as const,
      x: 0,
      y: 0,
      facingDeg: 0,
    }));
    const issues = validatePlan(plan({ items: [item({ seats })] }));
    expect(issues.some((i) => i.path === 'items[0].seats')).toBe(true);
  });

  it('rejects an outline over the vertex cap', () => {
    const vertices = Array.from({ length: MAX_POLYGON_VERTICES + 1 }, (_, i) => ({ x: i, y: i * i }));
    const issues = validatePlan(plan({ items: [item({ shape: { kind: 'polygon', vertices } })] }));
    expect(issues.some((i) => i.path === 'items[0].shape')).toBe(true);
  });

  it('rejects duplicate ids, missing ids and non-finite geometry', () => {
    expect(validatePlan(plan({ items: [item(), item()] })).some((i) => i.message.includes('duplicate'))).toBe(true);
    expect(validatePlan(plan({ items: [item({ id: '' })] })).some((i) => i.path === 'items[0].id')).toBe(true);
    expect(validatePlan(plan({ items: [item({ x: NaN })] })).some((i) => i.path === 'items[0].position')).toBe(true);
    expect(
      validatePlan(plan({ items: [item({ rotationDeg: Infinity })] })).some((i) => i.path === 'items[0].rotationDeg'),
    ).toBe(true);
  });

  it('rejects a bad floor extent and an unknown schema version', () => {
    expect(validatePlan(plan({ width: 0 })).some((i) => i.path === 'width')).toBe(true);
    expect(validatePlan(plan({ height: -1 })).some((i) => i.path === 'height')).toBe(true);
    expect(validatePlan(plan({ schemaVersion: 99 })).some((i) => i.path === 'schemaVersion')).toBe(true);
  });

  it('rejects malformed shapes', () => {
    expect(validatePlan(plan({ items: [item({ shape: { kind: 'rect', width: 0, height: 5 } })] }))).toHaveLength(1);
    expect(validatePlan(plan({ items: [item({ shape: { kind: 'circle', diameter: -3 } })] }))).toHaveLength(1);
  });
});

describe('serialize / parse round trip', () => {
  it('round-trips a plan through JSON unchanged', () => {
    const original = plan({
      rooms: [{ id: 'main', name: 'Main Hall' }],
      items: [
        item({ category: 'square_4x4', status: 'available', roomId: 'main' }),
        item({
          id: 'tbl-2',
          label: 'Booth',
          shape: { kind: 'rect', width: 180, height: 100 },
          seats: [{ id: 'tbl-2-seat-1', kind: 'bench', x: 0, y: -76, facingDeg: 270, length: 180 }],
        }),
        item({
          id: 'tbl-3',
          label: 'Custom',
          shape: {
            kind: 'polygon',
            vertices: [
              { x: -40, y: -30 },
              { x: 40, y: -30 },
              { x: 30, y: 40 },
              { x: -30, y: 40 },
            ],
          },
          seats: [],
        }),
      ],
    });

    const parsed = parsePlan(serializePlan(original));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.plan).toEqual(original);
  });

  it('omits empty optionals from the wire shape', () => {
    const json = toPlanJson(emptyPlan());
    expect(json).not.toHaveProperty('rooms');
    expect(json.items).toEqual([]);
    const withSeat = toPlanJson(plan()) as { items: Array<{ seats: Array<Record<string, unknown>> }> };
    expect(withSeat.items[0].seats[0]).not.toHaveProperty('length');
  });

  it('accepts an already-decoded object as well as a string', () => {
    const decoded = JSON.parse(serializePlan(plan()));
    expect(parsePlan(decoded).ok).toBe(true);
  });

  it('never throws on a bad payload — it explains itself instead', () => {
    expect(parsePlan('{ not json')).toEqual({ ok: false, reason: 'not valid JSON' });
    expect(parsePlan(null).ok).toBe(false);
    expect(parsePlan('[]').ok).toBe(false);
    expect(parsePlan({ schemaVersion: 99, items: [] }).ok).toBe(false);
    expect(parsePlan({ items: [{ label: 'no id' }] }).ok).toBe(false);
    expect(parsePlan({ items: [{ id: 'a', shape: { kind: 'blob' } }] }).ok).toBe(false);
    expect(parsePlan({ items: [{ id: 'a', shape: { kind: 'rect' } }] }).ok).toBe(false);
    expect(parsePlan({ items: ['nope'] }).ok).toBe(false);
  });

  it('round-trips the zone an item stands in', () => {
    const withRoom = plan({ rooms: [{ id: 'mezz', name: 'Mezzanine' }], items: [item({ roomId: 'mezz' })] });
    const parsed = parsePlan(serializePlan(withRoom));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.plan.items[0].roomId).toBe('mezz');
  });

  it('refuses a concave outline arriving from the wire', () => {
    const result = parsePlan({
      items: [
        {
          id: 'a',
          shape: {
            kind: 'polygon',
            vertices: [
              { x: 0, y: 0 },
              { x: 10, y: 0 },
              { x: 5, y: 4 },
              { x: 10, y: 10 },
              { x: 0, y: 10 },
            ],
          },
        },
      ],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('convex');
  });

  it('fills in defaults for a sparse but usable payload', () => {
    const result = parsePlan({ items: [{ id: 'a', shape: { kind: 'circle', diameter: 100 }, seats: [{}] }] });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.plan.width).toBe(DEFAULT_PLAN_WIDTH);
    expect(result.plan.items[0].label).toBe('a');
    expect(result.plan.items[0].rotationDeg).toBe(0);
    expect(result.plan.items[0].seats[0]).toEqual({ id: 'a-seat-1', kind: 'chair', x: 0, y: 0, facingDeg: 0 });
  });

  it('keeps rooms that have an id and drops the ones that do not', () => {
    const result = parsePlan({ items: [], rooms: [{ id: 'main', name: 'Main' }, { name: 'nameless' }, 'junk'] });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.plan.rooms).toEqual([{ id: 'main', name: 'Main' }]);
  });
});
