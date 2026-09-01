import { describe, it, expect } from 'vitest';
import {
  boundsOf,
  centerOnCentroid,
  clampToPlan,
  directionDegrees,
  distance,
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

  it('starts a circle at the top, so a single seat lands at 12 o’clock', () => {
    const [first] = outlinePoints({ kind: 'circle', diameter: 100 }, 8);
    near(first.x, 0, 1e-9);
    near(first.y, -50, 1e-9);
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
