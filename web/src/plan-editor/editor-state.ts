// The editor's state machine — pure, DOM-free, and the whole reason the
// form-driven editor can be tested without a browser.
//
// Every operator gesture is one function here: pick a preset, retype a size,
// choose a rotation, click a placement cell, nudge with an arrow key, finish a
// drag, click outline vertices, add or remove a seat. Each returns a NEW state,
// and each carries its own message so a rejection (a concave outline, a full
// plan) is something the view can show rather than something the state silently
// swallows.
//
// A drag is one call to `setSelectedPosition` at the END of the gesture. The
// intermediate frames are the DOM layer's business and never reach this file —
// a state machine that saw sixty moves a second would produce sixty renders and
// sixty `onChange` callbacks for one operator gesture.

import { DEFAULT_MOVE_STEP, snapRotation, snapToGrid } from './geometry.ts';
import {
  emptyPlan,
  type Plan,
  type PlanItem,
  type Point,
  type SeatKind,
  type ShapeSpec,
  type ValidationIssue,
} from './model.ts';
import {
  addItem,
  addSeat,
  appendVertex,
  createItemFromPreset,
  findItem,
  nextItemId,
  polygonFromVertices,
  relayoutSeats,
  removeItem,
  removeLastVertex,
  removeSeat,
  setItemPosition,
  setItemRotation,
  setItemShape,
  setSeatKind,
  updateItem,
} from './operations.ts';
import { shapeFromPreset, type PresetId, type PresetParams } from './presets.ts';

export type EditorMessageKind = 'info' | 'error' | 'success';

export interface EditorMessage {
  kind: EditorMessageKind;
  text: string;
}

export interface EditorState {
  plan: Plan;
  selectedItemId: string | null;
  /** `drawing` collects clicked vertices for a custom convex outline. */
  mode: 'idle' | 'drawing';
  draftVertices: Point[];
  message: EditorMessage | null;
  /** True once the plan differs from what was last loaded or saved. */
  dirty: boolean;
  /** Prefix for generated item ids — hosts name their own things. */
  idPrefix: string;
}

export interface EditorStateOptions {
  plan?: Plan;
  idPrefix?: string;
}

export function initialEditorState(options: EditorStateOptions = {}): EditorState {
  return {
    plan: options.plan ?? emptyPlan(),
    selectedItemId: null,
    mode: 'idle',
    draftVertices: [],
    message: null,
    dirty: false,
    idPrefix: options.idPrefix ?? 'item',
  };
}

function withMessage(state: EditorState, kind: EditorMessageKind, text: string): EditorState {
  return { ...state, message: { kind, text } };
}

export function clearMessage(state: EditorState): EditorState {
  return { ...state, message: null };
}

/** Replaces the whole plan — a load from the backend, or a discard-and-reload. */
export function loadPlan(state: EditorState, plan: Plan): EditorState {
  return {
    ...state,
    plan,
    selectedItemId: plan.items.some((i) => i.id === state.selectedItemId) ? state.selectedItemId : null,
    mode: 'idle',
    draftVertices: [],
    dirty: false,
    message: null,
  };
}

/** Marks the current plan as the saved one without touching its contents. */
export function markSaved(state: EditorState): EditorState {
  return { ...state, dirty: false };
}

export function selectItem(state: EditorState, id: string | null): EditorState {
  if (id !== null && !findItem(state.plan, id)) {
    return withMessage(state, 'error', `No item "${id}" on this plan.`);
  }
  return { ...state, selectedItemId: id, message: null };
}

export function selectedItem(state: EditorState): PlanItem | null {
  return state.selectedItemId ? (findItem(state.plan, state.selectedItemId) ?? null) : null;
}

// ---------------------------------------------------------------------------
// Adding items
// ---------------------------------------------------------------------------

export interface AddPresetInput {
  preset: PresetId;
  params?: PresetParams;
  position: Point;
  label?: string;
  category?: string;
  status?: string;
  seatCount?: number;
  seatKind?: SeatKind;
}

export function addPresetItem(state: EditorState, input: AddPresetInput): EditorState {
  const id = nextItemId(state.plan, state.idPrefix);
  const item = createItemFromPreset(id, input.preset, input.position, input.params ?? {}, {
    ...(input.label ? { label: input.label } : {}),
    ...(input.category ? { category: input.category } : {}),
    ...(input.status ? { status: input.status } : {}),
    ...(input.seatCount === undefined ? {} : { seatCount: input.seatCount }),
    ...(input.seatKind ? { seatKind: input.seatKind } : {}),
  });
  const result = addItem(state.plan, item);
  if (!result.ok) return withMessage(state, 'error', result.reason);
  return {
    ...state,
    plan: result.value,
    selectedItemId: item.id,
    dirty: true,
    message: { kind: 'success', text: `Added ${item.label}.` },
  };
}

export function deleteSelectedItem(state: EditorState): EditorState {
  if (!state.selectedItemId) return withMessage(state, 'error', 'Select an item first.');
  const result = removeItem(state.plan, state.selectedItemId);
  if (!result.ok) return withMessage(state, 'error', result.reason);
  return {
    ...state,
    plan: result.value,
    selectedItemId: null,
    dirty: true,
    message: { kind: 'info', text: 'Item removed.' },
  };
}

// ---------------------------------------------------------------------------
// Editing the selected item
// ---------------------------------------------------------------------------

function mutateSelected(state: EditorState, update: (item: PlanItem) => PlanItem, note?: EditorMessage): EditorState {
  if (!state.selectedItemId) return withMessage(state, 'error', 'Select an item first.');
  const result = updateItem(state.plan, state.selectedItemId, update);
  if (!result.ok) return withMessage(state, 'error', result.reason);
  // `updateItem` hands back the same plan when the update changed nothing, and
  // a plan that did not change is not unsaved work. Marking it dirty anyway
  // would put "Unsaved changes" and an enabled Save on a table an operator
  // pushed against a wall and could not move further.
  const dirty = state.dirty || result.value !== state.plan;
  return { ...state, plan: result.value, dirty, message: note ?? null };
}

/**
 * Rotation comes from a select of 15-degree steps; free angles are snapped.
 *
 * The position is re-applied afterwards because turning changes how much floor
 * the outline covers — a 240x160 table is 283 units wide at 45°. Without this,
 * a table that cannot be DRAGGED to the wall could still be ROTATED through it,
 * and the two routes would disagree about where the room ends.
 */
export function setSelectedRotation(state: EditorState, deg: number): EditorState {
  return mutateSelected(state, (item) =>
    setItemPosition(setItemRotation(item, snapRotation(deg)), { x: item.x, y: item.y }, state.plan),
  );
}

export function setSelectedPosition(state: EditorState, position: Point): EditorState {
  return mutateSelected(state, (item) => setItemPosition(item, position, state.plan));
}

/** Click-a-cell placement: the pointer-light route to a position. */
export function placeSelectedAtCell(state: EditorState, cell: Point): EditorState {
  return setSelectedPosition(state, cell);
}

/**
 * Arrow-key movement — the keyboard half of dragging, and the reason dragging
 * could be added at all.
 *
 * It lives here, in the DOM-free state machine, rather than inside the key
 * handler: the handler then has nothing in it but "which arrow was that", and
 * the actual movement — including the clamp, the dirty flag and the refusal
 * when nothing is selected — is asserted in the node test environment like
 * every other operation.
 *
 * `dx`/`dy` are STEPS, not units: (-1, 0) is one step left. The step is the same
 * one a drag snaps to, so a table nudged with the keyboard lands on exactly the
 * lattice a dragged table lands on.
 */
export function nudgeSelected(state: EditorState, dx: number, dy: number, step = DEFAULT_MOVE_STEP): EditorState {
  const item = selectedItem(state);
  if (!item) return withMessage(state, 'error', 'Select an item first.');
  if (dx === 0 && dy === 0) return state;

  // The nudge is SNAPPED, not merely added, and that is what makes the parity
  // claim true rather than nearly true. A drag snaps the absolute position, so
  // it always lands on a multiple of the step; a relative nudge would preserve
  // whatever offset the item started with. Those are two different lattices,
  // and items routinely start off-lattice: a placement cell on the default 8x6
  // grid over an 800-unit floor puts a table at y = 66.67, and an item clamped
  // against a wall sits wherever its own outline stops it. Snapping here means
  // the first press lands on the lattice and every press after it stays there —
  // the same positions a drag can reach, which is the whole point.
  const moved = setSelectedPosition(state, {
    x: snapToGrid(item.x + dx * step, step),
    y: snapToGrid(item.y + dy * step, step),
  });

  // Arrow keys change nothing an assistive technology can see: the item's
  // accessible name is its label and seat count, and no position appears in it.
  // Without a message a screen-reader user pressing an arrow gets silence, and
  // cannot tell a move from a table already against the wall. The view already
  // renders `message` in an `aria-live` region.
  const after = selectedItem(moved);
  if (!after) return moved;
  return {
    ...moved,
    message: { kind: 'info', text: `${after.label} at ${Math.round(after.x)}, ${Math.round(after.y)}.` },
  };
}

export function renameSelected(state: EditorState, label: string): EditorState {
  return mutateSelected(state, (item) => ({ ...item, label }));
}

export function setSelectedStatus(state: EditorState, status: string): EditorState {
  return mutateSelected(state, (item) => ({ ...item, status }));
}

/**
 * Both reshape paths re-apply the position for the same reason
 * `setSelectedRotation` does: a bigger outline covers more floor. Typing a
 * width of 400 into a table standing against the right wall would otherwise
 * push half of it through — a state no drag, nudge or cell click could produce,
 * reached by the one route that did not re-clamp.
 */
export function setSelectedPreset(state: EditorState, preset: PresetId, params: PresetParams = {}): EditorState {
  return mutateSelected(state, (item) =>
    setItemPosition(setItemShape(item, shapeFromPreset(preset, params)), { x: item.x, y: item.y }, state.plan),
  );
}

export function setSelectedShape(state: EditorState, shape: ShapeSpec): EditorState {
  return mutateSelected(state, (item) =>
    setItemPosition(setItemShape(item, shape), { x: item.x, y: item.y }, state.plan),
  );
}

export function setSelectedSeatCount(state: EditorState, count: number): EditorState {
  return mutateSelected(state, (item) => relayoutSeats(item, count, item.seats[0]?.kind ?? 'chair'));
}

export function setSelectedSeatKind(state: EditorState, kind: SeatKind): EditorState {
  return mutateSelected(state, (item) => setSeatKind(item, kind));
}

export function addSeatToSelected(state: EditorState, kind?: SeatKind): EditorState {
  const item = selectedItem(state);
  if (!item) return withMessage(state, 'error', 'Select an item first.');
  const result = addSeat(item, kind);
  if (!result.ok) return withMessage(state, 'error', result.reason);
  const updated = result.value;
  return mutateSelected(state, () => updated);
}

export function removeSeatFromSelected(state: EditorState, seatId: string): EditorState {
  const item = selectedItem(state);
  if (!item) return withMessage(state, 'error', 'Select an item first.');
  const result = removeSeat(item, seatId);
  if (!result.ok) return withMessage(state, 'error', result.reason);
  const updated = result.value;
  return mutateSelected(state, () => updated);
}

// ---------------------------------------------------------------------------
// Custom outlines — click to place vertices, convex only
// ---------------------------------------------------------------------------

export function beginCustomDraw(state: EditorState): EditorState {
  return {
    ...state,
    mode: 'drawing',
    draftVertices: [],
    message: { kind: 'info', text: 'Click the floor to place each corner. The outline must stay convex.' },
  };
}

export function cancelCustomDraw(state: EditorState): EditorState {
  return { ...state, mode: 'idle', draftVertices: [], message: null };
}

/**
 * One clicked corner. A click that would bend the outline back on itself is
 * REFUSED with the reason shown — the previous outline is kept untouched
 * rather than being quietly repaired into something the operator did not draw.
 */
export function addDraftVertex(state: EditorState, point: Point): EditorState {
  if (state.mode !== 'drawing') return withMessage(state, 'error', 'Start a custom outline first.');
  const result = appendVertex(state.draftVertices, point);
  if (!result.ok) return withMessage(state, 'error', result.reason);
  return { ...state, draftVertices: result.value, message: null };
}

export function undoDraftVertex(state: EditorState): EditorState {
  if (state.mode !== 'drawing') return state;
  return { ...state, draftVertices: removeLastVertex(state.draftVertices), message: null };
}

export interface CommitDraftInput {
  label?: string;
  seatCount?: number;
  seatKind?: SeatKind;
  category?: string;
  status?: string;
}

/** Turns the collected corners into a real item, centred on their centroid. */
export function commitCustomDraw(state: EditorState, input: CommitDraftInput = {}): EditorState {
  if (state.mode !== 'drawing') return withMessage(state, 'error', 'Start a custom outline first.');
  const built = polygonFromVertices(state.draftVertices);
  if (!built.ok) return withMessage(state, 'error', built.reason);

  const id = nextItemId(state.plan, state.idPrefix);
  const seatKind = input.seatKind ?? 'chair';
  const seatCount = input.seatCount ?? state.draftVertices.length;
  const base: PlanItem = {
    id,
    label: input.label ?? id,
    shape: built.value.shape,
    x: built.value.origin.x,
    y: built.value.origin.y,
    rotationDeg: 0,
    seats: [],
    ...(input.category ? { category: input.category } : {}),
    ...(input.status ? { status: input.status } : {}),
  };
  const item = relayoutSeats(base, seatCount, seatKind);
  const result = addItem(state.plan, item);
  if (!result.ok) return withMessage(state, 'error', result.reason);

  return {
    ...state,
    plan: result.value,
    selectedItemId: id,
    mode: 'idle',
    draftVertices: [],
    dirty: true,
    message: { kind: 'success', text: `Added custom outline ${item.label}.` },
  };
}

// ---------------------------------------------------------------------------
// Save-time validation
// ---------------------------------------------------------------------------

/** How many issues are named before the message just counts the rest. */
const MAX_REPORTED_ISSUES = 3;

/**
 * Turns validation issues into one line an operator can act on.
 *
 * The caps here are the same ones the server enforces, so catching them before
 * the round trip means the operator is told what is wrong instead of watching a
 * Save fail for reasons the response body explains to nobody.
 */
export function describeValidationIssues(issues: ValidationIssue[]): string {
  if (issues.length === 0) return '';
  const named = issues.slice(0, MAX_REPORTED_ISSUES).map((i) => `${i.path}: ${i.message}`);
  const rest = issues.length - named.length;
  const tail = rest > 0 ? ` (and ${rest} more)` : '';
  return `This plan cannot be saved yet — ${named.join('; ')}${tail}.`;
}

/** Records why a save was refused, without touching the plan. */
export function withValidationIssues(state: EditorState, issues: ValidationIssue[]): EditorState {
  if (issues.length === 0) return state;
  return { ...state, message: { kind: 'error', text: describeValidationIssues(issues) } };
}
