import { describe, it, expect, afterEach } from 'vitest';
import {
  FloorPlanConflictError,
  FloorPlanUnavailableError,
  VENUE_PLAN_HEIGHT,
  VENUE_PLAN_WIDTH,
  fetchVenueFloorPlan,
  planFromWire,
  planItemFromTable,
  planToWire,
  saveVenueFloorPlan,
  seatKindForTableType,
  shapeForTableType,
  tableTypeFromBackend,
  tableTypeToBackend,
} from './floor-plan-api.ts';
import { createItemFromPreset, emptyPlan, type Plan } from '../plan-editor/index.ts';
import type { Table } from '../data.ts';

function venuePlan(): Plan {
  return {
    ...emptyPlan(VENUE_PLAN_WIDTH, VENUE_PLAN_HEIGHT),
    rooms: [{ id: 'main', name: 'Main Hall' }],
    items: [
      createItemFromPreset('tbl-1', 'square', { x: 200, y: 150 }, {}, { label: 'Table 1', category: 'square_4x4', status: 'available' }),
      createItemFromPreset('tbl-2', 'round', { x: 500, y: 300 }, { diameter: 150 }, { label: 'RPG' }),
      createItemFromPreset('tbl-3', 'booth', { x: 800, y: 400 }, { width: 200, height: 100 }, { label: 'Booth' }),
    ],
  };
}

describe('table-type drift', () => {
  // The client union says standard_4x4 and the Go TableShape says square_4x4.
  // Mapped here and nowhere else; the client union stays as it is.
  it('maps the client name onto the backend name and back', () => {
    expect(tableTypeToBackend('standard_4x4')).toBe('square_4x4');
    expect(tableTypeFromBackend('square_4x4')).toBe('standard_4x4');
  });

  it('leaves the three names that already agree alone', () => {
    for (const type of ['wargame_6x4', 'rpg_round', 'booth_6top'] as const) {
      expect(tableTypeToBackend(type)).toBe(type);
      expect(tableTypeFromBackend(type)).toBe(type);
    }
  });

  it('accepts the client spelling coming back, and defaults an unknown one', () => {
    expect(tableTypeFromBackend('standard_4x4')).toBe('standard_4x4');
    expect(tableTypeFromBackend('something_new')).toBe('standard_4x4');
    expect(tableTypeFromBackend(undefined)).toBe('standard_4x4');
  });
});

describe('plan <-> wire', () => {
  it('round-trips a venue plan through the wire shape', () => {
    const plan = venuePlan();
    expect(planFromWire({ ...planToWire(plan), updatedAt: 'x' })).toEqual(plan);
  });

  it('renames items to placements, keyed by the table id that joins to assetus', () => {
    const wire = planToWire(venuePlan());
    expect(wire.placements?.map((p) => p.tableId)).toEqual(['tbl-1', 'tbl-2', 'tbl-3']);
    expect(wire.placements?.[0]).toMatchObject({ category: 'square_4x4', status: 'available' });
  });

  it('carries every outline kind across', () => {
    const kinds = planToWire(venuePlan()).placements?.map((p) => p.shape.kind);
    expect(kinds).toEqual(['rect', 'circle', 'rect']);
  });

  it('carries a bench’s length across', () => {
    const booth = planToWire(venuePlan()).placements?.[2];
    expect(booth?.seats?.[0]).toMatchObject({ kind: 'bench', length: 200 });
  });

  it('carries a custom convex outline across', () => {
    const plan: Plan = {
      ...emptyPlan(VENUE_PLAN_WIDTH, VENUE_PLAN_HEIGHT),
      items: [
        {
          id: 'tbl-1',
          label: 'Custom',
          shape: {
            kind: 'polygon',
            vertices: [
              { x: -50, y: -40 },
              { x: 50, y: -40 },
              { x: 40, y: 50 },
              { x: -40, y: 50 },
            ],
          },
          x: 300,
          y: 300,
          rotationDeg: 30,
          seats: [],
        },
      ],
    };
    expect(planFromWire(planToWire(plan))).toEqual(plan);
  });

  it('gives an empty plan for a missing or unusable payload — never a guess', () => {
    const blank = emptyPlan(VENUE_PLAN_WIDTH, VENUE_PLAN_HEIGHT);
    expect(planFromWire(null)).toEqual(blank);
    expect(planFromWire(undefined)).toEqual(blank);
    expect(planFromWire({ schemaVersion: 1 })).toEqual(blank);
    // A placement with no id cannot be parsed; the whole plan comes back empty
    // rather than partly applied.
    expect(planFromWire({ schemaVersion: 1, placements: [{ x: 0, y: 0, rotationDeg: 0, shape: { kind: 'rect' } } as never] })).toEqual(
      blank,
    );
  });

  it('fills in the venue floor extent when the record does not carry one', () => {
    const plan = planFromWire({ schemaVersion: 1, placements: [] });
    expect(plan.width).toBe(VENUE_PLAN_WIDTH);
    expect(plan.height).toBe(VENUE_PLAN_HEIGHT);
  });
});

describe('table geometry', () => {
  it('gives each table type its own outline', () => {
    expect(shapeForTableType('wargame_6x4')).toEqual({ kind: 'rect', width: 240, height: 160 });
    expect(shapeForTableType('rpg_round')).toEqual({ kind: 'circle', diameter: 150 });
    expect(shapeForTableType('booth_6top')).toEqual({ kind: 'rect', width: 200, height: 110 });
    expect(shapeForTableType('standard_4x4')).toEqual({ kind: 'rect', width: 160, height: 160 });
  });

  it('seats a booth on benches and everything else on chairs', () => {
    expect(seatKindForTableType('booth_6top')).toBe('bench');
    expect(seatKindForTableType('rpg_round')).toBe('chair');
  });

  it('builds a plan item from a table, keeping its id, name and status', () => {
    const table = {
      id: 'tbl-7',
      assetId: 'asset-7',
      name: 'Wargame Alpha',
      type: 'wargame_6x4',
      dimensions: '6ft x 4ft',
      capacity: 2,
      room: 'Mezzanine',
      status: 'in_play',
      condition: 'Good',
    } satisfies Table;
    const item = planItemFromTable(table, { x: 100, y: 100 }, []);
    expect(item).toMatchObject({ id: 'tbl-7', label: 'Wargame Alpha', status: 'in_play', category: 'wargame_6x4' });
  });
});

// --- transport --------------------------------------------------------------

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function stubFetch(impl: () => Promise<Response> | never): void {
  globalThis.fetch = (async () => impl()) as typeof fetch;
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('fetchVenueFloorPlan', () => {
  it('returns the plan and the token it was loaded at', async () => {
    stubFetch(async () => jsonResponse(200, { ...planToWire(venuePlan()), updatedAt: '2026-09-01T10:00:00Z', updatedBy: 'u1' }));
    const loaded = await fetchVenueFloorPlan('real-space-1');
    expect(loaded.plan.items).toHaveLength(3);
    expect(loaded.updatedAt).toBe('2026-09-01T10:00:00Z');
    expect(loaded.updatedBy).toBe('u1');
  });

  it('treats an empty stored plan as an empty room, not an error', async () => {
    stubFetch(async () => jsonResponse(200, { schemaVersion: 1, placements: [] }));
    const loaded = await fetchVenueFloorPlan('real-space-1');
    expect(loaded.plan.items).toEqual([]);
    expect(loaded.updatedAt).toBe('');
  });

  // A missing route, a CORS rejection and a dead network are the same opaque
  // failure in a browser. The client never claims to know which.
  it('reports every transport failure as unavailable, without claiming a cause', async () => {
    stubFetch(() => {
      throw new TypeError('Failed to fetch');
    });
    await expect(fetchVenueFloorPlan('real-space-1')).rejects.toBeInstanceOf(FloorPlanUnavailableError);
  });

  it('reports a non-2xx as unavailable', async () => {
    stubFetch(async () => jsonResponse(404, { error: 'nope' }));
    await expect(fetchVenueFloorPlan('real-space-1')).rejects.toBeInstanceOf(FloorPlanUnavailableError);
  });

  it('reports an unreadable body as unavailable', async () => {
    stubFetch(async () => new Response('<html>gateway</html>', { status: 200 }));
    await expect(fetchVenueFloorPlan('real-space-1')).rejects.toBeInstanceOf(FloorPlanUnavailableError);
  });
});

describe('saveVenueFloorPlan', () => {
  it('sends the plan with the token it was loaded at', async () => {
    let sent: RequestInit | undefined;
    globalThis.fetch = (async (_url: string, init?: RequestInit) => {
      sent = init;
      return jsonResponse(200, { ...planToWire(venuePlan()), updatedAt: '2026-09-01T11:00:00Z' });
    }) as unknown as typeof fetch;

    const saved = await saveVenueFloorPlan('real-space-1', venuePlan(), '2026-09-01T10:00:00Z');
    expect(sent?.method).toBe('PUT');
    const body = JSON.parse(String(sent?.body));
    expect(body.expectedUpdatedAt).toBe('2026-09-01T10:00:00Z');
    expect(body.placements).toHaveLength(3);
    expect(saved.updatedAt).toBe('2026-09-01T11:00:00Z');
  });

  it('sends an empty token when the venue had no saved plan', async () => {
    let sent: RequestInit | undefined;
    globalThis.fetch = (async (_url: string, init?: RequestInit) => {
      sent = init;
      return jsonResponse(200, { schemaVersion: 1, updatedAt: 'x' });
    }) as unknown as typeof fetch;
    await saveVenueFloorPlan('real-space-1', emptyPlan(), '');
    expect(JSON.parse(String(sent?.body)).expectedUpdatedAt).toBe('');
  });

  it('turns a 409 into a conflict the editor can offer a reload for', async () => {
    stubFetch(async () => jsonResponse(409, { error: { code: 'floor_plan_conflict' } }));
    await expect(saveVenueFloorPlan('real-space-1', venuePlan(), 'stale')).rejects.toBeInstanceOf(
      FloorPlanConflictError,
    );
  });

  it('reports anything else as unavailable', async () => {
    stubFetch(async () => jsonResponse(403, { error: 'forbidden' }));
    await expect(saveVenueFloorPlan('real-space-1', venuePlan(), '')).rejects.toBeInstanceOf(
      FloorPlanUnavailableError,
    );

    stubFetch(() => {
      throw new TypeError('Failed to fetch');
    });
    await expect(saveVenueFloorPlan('real-space-1', venuePlan(), '')).rejects.toBeInstanceOf(
      FloorPlanUnavailableError,
    );
  });
});
