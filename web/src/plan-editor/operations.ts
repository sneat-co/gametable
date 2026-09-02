// Edit operations — every one a pure function from a plan to a NEW plan.
//
// Everything an operator can do to a layout is one of these calls: pick a
// preset, type a size, choose a rotation from the 15-degree list, click a
// placement cell, click vertices for a custom outline, add or remove a seat,
// move an item. Dragging and arrow-key nudging are not separate mechanisms —
// they both end at `setItemPosition`, which is what keeps the whole editor
// keyboard-operable and unit-testable without a DOM.

import {
  DEFAULT_BENCH_LENGTH,
  DEFAULT_SEAT_OFFSET,
  centerOnCentroid,
  clampItemOrigin,
  layoutBenchesPerEdge,
  layoutSeats,
  outlinePoints,
  rotatedShapeBounds,
  snapRotation,
  type Bounds,
  type SeatLayoutOptions,
} from './geometry.ts';
import {
  MAX_ITEMS,
  MAX_POLYGON_VERTICES,
  MAX_SEATS_PER_ITEM,
  validateConvexPolygon,
  type Plan,
  type PlanItem,
  type Point,
  type Seat,
  type SeatKind,
  type ShapeSpec,
} from './model.ts';
import { shapeFromPreset, presetById, type PresetId, type PresetParams } from './presets.ts';

export type OpResult<T> = { ok: true; value: T } | { ok: false; reason: string };

function ok<T>(value: T): OpResult<T> {
  return { ok: true, value };
}

function fail<T>(reason: string): OpResult<T> {
  return { ok: false, reason };
}

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------

export interface CreateItemInput {
  id: string;
  label?: string;
  shape: ShapeSpec;
  x: number;
  y: number;
  rotationDeg?: number;
  seatCount?: number;
  seatKind?: SeatKind;
  category?: string;
  status?: string;
  seatOptions?: SeatLayoutOptions;
}

/** A new item with its seats already laid out around the outline it was given. */
export function createItem(input: CreateItemInput): PlanItem {
  const item: PlanItem = {
    id: input.id,
    label: input.label ?? input.id,
    shape: input.shape,
    x: input.x,
    y: input.y,
    rotationDeg: snapRotation(input.rotationDeg ?? 0),
    seats: [],
    ...(input.category ? { category: input.category } : {}),
    ...(input.status ? { status: input.status } : {}),
  };
  return relayoutSeats(item, input.seatCount ?? 0, input.seatKind ?? 'chair', input.seatOptions);
}

/** A new item built from one of the shape presets, seated as that preset says. */
export function createItemFromPreset(
  id: string,
  preset: PresetId,
  position: Point,
  params: PresetParams = {},
  overrides: Partial<CreateItemInput> = {},
): PlanItem {
  const descriptor = presetById(preset);
  const shape = shapeFromPreset(preset, params);
  const seatKind = overrides.seatKind ?? descriptor?.defaultSeatKind ?? 'chair';
  const seatCount = overrides.seatCount ?? descriptor?.defaultSeatCount ?? 0;

  if (preset === 'booth' && shape.kind === 'rect') {
    // A booth's benches run along its two long sides — the edges themselves,
    // not points counted out around the perimeter.
    const base: PlanItem = {
      id,
      label: overrides.label ?? id,
      shape,
      x: position.x,
      y: position.y,
      rotationDeg: snapRotation(overrides.rotationDeg ?? 0),
      seats: [],
      ...(overrides.category ? { category: overrides.category } : {}),
      ...(overrides.status ? { status: overrides.status } : {}),
    };
    return withBenchesOnLongSides(base);
  }

  return createItem({
    id,
    label: overrides.label ?? id,
    shape,
    x: position.x,
    y: position.y,
    rotationDeg: overrides.rotationDeg ?? 0,
    seatCount,
    seatKind,
    ...(overrides.category ? { category: overrides.category } : {}),
    ...(overrides.status ? { status: overrides.status } : {}),
    ...(overrides.seatOptions ? { seatOptions: overrides.seatOptions } : {}),
  });
}

/** Benches on the two longer edges of a rectangle — the booth arrangement. */
export function withBenchesOnLongSides(item: PlanItem): PlanItem {
  const outline = outlinePoints(item.shape);
  if (item.shape.kind !== 'rect') {
    return relayoutSeats(item, 2, 'bench');
  }
  // Rect outline order is top, right, bottom, left; edges 0 and 2 span `width`.
  const horizontalIsLonger = item.shape.width >= item.shape.height;
  const edgeIndices = horizontalIsLonger ? [0, 2] : [1, 3];
  const seats = layoutBenchesPerEdge(outline, { idPrefix: `${item.id}-seat`, edgeIndices });
  return { ...item, seats };
}

/**
 * Re-derives the seats from the current outline. Called whenever the shape,
 * the seat count or the seat kind changes — the seats are always a function of
 * the outline, never a hand-maintained list that can drift away from it.
 */
export function relayoutSeats(
  item: PlanItem,
  count: number,
  kind: SeatKind = 'chair',
  options: SeatLayoutOptions = {},
): PlanItem {
  const capped = Math.min(Math.max(0, Math.floor(count)), MAX_SEATS_PER_ITEM);
  const outline = outlinePoints(item.shape);
  const seats = layoutSeats(outline, capped, kind, {
    offset: options.offset ?? DEFAULT_SEAT_OFFSET,
    benchLength: options.benchLength ?? DEFAULT_BENCH_LENGTH,
    idPrefix: options.idPrefix ?? `${item.id}-seat`,
  });
  return { ...item, seats };
}

/** Swaps the outline and re-seats the item with the seating it already had. */
export function setItemShape(item: PlanItem, shape: ShapeSpec, options: SeatLayoutOptions = {}): PlanItem {
  const kind = item.seats[0]?.kind ?? 'chair';
  const count = item.seats.length;
  const reshaped: PlanItem = { ...item, shape };
  if (kind === 'bench' && shape.kind === 'rect' && count === 2) {
    return withBenchesOnLongSides(reshaped);
  }
  return relayoutSeats(reshaped, count, kind, options);
}

/**
 * Moves an item, keeping its whole turned outline on the floor when a plan is
 * given.
 *
 * ONE clamp rule, shared by every route to a position: typed X/Y, a clicked
 * placement cell, an arrow-key nudge and a pointer drag. Clamping the ORIGIN
 * instead — what this did before — let half a table sit through the wall, and
 * let the four routes disagree with each other about where the edge of the room
 * was. Only an explicit move clamps; loading a stored plan never rewrites a
 * position, so an existing layout is shown as it was saved.
 */
export function setItemPosition(item: PlanItem, position: Point, plan?: Plan): PlanItem {
  const next = plan ? clampItemOrigin(position, itemOutlineBounds(item), plan.width, plan.height) : position;
  // The SAME object back when nothing moved, so callers can tell a move from a
  // non-move by identity. It matters because a table pinned against a wall
  // answers every further nudge with its current position: without this, held
  // arrow keys would mark a plan dirty and fire a change notification per
  // repeat for a table that has not moved a unit.
  if (next.x === item.x && next.y === item.y) return item;
  return { ...item, x: next.x, y: next.y };
}

/** The item's turned outline, as offsets from its origin. */
export function itemOutlineBounds(item: PlanItem): Bounds {
  return rotatedShapeBounds(item.shape, item.rotationDeg);
}

/** Rotation always lands on a 15-degree step — there is no free-rotation input. */
export function setItemRotation(item: PlanItem, deg: number): PlanItem {
  return { ...item, rotationDeg: snapRotation(deg) };
}

// ---------------------------------------------------------------------------
// Seats
// ---------------------------------------------------------------------------

/** One more seat, re-distributed so the whole run stays evenly spaced. */
export function addSeat(item: PlanItem, kind?: SeatKind, options: SeatLayoutOptions = {}): OpResult<PlanItem> {
  if (item.seats.length >= MAX_SEATS_PER_ITEM) {
    return fail(`an item may hold at most ${MAX_SEATS_PER_ITEM} seats`);
  }
  const seatKind = kind ?? item.seats[0]?.kind ?? 'chair';
  return ok(relayoutSeats(item, item.seats.length + 1, seatKind, options));
}

/** Removes one named seat and re-spaces the rest. */
export function removeSeat(item: PlanItem, seatId: string, options: SeatLayoutOptions = {}): OpResult<PlanItem> {
  if (!item.seats.some((s) => s.id === seatId)) {
    return fail(`no seat "${seatId}" on item "${item.id}"`);
  }
  const kind = item.seats[0]?.kind ?? 'chair';
  return ok(relayoutSeats(item, item.seats.length - 1, kind, options));
}

/** Switches the whole run between chairs and benches. */
export function setSeatKind(item: PlanItem, kind: SeatKind, options: SeatLayoutOptions = {}): PlanItem {
  if (kind === 'bench' && item.shape.kind === 'rect' && item.seats.length <= 2) {
    return withBenchesOnLongSides(item);
  }
  return relayoutSeats(item, item.seats.length, kind, options);
}

export function setSeatCount(item: PlanItem, count: number, options: SeatLayoutOptions = {}): PlanItem {
  const kind = item.seats[0]?.kind ?? 'chair';
  return relayoutSeats(item, count, kind, options);
}

/** Total seats across a plan — a bench still counts as one seat position here. */
export function seatCount(plan: Plan): number {
  return plan.items.reduce((acc, item) => acc + item.seats.length, 0);
}

export function seatsOfKind(item: PlanItem, kind: SeatKind): Seat[] {
  return item.seats.filter((s) => s.kind === kind);
}

// ---------------------------------------------------------------------------
// Custom outlines — click-to-place vertices, convex only
// ---------------------------------------------------------------------------

/**
 * Adds one clicked vertex to a custom outline under construction, rejecting the
 * click that would make the outline concave or overrun the vertex cap. The
 * caller shows `reason` and keeps the previous list — nothing is silently
 * dropped or silently "fixed".
 */
export function appendVertex(vertices: Point[], point: Point): OpResult<Point[]> {
  if (vertices.length >= MAX_POLYGON_VERTICES) {
    return fail(`a custom outline may hold at most ${MAX_POLYGON_VERTICES} points`);
  }
  const next = [...vertices, { x: point.x, y: point.y }];
  if (next.length < 3) return ok(next);
  const convex = validateConvexPolygon(next);
  if (!convex.ok) return fail(convex.reason);
  return ok(next);
}

export function removeLastVertex(vertices: Point[]): Point[] {
  return vertices.slice(0, -1);
}

/**
 * Turns clicked plan-space vertices into an item-local polygon shape plus the
 * plan-space origin they were centred on, so the outline is stored the same way
 * every preset is: centred on the item origin.
 */
export function polygonFromVertices(vertices: Point[]): OpResult<{ shape: ShapeSpec; origin: Point }> {
  const convex = validateConvexPolygon(vertices);
  if (!convex.ok) return fail(convex.reason);
  if (vertices.length > MAX_POLYGON_VERTICES) {
    return fail(`a custom outline may hold at most ${MAX_POLYGON_VERTICES} points`);
  }
  const centred = centerOnCentroid(vertices);
  const origin = {
    x: vertices[0].x - centred[0].x,
    y: vertices[0].y - centred[0].y,
  };
  return ok({ shape: { kind: 'polygon', vertices: centred }, origin });
}

// ---------------------------------------------------------------------------
// Plan-level
// ---------------------------------------------------------------------------

export function addItem(plan: Plan, item: PlanItem): OpResult<Plan> {
  if (plan.items.length >= MAX_ITEMS) {
    return fail(`a plan may hold at most ${MAX_ITEMS} items`);
  }
  if (plan.items.some((i) => i.id === item.id)) {
    return fail(`an item with id "${item.id}" is already on this plan`);
  }
  return ok({ ...plan, items: [...plan.items, item] });
}

export function replaceItem(plan: Plan, item: PlanItem): OpResult<Plan> {
  const index = plan.items.findIndex((i) => i.id === item.id);
  if (index < 0) return fail(`no item "${item.id}" on this plan`);
  const items = plan.items.slice();
  items[index] = item;
  return ok({ ...plan, items });
}

export function updateItem(plan: Plan, id: string, update: (item: PlanItem) => PlanItem): OpResult<Plan> {
  const existing = plan.items.find((i) => i.id === id);
  if (!existing) return fail(`no item "${id}" on this plan`);
  const updated = update(existing);
  // An update that returned its own argument changed nothing, so the plan is
  // handed back unchanged rather than as a new object that merely looks new.
  // Everything downstream compares plans by identity to decide whether there is
  // anything to save.
  if (updated === existing) return ok(plan);
  return replaceItem(plan, updated);
}

export function removeItem(plan: Plan, id: string): OpResult<Plan> {
  if (!plan.items.some((i) => i.id === id)) return fail(`no item "${id}" on this plan`);
  return ok({ ...plan, items: plan.items.filter((i) => i.id !== id) });
}

export function findItem(plan: Plan, id: string): PlanItem | undefined {
  return plan.items.find((i) => i.id === id);
}

/** A free id of the form `<prefix>-<n>`, never colliding with an existing one. */
export function nextItemId(plan: Plan, prefix = 'item'): string {
  let n = plan.items.length + 1;
  const taken = new Set(plan.items.map((i) => i.id));
  while (taken.has(`${prefix}-${n}`)) n += 1;
  return `${prefix}-${n}`;
}
