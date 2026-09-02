import { describe, it, expect } from 'vitest';
import {
  addItem,
  addSeat,
  appendVertex,
  createItem,
  createItemFromPreset,
  findItem,
  nextItemId,
  polygonFromVertices,
  relayoutSeats,
  removeItem,
  removeLastVertex,
  removeSeat,
  replaceItem,
  seatCount,
  seatsOfKind,
  setItemPosition,
  setItemRotation,
  setItemShape,
  setSeatCount,
  setSeatKind,
  updateItem,
  withBenchesOnLongSides,
} from './operations.ts';
import { MAX_ITEMS, MAX_POLYGON_VERTICES, MAX_SEATS_PER_ITEM, emptyPlan, type Plan } from './model.ts';
import { polygonCentroid } from './geometry.ts';

const square = () => createItemFromPreset('tbl-1', 'square', { x: 300, y: 200 });

function planWith(...ids: string[]): Plan {
  return ids.reduce<Plan>((acc, id) => {
    const result = addItem(acc, createItemFromPreset(id, 'square', { x: 100, y: 100 }));
    return result.ok ? result.value : acc;
  }, emptyPlan());
}

describe('createItem', () => {
  it('lays out the seats it is asked for, around the outline it is given', () => {
    const item = createItem({
      id: 'tbl-9',
      shape: { kind: 'rect', width: 100, height: 100 },
      x: 0,
      y: 0,
      seatCount: 4,
    });
    expect(item.seats).toHaveLength(4);
    expect(item.label).toBe('tbl-9');
    expect(item.seats.every((s) => s.kind === 'chair')).toBe(true);
  });

  it('snaps a free rotation onto a 15-degree step', () => {
    expect(createItem({ id: 'a', shape: { kind: 'circle', diameter: 100 }, x: 0, y: 0, rotationDeg: 37 }).rotationDeg).toBe(30);
  });
});

describe('createItemFromPreset', () => {
  it('uses each preset’s own default seating', () => {
    expect(createItemFromPreset('a', 'square', { x: 0, y: 0 }).seats).toHaveLength(4);
    expect(createItemFromPreset('a', 'rectangle', { x: 0, y: 0 }).seats).toHaveLength(6);
    expect(createItemFromPreset('a', 'round', { x: 0, y: 0 }).seats).toHaveLength(6);
  });

  it('makes a square square, whatever height is passed', () => {
    const shape = createItemFromPreset('a', 'square', { x: 0, y: 0 }, { width: 150, height: 40 }).shape;
    expect(shape).toEqual({ kind: 'rect', width: 150, height: 150 });
  });

  it('gives a booth benches down its two long sides', () => {
    const booth = createItemFromPreset('a', 'booth', { x: 0, y: 0 }, { width: 200, height: 90 });
    expect(booth.seats).toHaveLength(2);
    expect(booth.seats.every((s) => s.kind === 'bench')).toBe(true);
    expect(booth.seats.map((s) => s.length)).toEqual([200, 200]);
  });

  it('puts a tall booth’s benches on its tall sides', () => {
    const booth = createItemFromPreset('a', 'booth', { x: 0, y: 0 }, { width: 90, height: 200 });
    expect(booth.seats.map((s) => s.length)).toEqual([200, 200]);
  });

  it('carries the host’s opaque category and status through untouched', () => {
    const item = createItemFromPreset('a', 'square', { x: 0, y: 0 }, {}, { category: 'wargame_6x4', status: 'in_play' });
    expect(item.category).toBe('wargame_6x4');
    expect(item.status).toBe('in_play');
  });
});

describe('seat operations', () => {
  it('adds a seat and re-spaces the whole run', () => {
    const before = square();
    const result = addSeat(before);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.seats).toHaveLength(5);
    // Re-spacing, not appending: the first seat moved.
    expect(result.value.seats[0]).not.toEqual(before.seats[0]);
  });

  it('refuses to go past the seat cap', () => {
    const full = setSeatCount(square(), MAX_SEATS_PER_ITEM);
    const result = addSeat(full);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain(String(MAX_SEATS_PER_ITEM));
  });

  it('removes a named seat and re-spaces the rest', () => {
    const item = square();
    const result = removeSeat(item, item.seats[1].id);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.seats).toHaveLength(3);
  });

  it('refuses to remove a seat that is not there', () => {
    const result = removeSeat(square(), 'nope');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('nope');
  });

  it('switches the run between chairs and benches', () => {
    const benched = setSeatKind(setSeatCount(square(), 4), 'bench');
    expect(benched.seats.every((s) => s.kind === 'bench')).toBe(true);
    const backToChairs = setSeatKind(benched, 'chair');
    expect(backToChairs.seats.every((s) => s.kind === 'chair')).toBe(true);
  });

  it('turns a two-seat rectangle into a booth when switched to benches', () => {
    const booth = setSeatKind(setSeatCount(createItemFromPreset('a', 'rectangle', { x: 0, y: 0 }), 2), 'bench');
    expect(booth.seats.map((s) => s.length)).toEqual([180, 180]);
  });

  it('caps and floors the seat count it is given', () => {
    expect(setSeatCount(square(), -5).seats).toHaveLength(0);
    expect(setSeatCount(square(), MAX_SEATS_PER_ITEM + 50).seats).toHaveLength(MAX_SEATS_PER_ITEM);
  });

  it('counts seats across a plan and filters them by kind', () => {
    const plan = planWith('a', 'b');
    expect(seatCount(plan)).toBe(8);
    expect(seatsOfKind(plan.items[0], 'chair')).toHaveLength(4);
    expect(seatsOfKind(plan.items[0], 'bench')).toHaveLength(0);
  });

  it('falls back to benches around the outline when a booth is not a rectangle', () => {
    const round = createItemFromPreset('a', 'round', { x: 0, y: 0 });
    const benched = withBenchesOnLongSides(round);
    expect(benched.seats).toHaveLength(2);
    expect(benched.seats.every((s) => s.kind === 'bench')).toBe(true);
  });
});

describe('shape, position and rotation', () => {
  it('keeps the seating when the shape changes', () => {
    const reshaped = setItemShape(square(), { kind: 'circle', diameter: 200 });
    expect(reshaped.seats).toHaveLength(4);
    reshaped.seats.forEach((s) => expect(Math.hypot(s.x, s.y)).toBeGreaterThan(100));
  });

  it('keeps a booth a booth across a reshape', () => {
    const booth = createItemFromPreset('a', 'booth', { x: 0, y: 0 }, { width: 200, height: 90 });
    const reshaped = setItemShape(booth, { kind: 'rect', width: 300, height: 90 });
    expect(reshaped.seats.map((s) => s.length)).toEqual([300, 300]);
  });

  it('keeps the whole outline on the floor, not just the origin', () => {
    // A 120x120 square stops with its EDGE against the wall, 60 units in —
    // clamping the origin to 0 would leave half the table through it.
    const plan = emptyPlan(1000, 600);
    expect(setItemPosition(square(), { x: -50, y: 900 }, plan)).toMatchObject({ x: 60, y: 540 });
    expect(setItemPosition(square(), { x: -50, y: 900 })).toMatchObject({ x: -50, y: 900 });
  });

  it('accounts for how much floor a turned outline covers', () => {
    // 240x160 at 45 degrees spans 283 units, so it stops further from the wall
    // than the same table square-on.
    const plan = emptyPlan(1000, 600);
    const wide = setItemRotation(createItemFromPreset('t', 'rectangle', { x: 0, y: 0 }, { width: 240, height: 160 }), 45);
    const placed = setItemPosition(wide, { x: -500, y: -500 }, plan);
    const halfSpan = (240 + 160) / 2 / Math.SQRT2;
    expect(placed.x).toBeCloseTo(halfSpan, 6);
    expect(placed.y).toBeCloseTo(halfSpan, 6);
  });

  it('centres an outline too big for the floor rather than jamming it into a corner', () => {
    const plan = emptyPlan(100, 100);
    expect(setItemPosition(square(), { x: -900, y: 900 }, plan)).toMatchObject({ x: 50, y: 50 });
  });

  it('only ever stores a 15-degree rotation', () => {
    expect(setItemRotation(square(), 100).rotationDeg).toBe(105);
    expect(setItemRotation(square(), -1).rotationDeg).toBe(0);
  });

  it('relayoutSeats prefixes generated ids with the item id', () => {
    expect(relayoutSeats(square(), 2).seats.map((s) => s.id)).toEqual(['tbl-1-seat-1', 'tbl-1-seat-2']);
  });
});

describe('custom outlines', () => {
  const square4 = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
    { x: 0, y: 100 },
  ];

  it('accepts the first two points without judging convexity', () => {
    const one = appendVertex([], { x: 0, y: 0 });
    expect(one.ok).toBe(true);
    if (!one.ok) return;
    expect(appendVertex(one.value, { x: 10, y: 0 }).ok).toBe(true);
  });

  it('refuses the click that would make the outline concave, keeping the old list', () => {
    const start = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ];
    const result = appendVertex(start, { x: 50, y: 50 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('convex');
    expect(start).toHaveLength(4);
  });

  it('refuses to go past the vertex cap', () => {
    const many = Array.from({ length: MAX_POLYGON_VERTICES }, (_, i) => ({ x: i, y: 0 }));
    const result = appendVertex(many, { x: 1, y: 1 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain(String(MAX_POLYGON_VERTICES));
  });

  it('takes back the last point', () => {
    expect(removeLastVertex(square4)).toHaveLength(3);
    expect(removeLastVertex([])).toEqual([]);
  });

  it('centres a drawn outline on its centroid and reports where that was', () => {
    const built = polygonFromVertices(square4);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.value.origin).toEqual({ x: 50, y: 50 });
    const centroid = polygonCentroid((built.value.shape as { vertices: typeof square4 }).vertices);
    expect(Math.abs(centroid.x)).toBeLessThan(1e-9);
    expect(Math.abs(centroid.y)).toBeLessThan(1e-9);
  });

  it('refuses to build a shape from a concave or too-short outline', () => {
    expect(polygonFromVertices(square4.slice(0, 2)).ok).toBe(false);
    expect(
      polygonFromVertices([
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 5, y: 4 },
        { x: 10, y: 10 },
        { x: 0, y: 10 },
      ]).ok,
    ).toBe(false);
  });
});

describe('plan-level operations', () => {
  it('adds, finds, replaces and removes items', () => {
    const added = addItem(emptyPlan(), square());
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(findItem(added.value, 'tbl-1')).toBeDefined();

    const replaced = replaceItem(added.value, { ...square(), label: 'Renamed' });
    expect(replaced.ok).toBe(true);
    if (replaced.ok) expect(findItem(replaced.value, 'tbl-1')?.label).toBe('Renamed');

    const removed = removeItem(added.value, 'tbl-1');
    expect(removed.ok).toBe(true);
    if (removed.ok) expect(removed.value.items).toEqual([]);
  });

  it('refuses a duplicate id and a missing id', () => {
    const first = addItem(emptyPlan(), square());
    if (!first.ok) throw new Error('setup failed');
    expect(addItem(first.value, square()).ok).toBe(false);
    expect(replaceItem(emptyPlan(), square()).ok).toBe(false);
    expect(removeItem(emptyPlan(), 'tbl-1').ok).toBe(false);
    expect(updateItem(emptyPlan(), 'tbl-1', (i) => i).ok).toBe(false);
  });

  it('refuses to go past the item cap', () => {
    const full: Plan = {
      ...emptyPlan(),
      items: Array.from({ length: MAX_ITEMS }, (_, i) => createItemFromPreset(`t-${i}`, 'square', { x: 0, y: 0 })),
    };
    const result = addItem(full, square());
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain(String(MAX_ITEMS));
  });

  it('never mutates the plan it was given', () => {
    const before = planWith('a');
    addItem(before, square());
    removeItem(before, 'a');
    expect(before.items).toHaveLength(1);
  });

  it('generates an id that is free', () => {
    const plan = planWith('item-1', 'item-2');
    expect(nextItemId(plan)).toBe('item-3');
    expect(nextItemId(planWith('item-1', 'item-3'), 'item')).toBe('item-4');
    expect(nextItemId(emptyPlan(), 'tbl')).toBe('tbl-1');
  });

  it('updates one item through a function', () => {
    const result = updateItem(planWith('a'), 'a', (i) => ({ ...i, label: 'New' }));
    expect(result.ok).toBe(true);
    if (result.ok) expect(findItem(result.value, 'a')?.label).toBe('New');
  });
});
