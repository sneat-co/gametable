// The floor plan API boundary — the ONE place GameTable vocabulary meets the
// domain-neutral plan core and the backend wire format.
//
// Everything asymmetric between the three lives here and nowhere else:
//
//   * `plan-editor/` knows about ITEMS with a shape and a category. It does not
//     know what a "wargame_6x4" is and must not learn.
//   * The backend record talks about PLACEMENTS keyed by tableId, because a
//     placement joins to an assetus table asset (REQ: physical-table-catalog).
//   * The client's own `Table.type` union says `standard_4x4` where the Go
//     `TableShape` says `square_4x4`. That drift is mapped HERE, in one
//     direction each way. The client union is deliberately left alone: it is
//     used across the console, the portal, the print sheet and the QR view, and
//     renaming it to fix a wire mismatch would be a large change for no gain.

import { getSneatApiBaseUrl } from './sneat-api.ts';
import { getSneatIdToken } from '../auth.ts';
import type { Table } from '../data.ts';
import {
  PLAN_SCHEMA_VERSION,
  parsePlan,
  type Plan,
  type PlanItem,
  type Point,
  type Seat,
  type SeatKind,
  type ShapeSpec,
} from '../plan-editor/index.ts';

/** The venue floor extent this product lays plans out on, in plan units. */
export const VENUE_PLAN_WIDTH = 1200;
export const VENUE_PLAN_HEIGHT = 800;

// --- shape-name drift -------------------------------------------------------

/** GameTable's own table type, as used everywhere in the client. */
export type ClientTableType = Table['type'];

/**
 * The backend's `models4gametable.TableShape` values. The only difference is
 * the first one, and it is load-bearing enough to be written down.
 */
const CLIENT_TO_BACKEND_TABLE_TYPE: Record<ClientTableType, string> = {
  standard_4x4: 'square_4x4',
  wargame_6x4: 'wargame_6x4',
  rpg_round: 'rpg_round',
  booth_6top: 'booth_6top',
};

const BACKEND_TO_CLIENT_TABLE_TYPE: Record<string, ClientTableType> = {
  square_4x4: 'standard_4x4',
  standard_4x4: 'standard_4x4',
  wargame_6x4: 'wargame_6x4',
  rpg_round: 'rpg_round',
  booth_6top: 'booth_6top',
};

export function tableTypeToBackend(type: ClientTableType): string {
  return CLIENT_TO_BACKEND_TABLE_TYPE[type] ?? type;
}

export function tableTypeFromBackend(category: string | undefined): ClientTableType {
  if (!category) return 'standard_4x4';
  return BACKEND_TO_CLIENT_TABLE_TYPE[category] ?? 'standard_4x4';
}

// --- wire shapes ------------------------------------------------------------

interface WirePoint {
  x: number;
  y: number;
}

interface WireShape {
  kind: 'rect' | 'circle' | 'polygon';
  width?: number;
  height?: number;
  diameter?: number;
  vertices?: WirePoint[];
}

interface WireSeat {
  id: string;
  kind: SeatKind;
  x: number;
  y: number;
  facingDeg: number;
  length?: number;
}

interface WirePlacement {
  tableId: string;
  label?: string;
  roomId?: string;
  x: number;
  y: number;
  rotationDeg: number;
  shape: WireShape;
  seats?: WireSeat[];
  category?: string;
  status?: string;
}

/** The GET response and the shape of the PUT body, minus expectedUpdatedAt. */
export interface WireFloorPlan {
  schemaVersion: number;
  width?: number;
  height?: number;
  rooms?: Array<{ id: string; name: string }>;
  placements?: WirePlacement[];
  updatedAt?: string;
  updatedBy?: string;
}

/** A loaded plan plus the optimistic-concurrency token it was loaded at. */
export interface LoadedFloorPlan {
  plan: Plan;
  /** Empty when the venue has never saved a plan. */
  updatedAt: string;
  updatedBy: string;
}

// --- adapters ---------------------------------------------------------------

/** Plan → wire. Item ids become table ids; category carries the table type. */
export function planToWire(plan: Plan): Omit<WireFloorPlan, 'updatedAt' | 'updatedBy'> {
  return {
    schemaVersion: PLAN_SCHEMA_VERSION,
    width: plan.width,
    height: plan.height,
    ...(plan.rooms && plan.rooms.length > 0 ? { rooms: plan.rooms.map((r) => ({ id: r.id, name: r.name })) } : {}),
    placements: plan.items.map((item) => ({
      tableId: item.id,
      label: item.label,
      x: item.x,
      y: item.y,
      rotationDeg: item.rotationDeg,
      ...(item.roomId ? { roomId: item.roomId } : {}),
      shape: shapeToWire(item.shape),
      seats: item.seats.map((seat) => ({
        id: seat.id,
        kind: seat.kind,
        x: seat.x,
        y: seat.y,
        facingDeg: seat.facingDeg,
        ...(seat.length === undefined ? {} : { length: seat.length }),
      })),
      ...(item.category ? { category: item.category } : {}),
      ...(item.status ? { status: item.status } : {}),
    })),
  };
}

export type PlanFromWireResult = { ok: true; plan: Plan } | { ok: false; reason: string };

/**
 * Wire → plan, and it REFUSES rather than substitutes.
 *
 * Returning an empty plan for an unreadable record would be the worst possible
 * failure mode here, and it is not obvious why until you follow it through: the
 * operator would be shown an empty room as though it were their layout, while
 * the loader still held the record's real `updatedAt`. The first Save would
 * then carry a MATCHING concurrency token, so the 409 could not fire, and an
 * empty plan would destructively overwrite a stored one nobody could see.
 * Silent data loss, on the honest-looking path.
 *
 * So an unreadable payload is an error, the caller renders a non-writable
 * state, and no substituted plan is ever paired with a live token.
 */
export function planFromWire(wire: WireFloorPlan | null | undefined): PlanFromWireResult {
  if (!wire) return { ok: false, reason: 'the response carried no floor plan' };

  const items = [];
  for (const placement of wire.placements ?? []) {
    const shape = shapeFromWire(placement.shape);
    if (!shape.ok) {
      return { ok: false, reason: `placement ${placement.tableId || '(unnamed)'}: ${shape.reason}` };
    }
    items.push({
      id: placement.tableId,
      label: placement.label || placement.tableId,
      shape: shape.shape,
      x: placement.x,
      y: placement.y,
      rotationDeg: placement.rotationDeg,
      seats: placement.seats ?? [],
      ...(placement.roomId ? { roomId: placement.roomId } : {}),
      ...(placement.category ? { category: placement.category } : {}),
      ...(placement.status ? { status: placement.status } : {}),
    });
  }

  // The stored version is passed through rather than assumed: parsePlan is what
  // decides whether this build can read it, and it can then say so precisely.
  const parsed = parsePlan({
    schemaVersion: wire.schemaVersion ?? PLAN_SCHEMA_VERSION,
    width: wire.width || VENUE_PLAN_WIDTH,
    height: wire.height || VENUE_PLAN_HEIGHT,
    ...(wire.rooms ? { rooms: wire.rooms } : {}),
    items,
  });
  if (!parsed.ok) return { ok: false, reason: parsed.reason };
  return { ok: true, plan: parsed.plan };
}

function shapeToWire(shape: ShapeSpec): WireShape {
  switch (shape.kind) {
    case 'rect':
      return { kind: 'rect', width: shape.width, height: shape.height };
    case 'circle':
      return { kind: 'circle', diameter: shape.diameter };
    case 'polygon':
      return { kind: 'polygon', vertices: shape.vertices.map((v: Point) => ({ x: v.x, y: v.y })) };
  }
}

type ShapeFromWireResult = { ok: true; shape: ShapeSpec } | { ok: false; reason: string };

/**
 * Wire → outline, refusing anything it does not recognise.
 *
 * The tempting `default:` branch that turns an unknown shape into a 120x120
 * rectangle is a silent rewrite of somebody's saved furniture. If a later build
 * adds an outline kind this one has never heard of, the honest answer is "this
 * build cannot read that plan", not a room full of substituted squares.
 */
function shapeFromWire(shape: WireShape | undefined): ShapeFromWireResult {
  if (!shape) return { ok: false, reason: 'the placement has no shape' };
  switch (shape.kind) {
    case 'rect':
      if (!isPositive(shape.width) || !isPositive(shape.height)) {
        return { ok: false, reason: 'a rect outline needs a positive width and height' };
      }
      return { ok: true, shape: { kind: 'rect', width: shape.width, height: shape.height } };
    case 'circle':
      if (!isPositive(shape.diameter)) return { ok: false, reason: 'a circle outline needs a positive diameter' };
      return { ok: true, shape: { kind: 'circle', diameter: shape.diameter } };
    case 'polygon':
      if (!Array.isArray(shape.vertices)) return { ok: false, reason: 'a custom outline needs its vertices' };
      return { ok: true, shape: { kind: 'polygon', vertices: shape.vertices } };
    default:
      return { ok: false, reason: `unknown outline kind "${String(shape.kind)}"` };
  }
}

function isPositive(value: number | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

/**
 * Builds a plan item from a GameTable table record — the read-only render path
 * used to draw locally-held tables while backend storage is not yet reachable.
 * Seats are laid out from the table's own capacity, so the picture states the
 * table's real seat count rather than decorating around it.
 */
export function planItemFromTable(table: Table, position: Point, seats: Seat[]): PlanItem {
  return {
    id: table.id,
    label: table.name,
    shape: shapeForTableType(table.type),
    x: position.x,
    y: position.y,
    rotationDeg: 0,
    seats,
    category: tableTypeToBackend(table.type),
    status: table.status,
  };
}

/** The outline each GameTable table type is drawn with. */
export function shapeForTableType(type: ClientTableType): ShapeSpec {
  switch (type) {
    case 'wargame_6x4':
      return { kind: 'rect', width: 240, height: 160 };
    case 'rpg_round':
      return { kind: 'circle', diameter: 150 };
    case 'booth_6top':
      return { kind: 'rect', width: 200, height: 110 };
    default:
      return { kind: 'rect', width: 160, height: 160 };
  }
}

/** Benches for a booth, chairs for everything else. */
export function seatKindForTableType(type: ClientTableType): SeatKind {
  return type === 'booth_6top' ? 'bench' : 'chair';
}

// --- transport --------------------------------------------------------------

/**
 * Why every failure looks the same to the caller.
 *
 * When the backend route is not deployed, the browser's preflight fails and
 * `fetch` rejects with an opaque `TypeError` that says nothing about the cause
 * — a missing route, a CORS rejection and a dead network are indistinguishable
 * from here. Rather than assert a cause the client cannot know, everything
 * that is not a clean 2xx or a 409 becomes "storage is not reachable".
 *
 * Expect exactly that until the backend tag / consumer-pin / deploy chain has
 * run for these routes; the tag is a deliberate human checkpoint.
 */
export class FloorPlanUnavailableError extends Error {
  constructor(readonly detail: string) {
    super('Floor plan storage is not reachable for this venue');
    this.name = 'FloorPlanUnavailableError';
  }
}

/** Someone else saved between this editor's load and its save. */
export class FloorPlanConflictError extends Error {
  constructor() {
    super('Someone else saved changes to this floor plan');
    this.name = 'FloorPlanConflictError';
  }
}

/**
 * The venue HAS a stored plan and this build cannot read it.
 *
 * Deliberately NOT a FloorPlanUnavailableError. "Unreachable" invites a retry
 * and lets the editor stay writable; this is the opposite situation — the
 * backend answered perfectly well, there is real layout data in the record, and
 * writing over it with whatever this build managed to salvage is exactly the
 * thing that must not happen. The caller renders a non-writable state.
 */
export class FloorPlanUnreadableError extends Error {
  constructor(readonly detail: string) {
    super('The stored floor plan was written by a build this one cannot read');
    this.name = 'FloorPlanUnreadableError';
  }
}

function floorPlanUrl(spaceId: string): string {
  return `${getSneatApiBaseUrl()}/v0/gametable/spaces/${encodeURIComponent(spaceId)}/floor_plan`;
}

async function authHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const idToken = await getSneatIdToken();
  if (idToken) headers['Authorization'] = `Bearer ${idToken}`;
  return headers;
}

/** Reads the venue's stored plan. Never throws anything but the two errors above. */
export async function fetchVenueFloorPlan(spaceId: string): Promise<LoadedFloorPlan> {
  let response: Response;
  try {
    response = await fetch(floorPlanUrl(spaceId), { method: 'GET', headers: await authHeaders() });
  } catch (err) {
    throw new FloorPlanUnavailableError(err instanceof Error ? err.message : String(err));
  }
  if (!response.ok) {
    throw new FloorPlanUnavailableError(`HTTP ${response.status}`);
  }
  let wire: WireFloorPlan;
  try {
    wire = (await response.json()) as WireFloorPlan;
  } catch (err) {
    throw new FloorPlanUnavailableError(err instanceof Error ? err.message : String(err));
  }
  const parsed = planFromWire(wire);
  if (!parsed.ok) throw new FloorPlanUnreadableError(parsed.reason);
  return {
    plan: parsed.plan,
    updatedAt: wire.updatedAt ?? '',
    updatedBy: wire.updatedBy ?? '',
  };
}

/**
 * Writes the venue's plan, carrying the token it was loaded at so the backend
 * can refuse the write rather than overwrite a colleague's save.
 */
export async function saveVenueFloorPlan(
  spaceId: string,
  plan: Plan,
  expectedUpdatedAt: string,
): Promise<LoadedFloorPlan> {
  const body = JSON.stringify({ ...planToWire(plan), expectedUpdatedAt });
  let response: Response;
  try {
    response = await fetch(floorPlanUrl(spaceId), { method: 'PUT', headers: await authHeaders(), body });
  } catch (err) {
    throw new FloorPlanUnavailableError(err instanceof Error ? err.message : String(err));
  }
  if (response.status === 409) throw new FloorPlanConflictError();
  if (!response.ok) throw new FloorPlanUnavailableError(`HTTP ${response.status}`);
  let wire: WireFloorPlan;
  try {
    wire = (await response.json()) as WireFloorPlan;
  } catch (err) {
    throw new FloorPlanUnavailableError(err instanceof Error ? err.message : String(err));
  }
  const parsed = planFromWire(wire);
  if (!parsed.ok) throw new FloorPlanUnreadableError(parsed.reason);
  return { plan: parsed.plan, updatedAt: wire.updatedAt ?? '', updatedBy: wire.updatedBy ?? '' };
}
