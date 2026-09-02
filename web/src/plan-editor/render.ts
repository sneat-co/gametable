// String-returning SVG renderer for a plan.
//
// Same contract as `components/illustrations.ts#tableDiagram`: in goes data,
// out comes a string of SVG. No DOM node is ever constructed here, which is
// what lets the renderer be asserted directly in the default node test
// environment — no jsdom, no new devDependency, no lockfile churn.
//
// Rotation happens EXACTLY ONCE, on the item group. The outline and every seat
// are drawn in item-local coordinates, so seats follow their table around for
// free and no rotated coordinate is ever persisted.
//
// Colour comes only from CSS custom properties. There is not one literal hex
// in this file: `/manage` runs the light theme while the operator console
// carries inline dark styles, and hardcoding either one would break the other.

import { outlinePoints, placementGrid, type GridCell } from './geometry.ts';
import type { Plan, PlanItem, Point, Seat } from './model.ts';

export const SEAT_RADIUS = 9;
export const BENCH_THICKNESS = 12;

export interface RenderPlanOptions {
  /** Accessible name for the whole figure. Omit to render it decorative. */
  title?: string;
  /** The item drawn as selected, if any. */
  selectedItemId?: string;
  /**
   * Makes each item focusable and activatable, with `data-plan-item` for the
   * host to bind to. Off by default: read-only renders stay out of tab order.
   */
  interactive?: boolean;
  /** Accessible name per item. Defaults to label + seat count + status. */
  itemLabel?: (item: PlanItem) => string;
  /** Draws the placement grid behind the items. */
  grid?: { cols: number; rows: number };
  /**
   * Extra classes on the root `<svg>`.
   *
   * CALLER-TRUSTED and interpolated verbatim — unlike every label and status,
   * which are escaped. It is a developer-supplied constant by design; never
   * pass user or record content through it.
   */
  className?: string;
  /** Plan units of breathing room around the floor extent. */
  padding?: number;
}

/** The whole floor: room outline, optional placement grid, then every item. */
export function renderPlanSvg(plan: Plan, options: RenderPlanOptions = {}): string {
  const padding = options.padding ?? 20;
  const viewBox = `${-padding} ${-padding} ${plan.width + padding * 2} ${plan.height + padding * 2}`;
  const a11y = options.title
    ? `role="img" aria-label="${escapeAttribute(options.title)}"`
    : 'aria-hidden="true" focusable="false"';
  // `is-interactive` lets the stylesheet promise a gesture only where one
  // exists. The placement grid is drawn on a read-only render too, and a hand
  // cursor over a cell that cannot be clicked is a small lie the CSS would
  // otherwise have no way to avoid telling.
  const classes = ['plan-svg', options.interactive ? 'is-interactive' : '', options.className]
    .filter(Boolean)
    .join(' ');

  const grid = options.grid ? renderPlacementGrid(plan, options.grid.cols, options.grid.rows) : '';
  const items = plan.items.map((item) => renderItem(item, options)).join('');

  return [
    `<svg class="${classes}" viewBox="${viewBox}" preserveAspectRatio="xMidYMid meet" ${a11y}>`,
    `<rect class="plan-floor" x="0" y="0" width="${round(plan.width)}" height="${round(plan.height)}"`,
    ` fill="var(--plan-floor-fill)" stroke="var(--plan-floor-stroke)" stroke-width="2"/>`,
    grid,
    items,
    '</svg>',
  ].join('');
}

/** The placement grid: one click sends the selected item to a cell centre. */
export function renderPlacementGrid(plan: Plan, cols: number, rows: number): string {
  const cells = placementGrid(plan.width, plan.height, cols, rows);
  if (cells.length === 0) return '';
  const cw = plan.width / cols;
  const ch = plan.height / rows;
  return `<g class="plan-grid" aria-hidden="true">${cells.map((c) => renderGridCell(c, cw, ch)).join('')}</g>`;
}

function renderGridCell(cell: GridCell, cw: number, ch: number): string {
  return (
    `<rect class="plan-grid-cell" data-plan-cell="${planCellRef(cell.col, cell.row)}"` +
    ` x="${round(cell.x - cw / 2)}" y="${round(cell.y - ch / 2)}"` +
    ` width="${round(cw)}" height="${round(ch)}"` +
    ' fill="var(--plan-grid-fill)" stroke="var(--plan-grid-stroke)" stroke-width="1"/>'
  );
}

/**
 * The `data-plan-cell` value for a grid cell, and its parser.
 *
 * They live next to each other on purpose: the format is an internal contract
 * between the renderer and whatever binds to the markup, and a writer and a
 * reader of the same string that sit in different files drift apart.
 */
export function planCellRef(col: number, row: number): string {
  return `${col},${row}`;
}

/**
 * Matched before `Number` is allowed anywhere near the value, because `Number`
 * is far more generous than this format is: `Number('')` is 0, so `","` would
 * parse as cell (0, 0), and `Number('0x2')` is 2, so `"0x2,0"` would parse as
 * cell (2, 0). Both would move a table somewhere nobody clicked.
 */
const PLAN_CELL_REF = /^\d+,\d+$/;

export function parsePlanCellRef(value: string | null | undefined): { col: number; row: number } | null {
  if (!value || !PLAN_CELL_REF.test(value)) return null;
  const [col, row] = value.split(',').map(Number);
  if (!Number.isSafeInteger(col) || !Number.isSafeInteger(row)) return null;
  return { col, row };
}

/**
 * The one transform an item group carries: translate to its origin, then turn.
 *
 * Exported because a drag updates this attribute on the live node between
 * renders — moving a table must not go through an `innerHTML` swap of the whole
 * editor — and the value it writes has to be the same value the next render
 * produces, or the item would jump on the first re-render after a drag.
 */
export function itemTransform(x: number, y: number, rotationDeg: number): string {
  return `translate(${round(x)} ${round(y)}) rotate(${round(rotationDeg)})`;
}

/**
 * One item: a single translate+rotate group holding its outline, its seats and
 * its counter-rotated label. Focusable and named when the render is interactive.
 */
export function renderItem(item: PlanItem, options: RenderPlanOptions = {}): string {
  const selected = options.selectedItemId === item.id;
  const label = (options.itemLabel ?? defaultItemLabel)(item);

  const groupAttrs = [
    `class="plan-item${selected ? ' is-selected' : ''}"`,
    `data-plan-item="${escapeAttribute(item.id)}"`,
    item.status ? `data-plan-status="${escapeAttribute(item.status)}"` : '',
    `transform="${itemTransform(item.x, item.y, item.rotationDeg)}"`,
    options.interactive
      ? `tabindex="0" role="button" aria-label="${escapeAttribute(label)}"${selected ? ' aria-current="true"' : ''}`
      : `role="img" aria-label="${escapeAttribute(label)}"`,
  ]
    .filter(Boolean)
    .join(' ');

  const seats = item.seats.map((seat) => renderSeat(seat)).join('');

  return (
    `<g ${groupAttrs}>` +
    renderOutline(item, selected) +
    seats +
    renderItemLabel(item) +
    '</g>'
  );
}

function renderOutline(item: PlanItem, selected: boolean): string {
  const stroke = selected ? 'var(--plan-item-stroke-selected)' : 'var(--plan-item-stroke)';
  const common = `class="plan-item-surface" fill="var(--plan-item-fill)" stroke="${stroke}" stroke-width="${selected ? 3 : 2}"`;

  if (item.shape.kind === 'circle') {
    return `<circle ${common} cx="0" cy="0" r="${round(item.shape.diameter / 2)}"/>`;
  }
  const points = outlinePoints(item.shape)
    .map((p) => `${round(p.x)},${round(p.y)}`)
    .join(' ');
  return `<polygon ${common} points="${points}"/>`;
}

function renderSeat(seat: Seat): string {
  if (seat.kind === 'bench') {
    const length = seat.length ?? SEAT_RADIUS * 4;
    return (
      '<rect class="plan-seat plan-seat-bench" fill="var(--plan-seat-fill)"' +
      ' stroke="var(--plan-seat-stroke)" stroke-width="1" rx="3"' +
      ` x="${round(-BENCH_THICKNESS / 2)}" y="${round(-length / 2)}"` +
      ` width="${BENCH_THICKNESS}" height="${round(length)}"` +
      ` transform="translate(${round(seat.x)} ${round(seat.y)}) rotate(${round(seat.facingDeg)})"/>`
    );
  }
  return (
    '<circle class="plan-seat plan-seat-chair" fill="var(--plan-seat-fill)"' +
    ' stroke="var(--plan-seat-stroke)" stroke-width="1"' +
    ` cx="${round(seat.x)}" cy="${round(seat.y)}" r="${SEAT_RADIUS}"/>`
  );
}

/** The label rides the item but stays upright — counter-rotated, never mirrored. */
function renderItemLabel(item: PlanItem): string {
  if (!item.label) return '';
  return (
    `<g transform="rotate(${round(-item.rotationDeg)})">` +
    '<text class="plan-item-label" x="0" y="0" text-anchor="middle" dominant-baseline="middle"' +
    ' fill="var(--plan-item-label)" font-size="16" aria-hidden="true">' +
    escapeText(item.label) +
    '</text></g>'
  );
}

/** "Table 4, round, 6 chairs, available" — read out by a screen reader as-is. */
export function defaultItemLabel(item: PlanItem): string {
  const parts: string[] = [item.label || item.id];
  parts.push(shapeWord(item));
  const chairs = item.seats.filter((s) => s.kind === 'chair').length;
  const benches = item.seats.filter((s) => s.kind === 'bench').length;
  if (chairs > 0) parts.push(`${chairs} ${chairs === 1 ? 'chair' : 'chairs'}`);
  if (benches > 0) parts.push(`${benches} ${benches === 1 ? 'bench' : 'benches'}`);
  if (chairs === 0 && benches === 0) parts.push('no seats');
  if (item.status) parts.push(item.status);
  return parts.join(', ');
}

function shapeWord(item: PlanItem): string {
  switch (item.shape.kind) {
    case 'circle':
      return 'round';
    case 'rect':
      return item.shape.width === item.shape.height ? 'square' : 'rectangular';
    case 'polygon':
      return `custom ${item.shape.vertices.length}-sided`;
  }
}

/**
 * The in-progress custom outline: the vertices clicked so far, drawn as an
 * open path with numbered handles so the operator can see the order they went
 * in and which one "remove last point" will take back.
 */
export function renderVertexDraft(vertices: Point[]): string {
  if (vertices.length === 0) return '';
  const path = vertices.map((p, i) => `${i === 0 ? 'M' : 'L'}${round(p.x)} ${round(p.y)}`).join(' ');
  const handles = vertices
    .map(
      (p, i) =>
        `<circle class="plan-vertex" cx="${round(p.x)}" cy="${round(p.y)}" r="6"` +
        ` fill="var(--plan-vertex-fill)" stroke="var(--plan-vertex-stroke)" stroke-width="2"` +
        ` data-plan-vertex="${i}"/>`,
    )
    .join('');
  const closing = vertices.length > 2 ? ' Z' : '';
  return (
    '<g class="plan-vertex-draft" aria-hidden="true">' +
    `<path d="${path}${closing}" fill="var(--plan-draft-fill)" stroke="var(--plan-draft-stroke)"` +
    ' stroke-width="2" stroke-dasharray="6 4"/>' +
    handles +
    '</g>'
  );
}

export function round(n: number): number {
  return Math.round(n * 100) / 100;
}

export function escapeAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function escapeText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
