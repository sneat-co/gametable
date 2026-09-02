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
  escapeText,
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
      ${previewHeadHtml(venueSlug)}
      <p class="floor-plan-preview-label" data-floor-plan-label>${DEMO_DATA_LABEL}</p>
      ${empty}
      <div class="floor-plan-preview-canvas">${svg}</div>
    </section>
  `;
}

/** The label on a plan that came back from the venue's own Space record. */
export const STORED_PLAN_LABEL = 'Saved floor plan — the layout stored on this venue’s Space';

/** What the panel says when a venue is registered but has never saved a layout. */
export const STORED_PLAN_EMPTY_MESSAGE =
  'No layout saved for this venue yet. Open the editor to place your tables where they really stand.';

export interface StoredPlanMeta {
  /** ISO timestamp the record carries. Empty when it has never been written. */
  updatedAt?: string;
}

/**
 * The same panel, drawn from the plan the BACKEND holds.
 *
 * This replaces the browser-local preview outright whenever the read succeeds,
 * including when the stored plan turns out to be empty. That is the honest
 * ordering: once this browser can see the venue's real record, showing demo
 * furniture in its place would be strictly less true than showing an empty room
 * and saying so. `REQ: single-writer-layout` is why the two are never mixed —
 * the editor is the only writer, and a panel that blended a shared record with
 * a per-browser list would be showing a layout that exists nowhere.
 */
export function renderStoredFloorPlanHtml(plan: Plan, venueSlug: string, meta: StoredPlanMeta = {}): string {
  const count = plan.items.length;
  const svg = renderPlanSvg(plan, {
    title: `Saved layout of ${count} ${count === 1 ? 'table' : 'tables'}`,
  });
  const empty = count === 0 ? `<p class="floor-plan-preview-empty">${STORED_PLAN_EMPTY_MESSAGE}</p>` : '';
  const saved = meta.updatedAt ? ` (last saved ${escapeText(formatSavedAt(meta.updatedAt))})` : '';

  return `
    <section class="floor-plan-preview is-stored">
      ${previewHeadHtml(venueSlug)}
      <p class="floor-plan-preview-label is-stored" data-floor-plan-label>${STORED_PLAN_LABEL}${saved}</p>
      ${empty}
      <div class="floor-plan-preview-canvas">${svg}</div>
    </section>
  `;
}

/**
 * The venue HAS a stored plan and this build cannot read it.
 *
 * Shown ABOVE the browser-local preview rather than instead of it, because both
 * facts are true at once and the operator needs both: the tables in the picture
 * are this browser's, and there is a real record behind it that this build is
 * refusing to guess at. The recovery is a deploy, not a retry.
 */
export function renderUnreadablePlanNoticeHtml(detail: string): string {
  return (
    '<p class="floor-plan-preview-label is-unreadable" data-floor-plan-unreadable>' +
    'This venue has a saved floor plan that this build cannot read, so the picture below is ' +
    `this browser’s table list instead. (${escapeText(detail)})</p>`
  );
}

/**
 * The record's `updatedAt` as something an operator reads rather than parses.
 *
 * Falls back to the raw value when it is not a timestamp this runtime
 * understands: showing the record's own string is honest, and inventing a date
 * for an unparseable one is not. Still escaped by the caller either way.
 */
export function formatSavedAt(updatedAt: string): string {
  const at = new Date(updatedAt);
  if (Number.isNaN(at.getTime())) return updatedAt;
  return at.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** What a stored-plan read produced, without any DOM in the picture. */
export type StoredPlanRead =
  | { kind: 'unresolved' }
  | { kind: 'loaded'; plan: Plan; updatedAt: string }
  | { kind: 'unreadable'; detail: string }
  | { kind: 'unreachable' };

/** What the dashboard panel should do about it. */
export type StoredPlanPanelAction =
  | { kind: 'keep' }
  | { kind: 'replace'; html: string }
  | { kind: 'notice'; html: string };

/**
 * The honesty rules for the dashboard's floor plan panel, as a pure function.
 *
 * Pulled out of the DOM handler so the rules themselves can be asserted in the
 * node test environment this repo runs — the handler around it then has nothing
 * left in it but "find the node, write the string", which is the part no test
 * here could cover anyway.
 *
 *  * `unresolved` keeps the panel. "This venue is not registered in this
 *    browser" and "I could not check which venues you manage" are facts about
 *    the SESSION, not about the venue's layout.
 *  * `unreachable` keeps it too. A missing route, a CORS rejection and a dead
 *    network reach a browser as the same opaque failure, so there is nothing
 *    here that could be said without inventing it.
 *  * `unreadable` is the one failure the browser genuinely knows something
 *    about: the backend answered, there IS a record, and this build will not
 *    guess at it. That earns a notice above the picture saying so.
 *  * `loaded` replaces — including an EMPTY plan. Once this browser can see the
 *    venue's real record, leaving demo furniture in its place would be strictly
 *    less true than an empty room and a sentence.
 */
export function storedPlanPanelAction(read: StoredPlanRead, venueSlug: string): StoredPlanPanelAction {
  switch (read.kind) {
    case 'loaded':
      return { kind: 'replace', html: renderStoredFloorPlanHtml(read.plan, venueSlug, { updatedAt: read.updatedAt }) };
    case 'unreadable':
      return { kind: 'notice', html: renderUnreadablePlanNoticeHtml(read.detail) };
    case 'unresolved':
    case 'unreachable':
      return { kind: 'keep' };
  }
}

function previewHeadHtml(venueSlug: string): string {
  return `
      <div class="floor-plan-preview-head">
        <h3>Floor plan</h3>
        <a class="btn btn-secondary btn-sm" href="/manage/venue/${encodeURIComponent(venueSlug)}/floor-plan">
          📐 Open floor plan editor
        </a>
      </div>`;
}
