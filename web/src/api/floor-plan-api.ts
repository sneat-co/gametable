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
  emptyPlan,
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

/**
 * Wire → plan. Anything the payload cannot support comes back as an EMPTY
 * plan, which renders an empty room — never a guess and never a fallback to
 * some other venue's tables.
 */
export function planFromWire(wire: WireFloorPlan | null | undefined): Plan {
  if (!wire) return emptyPlan(VENUE_PLAN_WIDTH, VENUE_PLAN_HEIGHT);
  const parsed = parsePlan({
    schemaVersion: PLAN_SCHEMA_VERSION,
    width: wire.width || VENUE_PLAN_WIDTH,
    height: wire.height || VENUE_PLAN_HEIGHT,
    ...(wire.rooms ? { rooms: wire.rooms } : {}),
    items: (wire.placements ?? []).map((placement) => ({
      id: placement.tableId,
      label: placement.label || placement.tableId,
      shape: shapeFromWire(placement.shape),
      x: placement.x,
      y: placement.y,
      rotationDeg: placement.rotationDeg,
      seats: placement.seats ?? [],
      ...(placement.category ? { category: placement.category } : {}),
      ...(placement.status ? { status: placement.status } : {}),
    })),
  });
  return parsed.ok ? parsed.plan : emptyPlan(VENUE_PLAN_WIDTH, VENUE_PLAN_HEIGHT);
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

function shapeFromWire(shape: WireShape | undefined): ShapeSpec {
  if (!shape) return { kind: 'rect', width: 120, height: 120 };
  switch (shape.kind) {
    case 'circle':
      return { kind: 'circle', diameter: shape.diameter ?? 130 };
    case 'polygon':
      return { kind: 'polygon', vertices: shape.vertices ?? [] };
    default:
      return { kind: 'rect', width: shape.width ?? 120, height: shape.height ?? 120 };
  }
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
  return {
    plan: planFromWire(wire),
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
  const wire = (await response.json()) as WireFloorPlan;
  return { plan: planFromWire(wire), updatedAt: wire.updatedAt ?? '', updatedBy: wire.updatedBy ?? '' };
}
