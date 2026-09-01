// The plan model — the data half of a framework-agnostic 2D plan editor.
//
// DOMAIN-NEUTRAL BY CONSTRUCTION. Nothing in `src/plan-editor/` may import
// GameTable state, router, views or API clients; the whole point is that the
// same module can lay out gaming tables here, rooms in CommunityCentrum and
// assets in Assetus. A plan holds ITEMS with a shape, a position, a rotation
// and seats. What an item *means* — a table, a room, a rack — is the host's
// business and travels in the neutral `category` / `status` strings.
//
// Coordinates: plan units, x to the right and y downwards (SVG convention).
// Every item's shape and seats are expressed in ITEM-LOCAL coordinates around
// the item's own origin, so a single rotation transform at render time moves
// the outline and its seats together. Nothing is ever baked into world space.

/** A point in either plan or item-local coordinates — the caller knows which. */
export interface Point {
  x: number;
  y: number;
}

/** Seats come in two shapes: a single chair, or a bench several people share. */
export type SeatKind = 'chair' | 'bench';

/**
 * The outline of an item, in item-local coordinates centred on its origin.
 *
 * `polygon` is the custom-drawn case and MUST be convex — see
 * `validateConvexPolygon`. Concave outlines are deliberately out of scope for
 * v1 (they make seat normals ambiguous); they are the E5 follow-up.
 */
export type ShapeSpec =
  | { kind: 'rect'; width: number; height: number }
  | { kind: 'circle'; diameter: number }
  | { kind: 'polygon'; vertices: Point[] };

export interface Seat {
  id: string;
  kind: SeatKind;
  /** Item-local anchor: a chair's centre, or a bench's midpoint. */
  x: number;
  y: number;
  /**
   * Direction the occupant faces AWAY from the item, in degrees clockwise from
   * the +x axis — i.e. the outward normal of the outline edge the seat sits on.
   */
  facingDeg: number;
  /** Length along the edge. Benches only; chairs ignore it. */
  length?: number;
}

export interface PlanItem {
  id: string;
  label: string;
  shape: ShapeSpec;
  /** The item origin, in plan coordinates. */
  x: number;
  y: number;
  /** Rotation about the item origin, degrees clockwise. */
  rotationDeg: number;
  seats: Seat[];
  /** The zone this item stands in, if the plan names zones. Opaque here. */
  roomId?: string;
  /** Host-defined classification, e.g. a table type or a room role. Opaque here. */
  category?: string;
  /** Host-defined status token used for styling, e.g. 'available'. Opaque here. */
  status?: string;
}

export interface Plan {
  schemaVersion: number;
  /** Extent of the floor, in plan units. */
  width: number;
  height: number;
  items: PlanItem[];
  /** Optional named zones. Layout only — no capacity or booking semantics. */
  rooms?: PlanRoom[];
}

export interface PlanRoom {
  id: string;
  name: string;
}

/**
 * Bumped whenever the persisted JSON shape changes incompatibly. Readers must
 * refuse a version they do not understand rather than guess at the payload.
 */
export const PLAN_SCHEMA_VERSION = 1;

/** Caps mirrored EXACTLY by the backend `VenueFloorPlanDbo.Validate()`. */
export const MAX_ITEMS = 300;
export const MAX_SEATS_PER_ITEM = 64;
export const MAX_POLYGON_VERTICES = 32;

/** Default floor extent when a host does not state one. */
export const DEFAULT_PLAN_WIDTH = 1200;
export const DEFAULT_PLAN_HEIGHT = 800;

/** An empty plan renders an empty room — it is never seeded from anywhere. */
export function emptyPlan(width = DEFAULT_PLAN_WIDTH, height = DEFAULT_PLAN_HEIGHT): Plan {
  return { schemaVersion: PLAN_SCHEMA_VERSION, width, height, items: [] };
}

export interface ValidationIssue {
  /** Dotted path into the plan, e.g. `items[2].seats`. */
  path: string;
  message: string;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Structural validation of a plan against the caps the backend enforces, so
 * the editor can refuse a save the server would refuse anyway — and say why.
 */
export function validatePlan(plan: Plan): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (plan.schemaVersion !== PLAN_SCHEMA_VERSION) {
    issues.push({
      path: 'schemaVersion',
      message: `unsupported schemaVersion ${plan.schemaVersion}; this build understands ${PLAN_SCHEMA_VERSION}`,
    });
  }
  if (!isFiniteNumber(plan.width) || plan.width <= 0) {
    issues.push({ path: 'width', message: 'plan width must be a positive number' });
  }
  if (!isFiniteNumber(plan.height) || plan.height <= 0) {
    issues.push({ path: 'height', message: 'plan height must be a positive number' });
  }
  if (plan.items.length > MAX_ITEMS) {
    issues.push({ path: 'items', message: `a plan may hold at most ${MAX_ITEMS} items, got ${plan.items.length}` });
  }

  const seenIds = new Set<string>();
  plan.items.forEach((item, index) => {
    const at = `items[${index}]`;
    if (!item.id) {
      issues.push({ path: `${at}.id`, message: 'item id is required' });
    } else if (seenIds.has(item.id)) {
      issues.push({ path: `${at}.id`, message: `duplicate item id "${item.id}"` });
    } else {
      seenIds.add(item.id);
    }
    if (!isFiniteNumber(item.x) || !isFiniteNumber(item.y)) {
      issues.push({ path: `${at}.position`, message: 'item position must be finite numbers' });
    }
    if (!isFiniteNumber(item.rotationDeg)) {
      issues.push({ path: `${at}.rotationDeg`, message: 'item rotation must be a finite number' });
    }
    if (item.seats.length > MAX_SEATS_PER_ITEM) {
      issues.push({
        path: `${at}.seats`,
        message: `an item may hold at most ${MAX_SEATS_PER_ITEM} seats, got ${item.seats.length}`,
      });
    }
    issues.push(...validateShape(item.shape, `${at}.shape`));
  });

  return issues;
}

function validateShape(shape: ShapeSpec, path: string): ValidationIssue[] {
  switch (shape.kind) {
    case 'rect':
      if (!isFiniteNumber(shape.width) || shape.width <= 0 || !isFiniteNumber(shape.height) || shape.height <= 0) {
        return [{ path, message: 'rect width and height must be positive numbers' }];
      }
      return [];
    case 'circle':
      if (!isFiniteNumber(shape.diameter) || shape.diameter <= 0) {
        return [{ path, message: 'circle diameter must be a positive number' }];
      }
      return [];
    case 'polygon': {
      if (shape.vertices.length > MAX_POLYGON_VERTICES) {
        return [
          {
            path,
            message: `a custom outline may hold at most ${MAX_POLYGON_VERTICES} vertices, got ${shape.vertices.length}`,
          },
        ];
      }
      const convex = validateConvexPolygon(shape.vertices);
      return convex.ok ? [] : [{ path, message: convex.reason }];
    }
  }
}

export type ConvexityResult = { ok: true } | { ok: false; reason: string };

/**
 * Total signed turning as the outline is walked once, in radians. A simple
 * closed polygon turns through exactly ±2π; one that winds around itself more
 * than once turns through a multiple of that.
 */
export function totalTurning(vertices: Point[]): number {
  const n = vertices.length;
  let total = 0;
  for (let i = 0; i < n; i += 1) {
    const a = vertices[i];
    const b = vertices[(i + 1) % n];
    const c = vertices[(i + 2) % n];
    const inX = b.x - a.x;
    const inY = b.y - a.y;
    const outX = c.x - b.x;
    const outY = c.y - b.y;
    if ((inX === 0 && inY === 0) || (outX === 0 && outY === 0)) continue;
    total += Math.atan2(inX * outY - inY * outX, inX * outX + inY * outY);
  }
  return total;
}

const TURNING_TOLERANCE = 1e-6;

/**
 * Convexity in two parts, because the obvious half is not sufficient.
 *
 * The first part is the familiar one: walking the outline, every turn must bend
 * the same way. Collinear points (cross === 0) are tolerated.
 *
 * The second part is the one a sign check alone misses. A pentagram — the
 * five-pointed star drawn as {5/2}, every second vertex of a pentagon — turns
 * the SAME way at every vertex, so it passes a pure sign test while being
 * self-intersecting and emphatically not convex. It gives itself away by
 * turning through 4π instead of 2π: it goes round twice. Requiring the total
 * turning to be one full revolution rejects it, and every other star polygon
 * with it.
 *
 * Convex-only is a deliberate v1 constraint, not an oversight: on a convex
 * outline the outward normal of every edge is unambiguous, which is what makes
 * automatic seat placement correct without any hand-editing.
 */
export function validateConvexPolygon(vertices: Point[]): ConvexityResult {
  if (vertices.length < 3) {
    return { ok: false, reason: 'a custom outline needs at least 3 points' };
  }
  for (const v of vertices) {
    if (!isFiniteNumber(v.x) || !isFiniteNumber(v.y)) {
      return { ok: false, reason: 'every outline point must have finite x and y' };
    }
  }

  const bendsBack: ConvexityResult = {
    ok: false,
    reason: 'this outline bends back on itself — v1 supports convex outlines only, so remove the last point and try again',
  };

  let sign = 0;
  const n = vertices.length;
  for (let i = 0; i < n; i += 1) {
    const a = vertices[i];
    const b = vertices[(i + 1) % n];
    const c = vertices[(i + 2) % n];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (cross === 0) continue;
    const current = cross > 0 ? 1 : -1;
    if (sign === 0) {
      sign = current;
    } else if (current !== sign) {
      return bendsBack;
    }
  }
  if (sign === 0) {
    return { ok: false, reason: 'these points are all on one line and do not enclose an area' };
  }

  if (Math.abs(Math.abs(totalTurning(vertices)) - Math.PI * 2) > TURNING_TOLERANCE) {
    return {
      ok: false,
      reason: 'this outline crosses itself — v1 supports simple convex outlines only, so remove the last point and try again',
    };
  }
  return { ok: true };
}

export function isConvexPolygon(vertices: Point[]): boolean {
  return validateConvexPolygon(vertices).ok;
}

// ---------------------------------------------------------------------------
// Serialisation
// ---------------------------------------------------------------------------

export type ParseResult = { ok: true; plan: Plan } | { ok: false; reason: string };

/**
 * Canonical JSON for a plan. Stable key order keeps diffs readable.
 *
 * This is the NEUTRAL CORE's own serialisation, not any host's storage format.
 * The core has no persisted schema of its own yet and no backend reads this
 * shape: GameTable's records are `placements` keyed by `tableId`, translated in
 * `api/floor-plan-api.ts`. Its uses are round-tripping in memory, tests, and
 * giving a host a starting point if it wants one.
 */
export function serializePlan(plan: Plan): string {
  return JSON.stringify(toPlanJson(plan));
}

/** The plain object `serializePlan` produces. See its note on scope. */
export function toPlanJson(plan: Plan): Record<string, unknown> {
  return {
    schemaVersion: plan.schemaVersion,
    width: plan.width,
    height: plan.height,
    ...(plan.rooms && plan.rooms.length > 0 ? { rooms: plan.rooms.map((r) => ({ id: r.id, name: r.name })) } : {}),
    items: plan.items.map((item) => ({
      id: item.id,
      label: item.label,
      shape: shapeToJson(item.shape),
      x: item.x,
      y: item.y,
      rotationDeg: item.rotationDeg,
      ...(item.roomId ? { roomId: item.roomId } : {}),
      ...(item.category ? { category: item.category } : {}),
      ...(item.status ? { status: item.status } : {}),
      seats: item.seats.map((seat) => ({
        id: seat.id,
        kind: seat.kind,
        x: seat.x,
        y: seat.y,
        facingDeg: seat.facingDeg,
        ...(seat.length === undefined ? {} : { length: seat.length }),
      })),
    })),
  };
}

function shapeToJson(shape: ShapeSpec): Record<string, unknown> {
  switch (shape.kind) {
    case 'rect':
      return { kind: 'rect', width: shape.width, height: shape.height };
    case 'circle':
      return { kind: 'circle', diameter: shape.diameter };
    case 'polygon':
      return { kind: 'polygon', vertices: shape.vertices.map((v) => ({ x: v.x, y: v.y })) };
  }
}

/**
 * Parses untrusted JSON (a string or an already-decoded value) into a Plan.
 * Never throws: a bad payload comes back as `{ ok: false, reason }` so callers
 * can show the reason instead of a stack trace.
 */
export function parsePlan(input: unknown): ParseResult {
  let raw: unknown = input;
  if (typeof input === 'string') {
    try {
      raw = JSON.parse(input);
    } catch {
      return { ok: false, reason: 'not valid JSON' };
    }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, reason: 'a plan must be a JSON object' };
  }
  const obj = raw as Record<string, unknown>;

  const version = obj.schemaVersion;
  if (version !== undefined && version !== PLAN_SCHEMA_VERSION) {
    return {
      ok: false,
      reason: `plan schemaVersion ${String(version)} was written by a newer or older build than this one (expected ${PLAN_SCHEMA_VERSION})`,
    };
  }

  const width = isFiniteNumber(obj.width) && obj.width > 0 ? obj.width : DEFAULT_PLAN_WIDTH;
  const height = isFiniteNumber(obj.height) && obj.height > 0 ? obj.height : DEFAULT_PLAN_HEIGHT;

  const rawItems = Array.isArray(obj.items) ? obj.items : [];
  const items: PlanItem[] = [];
  for (let i = 0; i < rawItems.length; i += 1) {
    const parsed = parseItem(rawItems[i], i);
    if (!parsed.ok) return { ok: false, reason: parsed.reason };
    items.push(parsed.item);
  }

  const rooms = Array.isArray(obj.rooms)
    ? obj.rooms
        .filter((r): r is Record<string, unknown> => !!r && typeof r === 'object')
        .map((r) => ({ id: String(r.id ?? ''), name: String(r.name ?? '') }))
        .filter((r) => r.id !== '')
    : undefined;

  const plan: Plan = {
    schemaVersion: PLAN_SCHEMA_VERSION,
    width,
    height,
    items,
    ...(rooms && rooms.length > 0 ? { rooms } : {}),
  };
  return { ok: true, plan };
}

type ItemParse = { ok: true; item: PlanItem } | { ok: false; reason: string };

function parseItem(raw: unknown, index: number): ItemParse {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, reason: `items[${index}] is not an object` };
  }
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? obj.id : '';
  if (!id) return { ok: false, reason: `items[${index}] has no id` };

  const shape = parseShape(obj.shape);
  if (!shape.ok) return { ok: false, reason: `items[${index}].shape: ${shape.reason}` };

  const rawSeats = Array.isArray(obj.seats) ? obj.seats : [];
  const seats: Seat[] = [];
  for (let s = 0; s < rawSeats.length; s += 1) {
    const seatRaw = rawSeats[s];
    if (!seatRaw || typeof seatRaw !== 'object') {
      return { ok: false, reason: `items[${index}].seats[${s}] is not an object` };
    }
    const seatObj = seatRaw as Record<string, unknown>;
    const kind = seatObj.kind === 'bench' ? 'bench' : 'chair';
    seats.push({
      id: typeof seatObj.id === 'string' && seatObj.id ? seatObj.id : `${id}-seat-${s + 1}`,
      kind,
      x: isFiniteNumber(seatObj.x) ? seatObj.x : 0,
      y: isFiniteNumber(seatObj.y) ? seatObj.y : 0,
      facingDeg: isFiniteNumber(seatObj.facingDeg) ? seatObj.facingDeg : 0,
      ...(isFiniteNumber(seatObj.length) ? { length: seatObj.length } : {}),
    });
  }

  const item: PlanItem = {
    id,
    label: typeof obj.label === 'string' ? obj.label : id,
    shape: shape.shape,
    x: isFiniteNumber(obj.x) ? obj.x : 0,
    y: isFiniteNumber(obj.y) ? obj.y : 0,
    rotationDeg: isFiniteNumber(obj.rotationDeg) ? obj.rotationDeg : 0,
    seats,
    ...(typeof obj.roomId === 'string' && obj.roomId ? { roomId: obj.roomId } : {}),
    ...(typeof obj.category === 'string' && obj.category ? { category: obj.category } : {}),
    ...(typeof obj.status === 'string' && obj.status ? { status: obj.status } : {}),
  };
  return { ok: true, item };
}

type ShapeParse = { ok: true; shape: ShapeSpec } | { ok: false; reason: string };

function parseShape(raw: unknown): ShapeParse {
  if (!raw || typeof raw !== 'object') return { ok: false, reason: 'missing' };
  const obj = raw as Record<string, unknown>;
  switch (obj.kind) {
    case 'rect':
      if (!isFiniteNumber(obj.width) || !isFiniteNumber(obj.height)) {
        return { ok: false, reason: 'rect needs numeric width and height' };
      }
      return { ok: true, shape: { kind: 'rect', width: obj.width, height: obj.height } };
    case 'circle':
      if (!isFiniteNumber(obj.diameter)) return { ok: false, reason: 'circle needs a numeric diameter' };
      return { ok: true, shape: { kind: 'circle', diameter: obj.diameter } };
    case 'polygon': {
      if (!Array.isArray(obj.vertices)) return { ok: false, reason: 'polygon needs a vertices array' };
      const vertices: Point[] = [];
      for (const v of obj.vertices) {
        if (!v || typeof v !== 'object') return { ok: false, reason: 'polygon vertex is not an object' };
        const p = v as Record<string, unknown>;
        if (!isFiniteNumber(p.x) || !isFiniteNumber(p.y)) {
          return { ok: false, reason: 'polygon vertex needs numeric x and y' };
        }
        vertices.push({ x: p.x, y: p.y });
      }
      const convex = validateConvexPolygon(vertices);
      if (!convex.ok) return { ok: false, reason: convex.reason };
      return { ok: true, shape: { kind: 'polygon', vertices } };
    }
    default:
      return { ok: false, reason: `unknown shape kind ${JSON.stringify(obj.kind)}` };
  }
}
