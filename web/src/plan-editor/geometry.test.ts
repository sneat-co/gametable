import { describe, it, expect } from 'vitest';
import {
  COARSE_MOVE_STEP,
  DEFAULT_MOVE_STEP,
  DRAG_MOVE_THRESHOLD_PX,
  boundsOf,
  centerOnCentroid,
  clampItemOrigin,
  clampToPlan,
  directionDegrees,
  dragCandidate,
  gridCellCenter,
  hasPassedDragThreshold,
  rotatedShapeBounds,
  distance,
  allocateSeatsToEdges,
  layoutBenchesPerEdge,
  layoutSeats,
  normalizeDegrees,
  outlineEdges,
  outlinePoints,
  placementGrid,
  pointAtArcLength,
  polygonArea,
  polygonCentroid,
  polygonPerimeter,
  rotatePoint,
  rotationSteps,
  signedArea,
  snapRotation,
  snapToGrid,
  toItemCoords,
  toPlanCoords,
} from './geometry.ts';
import type { Point } from './model.ts';

const near = (actual: number, expected: number, tolerance = 1e-9) =>
  expect(Math.abs(actual - expected)).toBeLessThan(tolerance);

describe('outlinePoints', () => {
  it('centres a rectangle on the item origin', () => {
    expect(outlinePoints({ kind: 'rect', width: 200, height: 100 })).toEqual([
      { x: -100, y: -50 },
      { x: 100, y: -50 },
      { x: 100, y: 50 },
      { x: -100, y: 50 },
    ]);
  });

  it('approximates a circle with the requested number of segments', () => {
    const points = outlinePoints({ kind: 'circle', diameter: 100 }, 12);
    expect(points).toHaveLength(12);
    points.forEach((p) => near(Math.hypot(p.x, p.y), 50, 1e-9));
  });

  it('centres the first EDGE at 12 o’clock, which is where a lone seat goes', () => {
    // Seats sit at edge midpoints, so putting a VERTEX at 12 o'clock would
    // leave a one-seater half a segment off centre. The first edge straddles
    // the top instead.
    const points = outlinePoints({ kind: 'circle', diameter: 100 }, 8);
    const midpoint = { x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2 };
    near(midpoint.x, 0, 1e-9);
    expect(midpoint.y).toBeLessThan(0);
  });

  it('passes a custom polygon through unchanged', () => {
    const vertices: Point[] = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 5, y: 8 },
    ];
    expect(outlinePoints({ kind: 'polygon', vertices })).toEqual(vertices);
  });
});

describe('polygon measures', () => {
  const square: Point[] = [
    { x: -50, y: -50 },
    { x: 50, y: -50 },
    { x: 50, y: 50 },
    { x: -50, y: 50 },
  ];

  it('measures area and perimeter', () => {
    expect(polygonArea(square)).toBe(10000);
    expect(polygonPerimeter(square)).toBe(400);
  });

  it('signs the area by winding direction', () => {
    expect(Math.sign(signedArea(square))).toBe(-Math.sign(signedArea([...square].reverse())));
  });

  it('finds the centroid of an off-centre shape', () => {
    const centroid = polygonCentroid([
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ]);
    near(centroid.x, 50);
    near(centroid.y, 50);
  });

  it('falls back to the vertex average for a zero-area outline', () => {
    const centroid = polygonCentroid([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 20, y: 0 },
    ]);
    near(centroid.x, 10);
    near(centroid.y, 0);
    expect(Number.isNaN(centroid.x)).toBe(false);
  });

  it('measures distance between points', () => {
    expect(distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
  });

  it('finds the bounding box, and a safe one for no points', () => {
    expect(boundsOf(square)).toEqual({ minX: -50, minY: -50, maxX: 50, maxY: 50 });
    expect(boundsOf([])).toEqual({ minX: 0, minY: 0, maxX: 0, maxY: 0 });
  });

  it('recentres an outline on its own centroid', () => {
    const centred = centerOnCentroid([
      { x: 100, y: 100 },
      { x: 200, y: 100 },
      { x: 200, y: 200 },
      { x: 100, y: 200 },
    ]);
    const centroid = polygonCentroid(centred);
    near(centroid.x, 0);
    near(centroid.y, 0);
  });
});

describe('outlineEdges', () => {
  const square = outlinePoints({ kind: 'rect', width: 100, height: 100 });

  it('points every normal away from the shape', () => {
    const edges = outlineEdges(square);
    expect(edges).toHaveLength(4);
    edges.forEach((edge) => {
      const mid = { x: (edge.a.x + edge.b.x) / 2, y: (edge.a.y + edge.b.y) / 2 };
      // Stepping along the normal from the edge midpoint must move AWAY from
      // the centre, which is what makes seats sit outside the table.
      const stepped = { x: mid.x + edge.normal.x, y: mid.y + edge.normal.y };
      expect(Math.hypot(stepped.x, stepped.y)).toBeGreaterThan(Math.hypot(mid.x, mid.y));
      near(Math.hypot(edge.normal.x, edge.normal.y), 1, 1e-9);
    });
  });

  it('accumulates arc length along the outline', () => {
    const edges = outlineEdges(outlinePoints({ kind: 'rect', width: 200, height: 100 }));
    expect(edges.map((e) => e.startAt)).toEqual([0, 200, 300, 500]);
  });
});

describe('pointAtArcLength', () => {
  const edges = outlineEdges(outlinePoints({ kind: 'rect', width: 100, height: 100 }));

  it('walks the perimeter', () => {
    const at = pointAtArcLength(edges, 50);
    expect(at).not.toBeNull();
    near(at!.point.x, 0);
    near(at!.point.y, -50);
  });

  it('wraps past the perimeter and behind zero', () => {
    const wrapped = pointAtArcLength(edges, 450);
    const negative = pointAtArcLength(edges, -350);
    near(wrapped!.point.x, negative!.point.x, 1e-9);
    near(wrapped!.point.y, negative!.point.y, 1e-9);
  });

  it('returns null for an outline with no length', () => {
    expect(pointAtArcLength([], 10)).toBeNull();
  });
});

describe('layoutSeats', () => {
  it('puts four seats on the four edge midpoints of a square', () => {
    const outline = outlinePoints({ kind: 'rect', width: 100, height: 100 });
    const seats = layoutSeats(outline, 4, 'chair', { offset: 20, idPrefix: 't1-seat' });
    expect(seats).toHaveLength(4);
    const positions = seats.map((s) => [Math.round(s.x), Math.round(s.y)]);
    expect(positions).toEqual(
      expect.arrayContaining([
        [0, -70],
        [70, 0],
        [0, 70],
        [-70, 0],
      ]),
    );
    expect(seats.map((s) => s.id)).toEqual(['t1-seat-1', 't1-seat-2', 't1-seat-3', 't1-seat-4']);
  });

  // The regression that motivated allocating seats to EDGES rather than walking
  // one ruler around the perimeter. The old rule put ((i+0.5)/n)*P at 0.5*P for
  // a one-seater — exactly a corner of a square — and at 0.25*P and 0.75*P for
  // a two-seater, which is a chair on each of two opposite CORNERS.
  it('seats a one-seater square on an edge, never on a corner', () => {
    const outline = outlinePoints({ kind: 'rect', width: 100, height: 100 });
    const [seat] = layoutSeats(outline, 1, 'chair', { offset: 0 });
    const corners = outline.map((c) => Math.hypot(seat.x - c.x, seat.y - c.y));
    expect(Math.min(...corners)).toBeGreaterThan(1);
    // It lands on an edge midpoint: one coordinate centred, the other on a side.
    expect(Math.min(Math.abs(seat.x), Math.abs(seat.y))).toBeCloseTo(0, 9);
    expect(Math.max(Math.abs(seat.x), Math.abs(seat.y))).toBeCloseTo(50, 9);
  });

  it('seats a two-seater square on OPPOSITE edges, not opposite corners', () => {
    const outline = outlinePoints({ kind: 'rect', width: 100, height: 100 });
    const seats = layoutSeats(outline, 2, 'chair', { offset: 0 });
    expect(seats).toHaveLength(2);
    seats.forEach((seat) => {
      const corners = outline.map((c) => Math.hypot(seat.x - c.x, seat.y - c.y));
      expect(Math.min(...corners)).toBeGreaterThan(1);
    });
    // Opposite: the two anchors are a full table apart, and their normals face
    // in opposite directions.
    near(Math.hypot(seats[0].x - seats[1].x, seats[0].y - seats[1].y), 100, 1e-9);
    expect(Math.abs(seats[0].facingDeg - seats[1].facingDeg)).toBe(180);
  });

  it('seats a three-seater square on three different edges', () => {
    const seats = layoutSeats(outlinePoints({ kind: 'rect', width: 100, height: 100 }), 3, 'chair', { offset: 0 });
    expect(new Set(seats.map((s) => s.facingDeg)).size).toBe(3);
  });

  it('seats a one-seater round table at 12 o’clock', () => {
    const outline = outlinePoints({ kind: 'circle', diameter: 100 });
    const [seat] = layoutSeats(outline, 1, 'chair', { offset: 10 });
    near(seat.x, 0, 1e-9);
    expect(seat.y).toBeLessThan(-50);
    expect(seat.facingDeg).toBe(270);
  });

  it('gives long sides more seats than short ones, by arc length', () => {
    const outline = outlinePoints({ kind: 'rect', width: 200, height: 100 });
    const seats = layoutSeats(outline, 6, 'chair', { offset: 0 });
    const onTop = seats.filter((s) => Math.round(s.y) === -50).length;
    const onBottom = seats.filter((s) => Math.round(s.y) === 50).length;
    const onSides = seats.filter((s) => Math.abs(Math.round(s.x)) === 100).length;
    expect(onTop).toBe(2);
    expect(onBottom).toBe(2);
    expect(onSides).toBe(2);
  });

  it('faces every seat along the outward normal of its edge', () => {
    const outline = outlinePoints({ kind: 'rect', width: 100, height: 100 });
    const seats = layoutSeats(outline, 4, 'chair', { offset: 10 });
    const top = seats.find((s) => Math.round(s.y) === -60);
    expect(top?.facingDeg).toBe(270);
  });

  it('spaces seats evenly around a round table', () => {
    const outline = outlinePoints({ kind: 'circle', diameter: 100 }, 360);
    const seats = layoutSeats(outline, 6, 'chair', { offset: 0 });
    expect(seats).toHaveLength(6);
    seats.forEach((s) => near(Math.hypot(s.x, s.y), 50, 0.5));
  });

  it('returns nothing for zero, negative or fractional-to-zero counts', () => {
    const outline = outlinePoints({ kind: 'rect', width: 100, height: 100 });
    expect(layoutSeats(outline, 0)).toEqual([]);
    expect(layoutSeats(outline, -3)).toEqual([]);
    expect(layoutSeats(outline, 0.4)).toEqual([]);
  });

  it('returns nothing for an outline with no perimeter', () => {
    expect(layoutSeats([{ x: 0, y: 0 }], 4)).toEqual([]);
  });

  it('keeps a bench inside the edge it sits on and gives it a length', () => {
    const outline = outlinePoints({ kind: 'rect', width: 200, height: 60 });
    const seats = layoutSeats(outline, 4, 'bench', { offset: 0, benchLength: 80 });
    seats.forEach((seat) => {
      expect(seat.kind).toBe('bench');
      expect(seat.length).toBeGreaterThan(0);
      expect(seat.length).toBeLessThanOrEqual(200);
    });
    // A bench on a 60-unit short edge cannot be 80 long.
    const onSide = seats.find((s) => Math.abs(Math.round(s.x)) === 100);
    if (onSide) expect(onSide.length).toBeLessThanOrEqual(60);
  });
});

describe('layoutBenchesPerEdge', () => {
  it('puts one bench on each requested edge, spanning it', () => {
    const outline = outlinePoints({ kind: 'rect', width: 200, height: 100 });
    const seats = layoutBenchesPerEdge(outline, { edgeIndices: [0, 2], offset: 0, idPrefix: 'b' });
    expect(seats).toHaveLength(2);
    expect(seats.map((s) => s.length)).toEqual([200, 200]);
    expect(seats.map((s) => s.id)).toEqual(['b-1', 'b-2']);
    expect(seats.map((s) => Math.round(s.y))).toEqual([-50, 50]);
  });

  it('defaults to every edge', () => {
    const outline = outlinePoints({ kind: 'rect', width: 100, height: 100 });
    expect(layoutBenchesPerEdge(outline)).toHaveLength(4);
  });
});

describe('rotation and coordinates', () => {
  it('rotates clockwise in a y-down space', () => {
    const rotated = rotatePoint({ x: 10, y: 0 }, 90);
    near(rotated.x, 0, 1e-9);
    near(rotated.y, 10, 1e-9);
  });

  it('round-trips item coords through plan coords', () => {
    const item = { x: 300, y: 200, rotationDeg: 45 };
    const local = { x: 12, y: -34 };
    const back = toItemCoords(toPlanCoords(local, item), item);
    near(back.x, local.x, 1e-9);
    near(back.y, local.y, 1e-9);
  });

  it('normalises degrees into [0, 360)', () => {
    expect(normalizeDegrees(-90)).toBe(270);
    expect(normalizeDegrees(450)).toBe(90);
    expect(normalizeDegrees(360)).toBe(0);
  });

  it('reads a direction off a vector', () => {
    expect(directionDegrees({ x: 1, y: 0 })).toBe(0);
    expect(directionDegrees({ x: 0, y: 1 })).toBe(90);
    expect(directionDegrees({ x: 0, y: -1 })).toBe(270);
  });

  it('offers exactly 24 rotation steps of 15 degrees', () => {
    const steps = rotationSteps();
    expect(steps).toHaveLength(24);
    expect(steps[1]).toBe(15);
    expect(steps.at(-1)).toBe(345);
  });

  it('snaps a free angle onto the nearest step', () => {
    expect(snapRotation(7)).toBe(0);
    expect(snapRotation(8)).toBe(15);
    expect(snapRotation(-10)).toBe(345);
    expect(snapRotation(359)).toBe(0);
  });

  it('snaps a coordinate onto a grid, and leaves it alone for a zero step', () => {
    expect(snapToGrid(37, 10)).toBe(40);
    expect(snapToGrid(37, 0)).toBe(37);
  });
});

describe('placementGrid', () => {
  it('returns cell centres across the whole floor', () => {
    const cells = placementGrid(400, 200, 4, 2);
    expect(cells).toHaveLength(8);
    expect(cells[0]).toEqual({ col: 0, row: 0, x: 50, y: 50 });
    expect(cells.at(-1)).toEqual({ col: 3, row: 1, x: 350, y: 150 });
  });

  it('returns nothing for a degenerate grid', () => {
    expect(placementGrid(400, 200, 0, 4)).toEqual([]);
    expect(placementGrid(400, 200, 4, 0)).toEqual([]);
  });
});

describe('clampToPlan', () => {
  it('keeps a point inside the floor', () => {
    expect(clampToPlan({ x: -10, y: 900 }, 1200, 800)).toEqual({ x: 0, y: 800 });
    expect(clampToPlan({ x: 600, y: 400 }, 1200, 800)).toEqual({ x: 600, y: 400 });
  });
});

describe('gridCellCenter', () => {
  it('agrees with placementGrid, cell for cell', () => {
    for (const cell of placementGrid(400, 200, 4, 2)) {
      expect(gridCellCenter(400, 200, 4, 2, cell.col, cell.row)).toEqual({ x: cell.x, y: cell.y });
    }
  });

  it('refuses a reference that names no cell', () => {
    expect(gridCellCenter(400, 200, 4, 2, 4, 0)).toBeNull();
    expect(gridCellCenter(400, 200, 4, 2, 0, 2)).toBeNull();
    expect(gridCellCenter(400, 200, 4, 2, -1, 0)).toBeNull();
    expect(gridCellCenter(400, 200, 4, 2, 1.5, 0)).toBeNull();
    expect(gridCellCenter(400, 200, 0, 2, 0, 0)).toBeNull();
  });

  it('refuses a grid that is not made of numbers', () => {
    // `NaN <= 0` is false, so a bare range check lets NaN through, and every
    // downstream comparison is false for NaN too — it would be stored as a
    // position. The grid size comes from caller-supplied view options.
    expect(gridCellCenter(400, 200, NaN, 2, 0, 0)).toBeNull();
    expect(gridCellCenter(400, 200, 4, NaN, 0, 0)).toBeNull();
    expect(gridCellCenter(NaN, 200, 4, 2, 0, 0)).toBeNull();
    expect(gridCellCenter(400, Infinity, 4, 2, 0, 0)).toBeNull();
    expect(gridCellCenter(400, 200, 2.5, 2, 0, 0)).toBeNull();
  });
});

describe('rotatedShapeBounds', () => {
  it('is the outline itself when nothing is turned', () => {
    expect(rotatedShapeBounds({ kind: 'rect', width: 240, height: 160 }, 0)).toEqual({
      minX: -120,
      minY: -80,
      maxX: 120,
      maxY: 80,
    });
  });

  it('grows as a rectangle turns — the whole reason the clamp needs it', () => {
    const turned = rotatedShapeBounds({ kind: 'rect', width: 240, height: 160 }, 45);
    // Half-diagonal of the projection: (240 + 160) / 2 / sqrt(2).
    near(turned.maxX, (240 + 160) / 2 / Math.SQRT2, 1e-9);
    near(turned.maxY, (240 + 160) / 2 / Math.SQRT2, 1e-9);
    expect(turned.maxX).toBeGreaterThan(120);
  });

  it('barely moves for a circle, whichever way it is turned', () => {
    // A circle is drawn as a 48-gon, so its box breathes by the sagitta of one
    // segment as it turns — well under a plan unit on a 150-unit table, and far
    // below anything the 10-unit move step could express.
    const upright = rotatedShapeBounds({ kind: 'circle', diameter: 150 }, 0);
    const turned = rotatedShapeBounds({ kind: 'circle', diameter: 150 }, 37);
    near(turned.maxX, upright.maxX, 0.1);
    near(turned.maxY, upright.maxY, 0.1);
  });
});

describe('clampItemOrigin', () => {
  const square120 = rotatedShapeBounds({ kind: 'rect', width: 120, height: 120 }, 0);

  it('leaves an origin that already fits alone', () => {
    expect(clampItemOrigin({ x: 400, y: 300 }, square120, 1000, 600)).toEqual({ x: 400, y: 300 });
  });

  it('stops the EDGE at the wall, not the origin', () => {
    expect(clampItemOrigin({ x: -50, y: 900 }, square120, 1000, 600)).toEqual({ x: 60, y: 540 });
    expect(clampItemOrigin({ x: 5000, y: -5000 }, square120, 1000, 600)).toEqual({ x: 940, y: 60 });
  });

  it('centres an outline that cannot fit at all', () => {
    expect(clampItemOrigin({ x: -900, y: 900 }, square120, 100, 100)).toEqual({ x: 50, y: 50 });
  });

  it('never passes a non-number through to a stored position', () => {
    // Every branch of a naive clamp returns NaN for a NaN input: Math.min and
    // Math.max propagate it, and so does the `lo > hi` oversized-item test.
    // This is the last thing between a bad number and the record.
    for (const value of [NaN, Infinity, -Infinity]) {
      const clamped = clampItemOrigin({ x: value, y: value }, square120, 1000, 600);
      expect(Number.isFinite(clamped.x), String(value)).toBe(true);
      expect(Number.isFinite(clamped.y), String(value)).toBe(true);
    }
    const badBounds = { minX: NaN, minY: 0, maxX: NaN, maxY: 0 };
    const out = clampItemOrigin({ x: 400, y: 300 }, badBounds, 1000, 600);
    expect(Number.isFinite(out.x)).toBe(true);
    expect(Number.isFinite(out.y)).toBe(true);
  });

  it('uses the turned outline, so a 45-degree table stops further out', () => {
    const turned = rotatedShapeBounds({ kind: 'rect', width: 240, height: 160 }, 45);
    const upright = rotatedShapeBounds({ kind: 'rect', width: 240, height: 160 }, 0);
    const atWall = clampItemOrigin({ x: -1000, y: 0 }, turned, 1000, 600);
    const uprightAtWall = clampItemOrigin({ x: -1000, y: 0 }, upright, 1000, 600);
    expect(atWall.x).toBeGreaterThan(uprightAtWall.x);
  });
});

describe('hasPassedDragThreshold', () => {
  it('treats a still pointer, and a wobbling one, as a click', () => {
    expect(hasPassedDragThreshold(0, 0)).toBe(false);
    expect(hasPassedDragThreshold(2, 2)).toBe(false);
    expect(hasPassedDragThreshold(-3, 1)).toBe(false);
  });

  it('becomes a drag at the threshold, in any direction', () => {
    expect(hasPassedDragThreshold(DRAG_MOVE_THRESHOLD_PX, 0)).toBe(true);
    expect(hasPassedDragThreshold(0, -DRAG_MOVE_THRESHOLD_PX)).toBe(true);
    expect(hasPassedDragThreshold(-10, 10)).toBe(true);
  });

  it('takes a threshold from the caller', () => {
    expect(hasPassedDragThreshold(6, 0, 20)).toBe(false);
    expect(hasPassedDragThreshold(21, 0, 20)).toBe(true);
  });
});

describe('dragCandidate', () => {
  const grabbedOffCentre = {
    itemStart: { x: 300, y: 200 },
    // The pointer went down 40 units right and 30 down of the item origin.
    pointerStart: { x: 340, y: 230 },
  };

  it('keeps the grab offset — the table does not jump under the cursor', () => {
    const moved = dragCandidate({ ...grabbedOffCentre, pointerNow: { x: 440, y: 330 }, step: 0 });
    expect(moved).toEqual({ x: 400, y: 300 });
  });

  it('snaps the resulting position, so two tables dragged nearby line up', () => {
    const a = dragCandidate({ ...grabbedOffCentre, pointerNow: { x: 443, y: 333 }, step: DEFAULT_MOVE_STEP });
    const b = dragCandidate({ ...grabbedOffCentre, pointerNow: { x: 437, y: 327 }, step: DEFAULT_MOVE_STEP });
    expect(a).toEqual({ x: 400, y: 300 });
    expect(b).toEqual(a);
  });

  it('defaults to the move step the keyboard uses', () => {
    expect(dragCandidate({ ...grabbedOffCentre, pointerNow: { x: 443, y: 333 } })).toEqual(
      dragCandidate({ ...grabbedOffCentre, pointerNow: { x: 443, y: 333 }, step: DEFAULT_MOVE_STEP }),
    );
  });

  it('leaves the position free when the step is off', () => {
    expect(dragCandidate({ ...grabbedOffCentre, pointerNow: { x: 443, y: 333 }, step: -1 })).toEqual({
      x: 403,
      y: 303,
    });
  });

  it('offers a coarse step that is a multiple of the fine one', () => {
    expect(COARSE_MOVE_STEP % DEFAULT_MOVE_STEP).toBe(0);
    expect(COARSE_MOVE_STEP).toBeGreaterThan(DEFAULT_MOVE_STEP);
  });
});

describe('allocateSeatsToEdges', () => {
  const square = () => outlineEdges(outlinePoints({ kind: 'rect', width: 100, height: 100 }));
  const wideRect = () => outlineEdges(outlinePoints({ kind: 'rect', width: 200, height: 100 }));

  it('gives each edge its proportional share when it divides evenly', () => {
    expect(allocateSeatsToEdges(square(), 4)).toEqual([1, 1, 1, 1]);
    expect(allocateSeatsToEdges(wideRect(), 6)).toEqual([2, 1, 2, 1]);
    expect(allocateSeatsToEdges(square(), 8)).toEqual([2, 2, 2, 2]);
  });

  // Taking the first N of a tie would cluster two chairs on adjacent sides of a
  // square; spreading them through the tied group puts them opposite.
  it('spreads a tie around the outline instead of clustering it', () => {
    expect(allocateSeatsToEdges(square(), 1)).toEqual([1, 0, 0, 0]);
    expect(allocateSeatsToEdges(square(), 2)).toEqual([1, 0, 1, 0]);
    expect(allocateSeatsToEdges(square(), 3)).toEqual([1, 1, 1, 0]);
  });

  it('hands leftovers out by largest remainder', () => {
    // 200/100/200/100 and five seats: exact shares are 1.67/0.83/1.67/0.83, so
    // the long sides take a whole seat each and the three left over go to the
    // biggest fractions — which are the SHORT sides' 0.83, ahead of the long
    // sides' 0.67. Every side ends up seated.
    expect(allocateSeatsToEdges(wideRect(), 5)).toEqual([2, 1, 1, 1]);
  });

  it('always allocates exactly the number of seats asked for', () => {
    for (let n = 0; n <= 40; n += 1) {
      const total = allocateSeatsToEdges(wideRect(), n).reduce((a, b) => a + b, 0);
      expect(total).toBe(n);
    }
  });

  it('never allocates a seat to a zero-length edge', () => {
    const degenerate = outlineEdges([
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 50, y: 80 },
    ]);
    const counts = allocateSeatsToEdges(degenerate, 6);
    degenerate.forEach((edge, i) => {
      if (edge.length === 0) expect(counts[i]).toBe(0);
    });
    expect(counts.reduce((a, b) => a + b, 0)).toBe(6);
  });

  it('handles a degenerate request', () => {
    expect(allocateSeatsToEdges(square(), 0)).toEqual([0, 0, 0, 0]);
    expect(allocateSeatsToEdges([], 4)).toEqual([]);
  });
});
