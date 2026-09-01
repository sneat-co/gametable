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
      for (let i = 0; i < n; i += 1) {
        // Start at the top so a 1-seat round table seats its occupant at 12 o'clock.
        const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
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
  /** Arc-length fraction in [0, 1) at which the run of seats starts. */
  phase?: number;
  /** Bench length along its edge. Clamped to the edge it lands on. */
  benchLength?: number;
  /** Prefix for generated seat ids, e.g. the item id. */
  idPrefix?: string;
}

export const DEFAULT_SEAT_OFFSET = 26;
export const DEFAULT_BENCH_LENGTH = 90;

/**
 * Distributes `count` seats around an outline BY ARC LENGTH: every seat gets
 * an equal share of the perimeter and sits at the middle of its share.
 *
 * That midpoint rule is what makes the obvious cases come out right without
 * any per-shape special-casing — four seats on a square land on the four edge
 * midpoints, six on a 2:1 rectangle land two-per-long-side and one-per-short.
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
  const perimeter = edges.reduce((acc, e) => acc + e.length, 0);
  if (perimeter === 0) return [];

  const offset = options.offset ?? DEFAULT_SEAT_OFFSET;
  const phase = options.phase ?? 0;
  const prefix = options.idPrefix ?? 'seat';
  const benchLength = options.benchLength ?? DEFAULT_BENCH_LENGTH;

  const seats: Seat[] = [];
  for (let i = 0; i < wanted; i += 1) {
    const s = (((i + 0.5) / wanted + phase) % 1) * perimeter;
    const at = pointAtArcLength(edges, s);
    if (!at) continue;
    seats.push(seatAt(at, kind, { offset, benchLength, id: `${prefix}-${i + 1}` }));
  }
  return seats;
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

  const point = {
    x: edge.a.x + (edge.b.x - edge.a.x) * anchorT,
    y: edge.a.y + (edge.b.y - edge.a.y) * anchorT,
  };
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
 * The placement grid behind "click a cell to put the table there" — the
 * keyboard- and touch-friendly stand-in for dragging, which v1 does not have.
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

/** Clamps a point into the floor extent so an item cannot be placed off-plan. */
export function clampToPlan(p: Point, width: number, height: number): Point {
  return {
    x: Math.min(Math.max(p.x, 0), width),
    y: Math.min(Math.max(p.y, 0), height),
  };
}
