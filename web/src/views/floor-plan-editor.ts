// The venue floor plan editor view.
// Route: /manage/venue/:venueSlug/floor-plan
//
// This view is the SINGLE WRITER of a venue's layout. When a real backend
// space id resolves, what is on screen is what the backend holds, and Save
// writes it back. It never merges with, syncs to, or seeds itself from the
// browser-local table list in `venue-registry.ts` — a silent merge between a
// per-browser store and a shared one is how two operators end up quietly
// overwriting each other.
//
// It also never seeds from `GET /summary`: that endpoint answers with The
// Gathering's hardcoded pilot tables for ANY space id, so seeding from it would
// show every venue somebody else's furniture. A venue with no saved plan gets
// an empty room, which is the truth.

import { renderPublicHeaderHtml, renderPublicFooterHtml, attachNavToggle, attachThemeToggle } from '../components/layout.ts';
import { updateHeaderAuthState } from '../auth.ts';
import { getVenueBySlug } from '../venue-registry.ts';
import { resolveVenueSpaceId, type VenueSpaceResolution } from '../venue-space.ts';
import {
  FloorPlanConflictError,
  FloorPlanUnreadableError,
  VENUE_PLAN_HEIGHT,
  VENUE_PLAN_WIDTH,
  fetchVenueFloorPlan,
  saveVenueFloorPlan,
} from '../api/floor-plan-api.ts';
import { emptyPlan, mountPlanEditor, type EditorAvailability, type PlanEditorHandle } from '../plan-editor/index.ts';

const EDITOR_MOUNT_ID = 'floor-plan-editor-mount';

/** The venue statuses an operator can stamp on a table from the plan. */
const TABLE_STATUS_OPTIONS = [
  { value: 'available', label: 'Available' },
  { value: 'reserved', label: 'Reserved' },
  { value: 'in_play', label: 'In play' },
  { value: 'maintenance', label: 'Maintenance' },
];

export function renderFloorPlanEditorView(venueSlug: string): string {
  const venue = getVenueBySlug(venueSlug);
  const venueName = venue?.name ?? venueSlug;

  return `
    ${renderPublicHeaderHtml()}
    <main class="floor-plan-page">
      <div class="floor-plan-page-head">
        <p class="floor-plan-breadcrumb">
          <a href="/manage/venue/${escapeAttribute(venueSlug)}/tables">&larr; Back to Tables</a>
        </p>
        <h1>Floor plan — ${escapeText(venueName)}</h1>
        <p class="floor-plan-lead">
          Place your tables the way the room actually is. Pick a shape, set its size,
          turn it in 15° steps, then drag it where it goes — or move it with the arrow
          keys, click a grid square, or type the position. Draw a custom outline by
          clicking its corners. Seats space themselves around the outline.
        </p>
      </div>
      <div id="${EDITOR_MOUNT_ID}" class="floor-plan-mount"></div>
    </main>
    ${renderPublicFooterHtml()}
  `;
}

/**
 * Wires the editor up and starts resolving the venue's real space id.
 *
 * Everything before that resolves is rendered as `loading`, and every failure
 * downstream of it is rendered as `unavailable` with a message that does not
 * claim to know a cause the browser cannot see.
 */
export function attachFloorPlanEditorEvents(venueSlug: string): void {
  updateHeaderAuthState();
  attachThemeToggle();
  attachNavToggle();

  const mount = document.getElementById(EDITOR_MOUNT_ID);
  if (!mount) return;

  const venue = getVenueBySlug(venueSlug);
  const venueName = venue?.name ?? venueSlug;

  let spaceId: string | null = null;
  let loadedUpdatedAt = '';
  // False whenever what is on screen is not a faithful copy of what is stored.
  // Save is gated on it as well as on the disabled button, because a token that
  // matches a plan the operator never saw is how a stored layout gets erased.
  let writable = false;

  const editor: PlanEditorHandle = mountPlanEditor(mount, {
    plan: emptyPlan(VENUE_PLAN_WIDTH, VENUE_PLAN_HEIGHT),
    idPrefix: 'tbl',
    availability: { kind: 'loading' },
    newItemStatus: 'available',
    view: {
      title: `Floor plan of ${venueName}`,
      itemNoun: 'table',
      statusOptions: TABLE_STATUS_OPTIONS,
    },
    onSave: (plan) => {
      if (!spaceId || !writable) return;
      editor.setSaving(true);
      void saveVenueFloorPlan(spaceId, plan, loadedUpdatedAt)
        .then((saved) => {
          loadedUpdatedAt = saved.updatedAt;
          editor.setSaving(false);
          editor.setConflict(false);
          editor.markSaved();
        })
        .catch((err: unknown) => {
          editor.setSaving(false);
          if (err instanceof FloorPlanConflictError) {
            editor.setConflict(true);
            return;
          }
          if (err instanceof FloorPlanUnreadableError) {
            writable = false;
            editor.setAvailability(unreadable(err));
            return;
          }
          editor.setAvailability(unavailable(err));
        });
    },
    onReload: () => {
      if (!spaceId) return;
      void loadInto(editor, spaceId, (updatedAt, canWrite) => {
        loadedUpdatedAt = updatedAt;
        writable = canWrite;
      });
    },
  });

  void resolveVenueSpaceId(venueSlug, venueName)
    .then((resolution) => {
      const resolved = applyResolution(editor, resolution);
      if (!resolved) return undefined;
      spaceId = resolved;
      return loadInto(editor, resolved, (updatedAt, canWrite) => {
        loadedUpdatedAt = updatedAt;
        writable = canWrite;
      });
    })
    .catch((err: unknown) => {
      editor.setAvailability(unavailable(err));
    });
}

/**
 * Turns a space-id resolution into an editor availability. Only a resolved
 * real id opens the editor for writing; the other two outcomes say what is
 * actually known and leave Save disabled.
 */
export function applyResolution(editor: PlanEditorHandle, resolution: VenueSpaceResolution): string | null {
  switch (resolution.kind) {
    case 'resolved':
      return resolution.spaceId;
    case 'unregistered':
      editor.setAvailability({ kind: 'readonly', message: resolution.message });
      return null;
    case 'lookup-failed':
      editor.setAvailability({ kind: 'readonly', message: resolution.message });
      return null;
  }
}

function loadInto(
  editor: PlanEditorHandle,
  spaceId: string,
  remember: (updatedAt: string, writable: boolean) => void,
): Promise<void> {
  editor.setAvailability({ kind: 'loading' });
  return fetchVenueFloorPlan(spaceId)
    .then((loaded) => {
      remember(loaded.updatedAt, true);
      editor.setPlan(loaded.plan);
      editor.setAvailability({ kind: 'ready' });
    })
    .catch((err: unknown) => {
      // Note the empty token on BOTH failure paths. A concurrency token is only
      // meaningful next to the plan it was read with; keeping one alongside a
      // plan we could not read is what would let a Save overwrite a stored
      // layout the operator was never shown.
      remember('', false);
      if (err instanceof FloorPlanUnreadableError) {
        editor.setPlan(emptyPlan(VENUE_PLAN_WIDTH, VENUE_PLAN_HEIGHT));
        editor.setAvailability(unreadable(err));
        return;
      }
      editor.setAvailability(unavailable(err));
    });
}

/**
 * The venue has a stored plan and this build cannot read it.
 *
 * Read-only, and it says which record is involved, because the recovery is a
 * deploy — not a retry and certainly not a Save.
 */
export function unreadable(err: unknown): EditorAvailability {
  const detail = err instanceof FloorPlanUnreadableError ? err.detail : String(err);
  return {
    kind: 'readonly',
    message:
      'This venue has a stored floor plan that was written by a build this one cannot read, ' +
      `so it is shown empty and cannot be saved over. (${detail})`,
  };
}

/**
 * The honest unavailable state.
 *
 * A missing route, a CORS rejection and a dead network all reach the browser as
 * the same opaque failure, so the message states the consequence rather than
 * inventing a cause. Expect this until the backend tag/pin/deploy chain has run
 * for the floor plan routes.
 */
function unavailable(err: unknown): EditorAvailability {
  const detail = err instanceof Error ? err.message : String(err);
  return {
    kind: 'unavailable',
    message: `Floor plan storage is not reachable for this venue right now, so nothing can be saved. (${detail})`,
  };
}

function escapeAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function escapeText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
