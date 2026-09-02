// Pure geometry for the plan editor. No DOM, no framework, no domain.
//
// Everything here takes numbers and returns numbers. That is what makes the
// whole seat-placement story testable without a browser: an outline is a list
// of points, seats are derived from that list by arc length, and the only
// rotation in the system happens once, at render time.

import type { Point, Seat, SeatKind, ShapeSpec } from './model.ts';

export const DEG_TO_RAD = Math.PI / 180;

/** Segments used to approximate a circle as a polygon outline. */
export const CIRCLE_SEGMENTS = 48;

/**
 * The outline of a shape in ITEM-LOCAL coordinates, centred on the item origin
 * and wound consistently. Circles become polygons so that one arc-length seat
 * routine serves every shape.
 */
export function outlinePoints(shape: ShapeSpec, circleSegments = CIRCLE_SEGMENTS): Point[] {
  switch (shape.kind) {
    case 'rect': {
      const hw = shape.width / 2;
      const hh = shape.height / 2;
      return [
        { x: -hw, y: -hh },
        { x: hw, y: -hh },
        { x: hw, y: hh },
        { x: -hw, y: hh },
      ];
    }
    case 'circle': {
      const r = shape.diameter / 2;
      const n = Math.max(3, Math.round(circleSegments));
      const points: Point[] = [];
      // Offset by half a segment so the MIDPOINT of the first edge sits exactly
      // at 12 o'clock, rather than the first vertex. Seats are placed at edge
      // midpoints, so this is what actually makes a 1-seat round table seat its
      // occupant straight up — putting a vertex there would leave the lone seat
      // half a segment off centre.
      const start = -Math.PI / 2 - Math.PI / n;
      for (let i = 0; i < n; i += 1) {
        const angle = start + (i / n) * Math.PI * 2;
        points.push({ x: r * Math.cos(angle), y: r * Math.sin(angle) });
      }
      return points;
    }
    case 'polygon':
      return shape.vertices.map((v) => ({ x: v.x, y: v.y }));
  }
}

/** Twice the signed area. Sign tells us the winding direction. */
export function signedArea(points: Point[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

export function polygonArea(points: Point[]): number {
  return Math.abs(signedArea(points));
}

export function polygonPerimeter(points: Point[]): number {
  let total = 0;
  for (let i = 0; i < points.length; i += 1) {
    total += distance(points[i], points[(i + 1) % points.length]);
  }
  return total;
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/**
 * Area centroid of a simple polygon; falls back to the vertex average for a
 * degenerate (zero-area) outline so callers never get NaN.
 */
export function polygonCentroid(points: Point[]): Point {
  const area = signedArea(points);
  if (area === 0) {
    const sum = points.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 });
    const n = Math.max(1, points.length);
    return { x: sum.x / n, y: sum.y / n };
  }
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const cross = a.x * b.y - b.x * a.y;
    cx += (a.x + b.x) * cross;
    cy += (a.y + b.y) * cross;
  }
  return { x: cx / (6 * area), y: cy / (6 * area) };
}

export interface OutlineEdge {
  index: number;
  a: Point;
  b: Point;
  length: number;
  /** Unit normal pointing AWAY from the enclosed area. */
  normal: Point;
  /** Arc length from the outline start to `a`. */
  startAt: number;
}

/**
 * Edges with their outward normals. The normal is chosen by pointing it away
 * from the centroid, which is exact for a convex outline — and convex is all
 * v1 accepts (see `validateConvexPolygon`).
 */
export function outlineEdges(points: Point[]): OutlineEdge[] {
  const centroid = polygonCentroid(points);
  const edges: OutlineEdge[] = [];
  let startAt = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const len = distance(a, b);
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    let normal: Point = { x: 0, y: -1 };
    if (len > 0) {
      const dx = (b.x - a.x) / len;
      const dy = (b.y - a.y) / len;
      const candidate = { x: dy, y: -dx };
      const outward = (mid.x - centroid.x) * candidate.x + (mid.y - centroid.y) * candidate.y;
      normal = outward >= 0 ? candidate : { x: -candidate.x, y: -candidate.y };
    }
    edges.push({ index: i, a, b, length: len, normal, startAt });
    startAt += len;
  }
  return edges;
}

export interface PointOnOutline {
  point: Point;
  edge: OutlineEdge;
  /** Position along that edge, 0 at `a` and 1 at `b`. */
  t: number;
}

/**
 * The point at arc length `s` around the outline. `s` wraps, so callers can
 * hand over any real number and get a point on the outline back.
 */
export function pointAtArcLength(edges: OutlineEdge[], s: number): PointOnOutline | null {
  const perimeter = edges.reduce((acc, e) => acc + e.length, 0);
  if (edges.length === 0 || perimeter === 0) return null;
  let remaining = ((s % perimeter) + perimeter) % perimeter;
  for (const edge of edges) {
    if (remaining <= edge.length || edge === edges[edges.length - 1]) {
      const t = edge.length === 0 ? 0 : Math.min(1, remaining / edge.length);
      return {
        point: { x: edge.a.x + (edge.b.x - edge.a.x) * t, y: edge.a.y + (edge.b.y - edge.a.y) * t },
        edge,
        t,
      };
    }
    remaining -= edge.length;
  }
  return null;
}

/** Degrees clockwise from +x, normalised to [0, 360). */
export function directionDegrees(v: Point): number {
  const deg = (Math.atan2(v.y, v.x) * 180) / Math.PI;
  return normalizeDegrees(deg);
}

export function normalizeDegrees(deg: number): number {
  const wrapped = deg % 360;
  return wrapped < 0 ? wrapped + 360 : wrapped;
}

export interface SeatLayoutOptions {
  /** Distance from the outline to the seat anchor, along the outward normal. */
  offset?: number;
  /** Bench length along its edge. Clamped to the room its edge share allows. */
  benchLength?: number;
  /** Prefix for generated seat ids, e.g. the item id. */
  idPrefix?: string;
}

export const DEFAULT_SEAT_OFFSET = 26;
export const DEFAULT_BENCH_LENGTH = 90;

/** How many seats each edge gets, by proportional arc length. */
export function allocateSeatsToEdges(edges: OutlineEdge[], count: number): number[] {
  const counts = new Array<number>(edges.length).fill(0);
  const wanted = Math.max(0, Math.floor(count));
  const perimeter = edges.reduce((acc, e) => acc + e.length, 0);
  if (wanted === 0 || perimeter === 0) return counts;

  // Largest remainder (Hare quota): give each edge the whole part of its
  // proportional share, then hand out what is left over to the edges with the
  // biggest fractions.
  const candidates: Array<{ index: number; remainder: number }> = [];
  let assigned = 0;
  edges.forEach((edge, i) => {
    if (edge.length <= 0) return;
    const exact = (wanted * edge.length) / perimeter;
    const whole = Math.floor(exact);
    counts[i] = whole;
    assigned += whole;
    candidates.push({ index: i, remainder: exact - whole });
  });

  let leftover = wanted - assigned;
  if (leftover <= 0) return counts;

  candidates.sort((a, b) => b.remainder - a.remainder || a.index - b.index);

  // Ties are the interesting case, and taking the first few would cluster them.
  // A square asking for two seats has four equal remainders: picking edges 0
  // and 1 puts both chairs on ADJACENT sides, where picking evenly spaced
  // members of the tied group puts them opposite each other, which is what a
  // two-seater table means.
  for (let start = 0; start < candidates.length && leftover > 0; ) {
    let end = start + 1;
    while (end < candidates.length && Math.abs(candidates[end].remainder - candidates[start].remainder) < 1e-9) {
      end += 1;
    }
    // Back into outline order before spreading. The sort above only breaks
    // exact ties by index, and a circle's edge lengths are equal only to within
    // floating-point error — so without this the "evenly spaced" pick would
    // start from whichever edge happened to win in the last bits, and a
    // one-seater round table would sit at an arbitrary point on the rim.
    const group = candidates.slice(start, end).sort((a, b) => a.index - b.index);
    const take = Math.min(leftover, group.length);
    if (take === group.length) {
      group.forEach((g) => {
        counts[g.index] += 1;
      });
    } else {
      for (let j = 0; j < take; j += 1) {
        counts[group[Math.floor((j * group.length) / take)].index] += 1;
      }
    }
    leftover -= take;
    start = end;
  }
  return counts;
}

/**
 * Distributes `count` seats around an outline BY ARC LENGTH: each edge gets a
 * share of the seats proportional to its length, and an edge's share is spread
 * across it at that edge's own sub-midpoints.
 *
 * Allocating to EDGES first, rather than walking one arc-length ruler around
 * the whole perimeter, is what keeps seats off the corners. The ruler approach
 * puts the single seat of a one-seater square exactly on a vertex, and the two
 * seats of a two-seater on opposite corners — geometrically defensible, and
 * furniture nobody would build.
 *
 * Each seat faces along the outward normal of the edge it sits on.
 */
export function layoutSeats(
  outline: Point[],
  count: number,
  kind: SeatKind = 'chair',
  options: SeatLayoutOptions = {},
): Seat[] {
  const wanted = Math.max(0, Math.floor(count));
  if (wanted === 0) return [];
  const edges = outlineEdges(outline);
  if (edges.reduce((acc, e) => acc + e.length, 0) === 0) return [];

  const offset = options.offset ?? DEFAULT_SEAT_OFFSET;
  const prefix = options.idPrefix ?? 'seat';
  const requestedBench = options.benchLength ?? DEFAULT_BENCH_LENGTH;
  const perEdge = allocateSeatsToEdges(edges, wanted);

  const seats: Seat[] = [];
  edges.forEach((edge, edgeIndex) => {
    const share = perEdge[edgeIndex];
    for (let j = 0; j < share; j += 1) {
      // Sub-midpoints: an edge with one seat gets it centred, with two it gets
      // them at the quarter points, and so on.
      const t = (j + 0.5) / share;
      // Benches sharing an edge must not overlap each other either.
      const benchLength = Math.min(requestedBench, edge.length / share);
      seats.push(
        seatAt({ point: pointOnEdge(edge, t), edge, t }, kind, {
          offset,
          benchLength,
          id: `${prefix}-${seats.length + 1}`,
        }),
      );
    }
  });
  return seats;
}

function pointOnEdge(edge: OutlineEdge, t: number): Point {
  return { x: edge.a.x + (edge.b.x - edge.a.x) * t, y: edge.a.y + (edge.b.y - edge.a.y) * t };
}

interface SeatAtOptions {
  offset: number;
  benchLength: number;
  id: string;
}

function seatAt(at: PointOnOutline, kind: SeatKind, opts: SeatAtOptions): Seat {
  const { edge } = at;
  let anchorT = at.t;
  let length: number | undefined;

  if (kind === 'bench') {
    // A bench occupies a run of its edge, so pull it back inside the edge
    // rather than letting it hang off the corner.
    const len = Math.min(opts.benchLength, edge.length);
    length = len;
    if (edge.length > 0) {
      const half = len / 2 / edge.length;
      anchorT = Math.min(1 - half, Math.max(half, at.t));
    }
  }

  const point = pointOnEdge(edge, anchorT);
  return {
    id: opts.id,
    kind,
    x: point.x + edge.normal.x * opts.offset,
    y: point.y + edge.normal.y * opts.offset,
    facingDeg: directionDegrees(edge.normal),
    ...(length === undefined ? {} : { length }),
  };
}

/**
 * One bench per outline edge, each as long as its edge allows. This is the
 * booth/banquette layout: seating that follows the furniture rather than
 * being counted out around it.
 */
export function layoutBenchesPerEdge(
  outline: Point[],
  options: SeatLayoutOptions & { edgeIndices?: number[] } = {},
): Seat[] {
  const edges = outlineEdges(outline);
  const offset = options.offset ?? DEFAULT_SEAT_OFFSET;
  const prefix = options.idPrefix ?? 'seat';
  const wanted = options.edgeIndices ?? edges.map((e) => e.index);
  const seats: Seat[] = [];
  wanted.forEach((edgeIndex, i) => {
    const edge = edges[edgeIndex];
    if (!edge || edge.length === 0) return;
    const length = Math.min(options.benchLength ?? edge.length, edge.length);
    const mid = { x: (edge.a.x + edge.b.x) / 2, y: (edge.a.y + edge.b.y) / 2 };
    seats.push({
      id: `${prefix}-${i + 1}`,
      kind: 'bench',
      x: mid.x + edge.normal.x * offset,
      y: mid.y + edge.normal.y * offset,
      facingDeg: directionDegrees(edge.normal),
      length,
    });
  });
  return seats;
}

/** Rotates a point about the origin, degrees clockwise in a y-down space. */
export function rotatePoint(p: Point, deg: number): Point {
  const rad = deg * DEG_TO_RAD;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return { x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos };
}

/** Item-local point → plan coordinates: rotate about the origin, then translate. */
export function toPlanCoords(p: Point, item: { x: number; y: number; rotationDeg: number }): Point {
  const rotated = rotatePoint(p, item.rotationDeg);
  return { x: rotated.x + item.x, y: rotated.y + item.y };
}

/** Plan coordinates → item-local: the exact inverse of `toPlanCoords`. */
export function toItemCoords(p: Point, item: { x: number; y: number; rotationDeg: number }): Point {
  return rotatePoint({ x: p.x - item.x, y: p.y - item.y }, -item.rotationDeg);
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function boundsOf(points: Point[]): Bounds {
  if (points.length === 0) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

/** Recentres an outline on its own centroid — what custom-drawn points need. */
export function centerOnCentroid(points: Point[]): Point[] {
  const c = polygonCentroid(points);
  return points.map((p) => ({ x: p.x - c.x, y: p.y - c.y }));
}

/** The rotation steps the editor offers: 15° increments, a full turn. */
export const ROTATION_STEP_DEG = 15;

export function rotationSteps(step = ROTATION_STEP_DEG): number[] {
  const steps: number[] = [];
  for (let deg = 0; deg < 360; deg += step) steps.push(deg);
  return steps;
}

/** Snaps a free rotation onto the nearest offered step. */
export function snapRotation(deg: number, step = ROTATION_STEP_DEG): number {
  const normalized = normalizeDegrees(deg);
  return normalizeDegrees(Math.round(normalized / step) * step);
}

export function snapToGrid(value: number, step: number): number {
  if (step <= 0) return value;
  return Math.round(value / step) * step;
}

export interface GridCell {
  col: number;
  row: number;
  /** Centre of the cell, in plan coordinates — where a placed item lands. */
  x: number;
  y: number;
}

/**
 * The placement grid behind "click a cell to put the table there" — one click
 * to send a table across the room, where a drag is a whole gesture and an
 * arrow key is forty presses.
 */
export function placementGrid(width: number, height: number, cols: number, rows: number): GridCell[] {
  const cells: GridCell[] = [];
  if (cols <= 0 || rows <= 0) return cells;
  const cw = width / cols;
  const ch = height / rows;
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      cells.push({ col, row, x: cw * (col + 0.5), y: ch * (row + 0.5) });
    }
  }
  return cells;
}

/**
 * The cell a `col,row` reference names, or null when it is off the grid.
 *
 * Every input is checked, including the ones that come from the host's own
 * options rather than from a parsed attribute. `NaN <= 0` is FALSE, so a
 * `gridCols` of NaN would sail past a bare range check, return `{x: NaN, y:
 * NaN}`, and — because `lo > hi` is also false for NaN — be stored as an item
 * position. A refusal is the only safe answer to a number that is not one.
 */
export function gridCellCenter(
  width: number,
  height: number,
  cols: number,
  rows: number,
  col: number,
  row: number,
): Point | null {
  if (!Number.isFinite(width) || !Number.isFinite(height)) return null;
  if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols <= 0 || rows <= 0) return null;
  if (!Number.isInteger(col) || !Number.isInteger(row)) return null;
  if (col < 0 || row < 0 || col >= cols || row >= rows) return null;
  return { x: (width / cols) * (col + 0.5), y: (height / rows) * (row + 0.5) };
}

/**
 * Clamps a point into the floor extent.
 *
 * Part of this module's public geometry surface, kept for hosts that lay out
 * something with no outline to speak of. GameTable itself no longer calls it:
 * `setItemPosition` clamps the item's rotated outline instead, because clamping
 * an ORIGIN into the floor still leaves half a table through the wall.
 */
export function clampToPlan(p: Point, width: number, height: number): Point {
  return {
    x: Math.min(Math.max(p.x, 0), width),
    y: Math.min(Math.max(p.y, 0), height),
  };
}

// ---------------------------------------------------------------------------
// Moving an item — the maths behind dragging, nudging and cell placement
// ---------------------------------------------------------------------------

/**
 * The axis-aligned box an item's OUTLINE occupies once it is turned, expressed
 * as offsets from the item origin.
 *
 * This is what makes "keep the table on the floor" mean something for a rotated
 * table: a 240x160 rectangle at 45° is 283 units wide, and clamping its origin
 * into the floor extent would still leave a third of it through the wall.
 *
 * Deliberately the outline and not the seats. The floor extent is the room, and
 * a chair pulled out against a wall is furniture people actually have; a table
 * driven through the wall is not.
 */
export function rotatedShapeBounds(shape: ShapeSpec, rotationDeg: number): Bounds {
  return boundsOf(outlinePoints(shape).map((p) => rotatePoint(p, rotationDeg)));
}

/**
 * Clamps an item ORIGIN so the box `bounds` describes stays inside the floor.
 *
 * When the item is larger than the floor in an axis there is no satisfying
 * position, so it is centred on that axis rather than jammed against one wall —
 * an oversized outline stays symmetrical and stays visible, instead of drifting
 * off one edge in a way that looks like a bug.
 */
export function clampItemOrigin(position: Point, bounds: Bounds, width: number, height: number): Point {
  return {
    x: clampAxis(position.x, -bounds.minX, width - bounds.maxX),
    y: clampAxis(position.y, -bounds.minY, height - bounds.maxY),
  };
}

/**
 * `Math.min`/`Math.max` propagate NaN silently, and so does the `lo > hi`
 * comparison that handles an oversized outline — every branch of a naive clamp
 * returns NaN for a NaN input. A clamp is the last thing between a bad number
 * and a stored position, so it refuses to pass one through.
 */
function clampAxis(value: number, lo: number, hi: number): number {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return Number.isFinite(value) ? value : 0;
  if (!Number.isFinite(value)) return lo > hi ? (lo + hi) / 2 : lo;
  if (lo > hi) return (lo + hi) / 2;
  return Math.min(Math.max(value, lo), hi);
}

/** Plan units a drag lands on, and one arrow-key press moves. */
export const DEFAULT_MOVE_STEP = 10;

/** The bigger step, for Shift+arrow — crossing the room without 80 keystrokes. */
export const COARSE_MOVE_STEP = DEFAULT_MOVE_STEP * 5;

/**
 * How far a pointer must travel before a press becomes a drag, in CSS pixels.
 *
 * Without a threshold every click on a table is also a zero-length drag, which
 * commits a position and marks the plan dirty for a gesture the operator would
 * describe as "I selected it". Four pixels is enough to absorb the wobble of a
 * finger or a trackpad tap without swallowing a deliberate nudge.
 */
export const DRAG_MOVE_THRESHOLD_PX = 4;

/** Has the pointer moved far enough for this press to be a drag rather than a click? */
export function hasPassedDragThreshold(dx: number, dy: number, threshold = DRAG_MOVE_THRESHOLD_PX): boolean {
  return Math.hypot(dx, dy) >= threshold;
}

export interface DragCandidateInput {
  /** The item origin when the pointer went down, in plan coordinates. */
  itemStart: Point;
  /** The pointer when it went down, in plan coordinates. */
  pointerStart: Point;
  /** Where the pointer is now, in plan coordinates. */
  pointerNow: Point;
  /** Plan units to snap onto. 0 or less leaves the position free. */
  step?: number;
}

/**
 * Where a dragged item wants to be: its original origin plus the pointer's
 * travel, snapped onto the move step.
 *
 * The delta is taken from the ORIGIN rather than from the pointer, so the table
 * does not jump under the cursor when the drag starts away from its centre —
 * it keeps the grab offset the whole way. Snapping is applied to the resulting
 * position and not to the delta, so two tables dragged to the same neighbourhood
 * land on the same lattice and line up with each other.
 *
 * Pure: no clamping happens here. The caller clamps with `clampItemOrigin`,
 * because that needs the item's outline and this needs only two points.
 */
export function dragCandidate(input: DragCandidateInput): Point {
  const step = input.step ?? DEFAULT_MOVE_STEP;
  const x = input.itemStart.x + (input.pointerNow.x - input.pointerStart.x);
  const y = input.itemStart.y + (input.pointerNow.y - input.pointerStart.y);
  return step > 0 ? { x: snapToGrid(x, step), y: snapToGrid(y, step) } : { x, y };
}
