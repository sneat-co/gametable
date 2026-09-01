// A read-only floor plan drawn from the tables this browser holds locally.
//
// The editor's save path needs a backend that is not deployed yet, but the
// renderer does not: a venue's table list already says how many tables there
// are, what shape each one is and how many seats it has, and laying that out is
// strictly more useful than the card grid alone. So the operator console gets
// the picture today, honestly labelled as browser-local, and the same renderer
// draws the real stored plan the moment the routes are live.
//
// The labelling is the point. This data lives in `localStorage` under
// `venue-registry.ts`; it is not on any server, it is not shared with a
// colleague, and it is not what the floor plan editor saves. Showing it
// unlabelled next to a real editor would invite exactly the wrong conclusion.

import type { Table } from '../data.ts';
import {
  emptyPlan,
  layoutBenchesPerEdge,
  layoutSeats,
  outlinePoints,
  renderPlanSvg,
  type Plan,
  type PlanItem,
} from '../plan-editor/index.ts';
import {
  VENUE_PLAN_HEIGHT,
  VENUE_PLAN_WIDTH,
  planItemFromTable,
  seatKindForTableType,
  shapeForTableType,
} from '../api/floor-plan-api.ts';

/** The label on any view of browser-local table data. Used verbatim. */
export const DEMO_DATA_LABEL = 'Demo data (this browser only — not saved to your venue)';

export interface PreviewLayoutOptions {
  columns?: number;
  width?: number;
  height?: number;
}

/**
 * Lays the local tables out on a plain grid so they can be drawn.
 *
 * This is a PRESENTATION arrangement and nothing more — it is never saved, and
 * it makes no claim about where the tables really stand in the room. That is
 * what the editor is for.
 */
export function planFromLocalTables(tables: Table[], options: PreviewLayoutOptions = {}): Plan {
  const width = options.width ?? VENUE_PLAN_WIDTH;
  const height = options.height ?? VENUE_PLAN_HEIGHT;
  const plan = emptyPlan(width, height);
  if (tables.length === 0) return plan;

  const columns = options.columns ?? Math.min(4, Math.max(1, Math.ceil(Math.sqrt(tables.length))));
  const rows = Math.max(1, Math.ceil(tables.length / columns));
  const cellWidth = width / columns;
  const cellHeight = height / rows;

  const items: PlanItem[] = tables.map((table, index) => {
    const col = index % columns;
    const row = Math.floor(index / columns);
    const position = { x: cellWidth * (col + 0.5), y: cellHeight * (row + 0.5) };
    return planItemFromTable(table, position, seatsForTable(table));
  });

  return { ...plan, items };
}

/** Seats laid out from the table's own capacity, so the picture states a fact. */
function seatsForTable(table: Table): PlanItem['seats'] {
  const shape = shapeForTableType(table.type);
  const outline = outlinePoints(shape);
  const kind = seatKindForTableType(table.type);
  const capacity = Math.max(0, Math.floor(table.capacity));

  if (kind === 'bench') {
    // A booth's seating runs along its two long sides, whatever its cover count.
    return layoutBenchesPerEdge(outline, { edgeIndices: [0, 2], idPrefix: `${table.id}-seat` });
  }
  return layoutSeats(outline, capacity, 'chair', { idPrefix: `${table.id}-seat` });
}

/**
 * The Tables-tab panel: the drawn plan, its honest label, and the way through
 * to the editor that does write to the backend.
 */
export function renderLocalFloorPlanPreviewHtml(tables: Table[], venueSlug: string): string {
  const svg = renderPlanSvg(planFromLocalTables(tables), {
    title: `Preview layout of ${tables.length} ${tables.length === 1 ? 'table' : 'tables'}`,
  });
  const empty =
    tables.length === 0
      ? '<p class="floor-plan-preview-empty">No tables yet — add one above, or open the floor plan editor.</p>'
      : '';

  return `
    <section class="floor-plan-preview">
      <div class="floor-plan-preview-head">
        <h3>Floor plan</h3>
        <a class="btn btn-secondary btn-sm" href="/manage/venue/${encodeURIComponent(venueSlug)}/floor-plan">
          📐 Open floor plan editor
        </a>
      </div>
      <p class="floor-plan-preview-label" data-floor-plan-label>${DEMO_DATA_LABEL}</p>
      ${empty}
      <div class="floor-plan-preview-canvas">${svg}</div>
    </section>
  `;
}
