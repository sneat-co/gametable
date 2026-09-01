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
import { FloorPlanUnreadableError } from './floor-plan-api.ts';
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
    const back = planFromWire({ ...planToWire(plan), updatedAt: 'x' });
    expect(back.ok).toBe(true);
    if (back.ok) expect(back.plan).toEqual(plan);
  });

  it('round-trips the room a table stands in', () => {
    const plan: Plan = {
      ...emptyPlan(VENUE_PLAN_WIDTH, VENUE_PLAN_HEIGHT),
      rooms: [{ id: 'mezz', name: 'Mezzanine' }],
      items: [
        createItemFromPreset('tbl-1', 'square', { x: 100, y: 100 }, {}, { label: 'T1' }),
      ].map((i) => ({ ...i, roomId: 'mezz' })),
    };
    const wire = planToWire(plan);
    expect(wire.placements?.[0].roomId).toBe('mezz');
    const back = planFromWire(wire);
    expect(back.ok).toBe(true);
    if (back.ok) expect(back.plan.items[0].roomId).toBe('mezz');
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
    const back = planFromWire(planToWire(plan));
    expect(back.ok).toBe(true);
    if (back.ok) expect(back.plan).toEqual(plan);
  });

  // The silent-substitution trap. Returning an empty plan here would show the
  // operator an empty room as though it were their layout, while the loader
  // still held the record's REAL updatedAt — so the first Save would carry a
  // matching token, the 409 could not fire, and a stored plan nobody saw would
  // be destroyed. Refusing is the whole point.
  it('REFUSES an unreadable payload rather than substituting an empty plan', () => {
    expect(planFromWire(null).ok).toBe(false);
    expect(planFromWire(undefined).ok).toBe(false);
    // A placement with no id cannot be parsed.
    expect(
      planFromWire({
        schemaVersion: 1,
        placements: [{ x: 0, y: 0, rotationDeg: 0, shape: { kind: 'rect', width: 10, height: 10 } } as never],
      }).ok,
    ).toBe(false);
  });

  it('refuses an outline kind it does not recognise instead of rewriting it', () => {
    const result = planFromWire({
      schemaVersion: 1,
      placements: [{ tableId: 'tbl-1', x: 0, y: 0, rotationDeg: 0, shape: { kind: 'hexagon' } as never }],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('hexagon');
  });

  it('refuses a rect or circle whose dimensions are missing', () => {
    const bad = (shape: unknown) =>
      planFromWire({ schemaVersion: 1, placements: [{ tableId: 't', x: 0, y: 0, rotationDeg: 0, shape } as never] });
    expect(bad({ kind: 'rect' }).ok).toBe(false);
    expect(bad({ kind: 'circle' }).ok).toBe(false);
    expect(bad(undefined).ok).toBe(false);
  });

  // A version this build does not know is exactly the case above: refuse.
  it('passes the STORED schema version through rather than assuming its own', () => {
    const result = planFromWire({ schemaVersion: 99, placements: [] });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('99');
  });

  it('reads an empty stored plan as an empty room', () => {
    const result = planFromWire({ schemaVersion: 1, placements: [] });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.plan.items).toEqual([]);
  });

  it('fills in the venue floor extent when the record does not carry one', () => {
    const result = planFromWire({ schemaVersion: 1, placements: [] });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.plan.width).toBe(VENUE_PLAN_WIDTH);
    expect(result.plan.height).toBe(VENUE_PLAN_HEIGHT);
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

  // Distinct from "unavailable" on purpose: the backend answered fine and there
  // IS stored layout data. Retrying will not help and saving must not happen.
  it('raises a DISTINCT error when the stored plan cannot be read', async () => {
    stubFetch(async () =>
      jsonResponse(200, {
        schemaVersion: 99,
        placements: [],
        updatedAt: '2026-09-01T10:00:00Z',
      }),
    );
    const failure = await fetchVenueFloorPlan('real-space-1').catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(FloorPlanUnreadableError);
    expect(failure).not.toBeInstanceOf(FloorPlanUnavailableError);
  });

  it('never hands back a substituted plan paired with a live token', async () => {
    stubFetch(async () =>
      jsonResponse(200, {
        schemaVersion: 1,
        updatedAt: '2026-09-01T10:00:00Z',
        placements: [{ tableId: 'tbl-1', x: 0, y: 0, rotationDeg: 0, shape: { kind: 'hexagon' } }],
      }),
    );
    // The only way to get a token is a successful read, so an unreadable record
    // cannot produce one at all.
    await expect(fetchVenueFloorPlan('real-space-1')).rejects.toBeInstanceOf(FloorPlanUnreadableError);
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

  it('reports an unreadable save response without claiming success', async () => {
    stubFetch(async () => new Response('<html>gateway</html>', { status: 200 }));
    await expect(saveVenueFloorPlan('real-space-1', venuePlan(), '')).rejects.toBeInstanceOf(
      FloorPlanUnavailableError,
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
