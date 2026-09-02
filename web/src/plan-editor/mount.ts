// DOM wiring for the plan editor — the only file in `plan-editor/` that
// touches the document.
//
// Everything above it (model, geometry, operations, editor-state, editor-view,
// render) is pure and framework-agnostic; a host that wants its own rendering
// can ignore this file entirely and drive the state machine directly. That
// split is what lets CommunityCentrum and Assetus reuse the core through a
// thin wrapper rather than a fork.

import {
  addDraftVertex,
  addPresetItem,
  addSeatToSelected,
  beginCustomDraw,
  cancelCustomDraw,
  commitCustomDraw,
  deleteSelectedItem,
  initialEditorState,
  loadPlan,
  markSaved,
  nudgeSelected,
  placeSelectedAtCell,
  removeSeatFromSelected,
  renameSelected,
  selectItem,
  setSelectedPosition,
  setSelectedPreset,
  setSelectedRotation,
  setSelectedSeatCount,
  setSelectedSeatKind,
  setSelectedStatus,
  undoDraftVertex,
  withValidationIssues,
  type EditorState,
} from './editor-state.ts';
import {
  COARSE_MOVE_STEP,
  DEFAULT_MOVE_STEP,
  clampItemOrigin,
  dragCandidate,
  gridCellCenter,
  hasPassedDragThreshold,
  rotatedShapeBounds,
  type Bounds,
} from './geometry.ts';
import {
  DEFAULT_GRID_COLS,
  DEFAULT_GRID_ROWS,
  renderPlanEditor,
  type EditorAvailability,
  type EditorViewOptions,
} from './editor-view.ts';
import { validatePlan, type Plan, type Point, type SeatKind } from './model.ts';
import type { PresetId, PresetParams } from './presets.ts';
import { itemTransform, parsePlanCellRef } from './render.ts';

/** Arrow keys, as (dx, dy) in move steps. The keyboard half of dragging. */
const NUDGE_KEYS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/**
 * Everything one drag needs to keep going without asking the DOM again.
 *
 * The screen matrix is inverted ONCE, at pointerdown, and reused for every
 * move: `getScreenCTM()` forces layout, and doing that per pointermove is how a
 * drag turns into a slideshow on a phone. The cache is correct because a drag
 * deliberately does not re-render — the one thing that could move the SVG under
 * the pointer is the thing this design avoids.
 */
interface DragSession {
  pointerId: number;
  itemId: string;
  group: SVGGraphicsElement;
  /** The transform to put back if the gesture is cancelled rather than finished. */
  originalTransform: string;
  rotationDeg: number;
  /** The item's turned outline, so the clamp knows how much floor it covers. */
  bounds: Bounds;
  itemStart: Point;
  clientStart: { x: number; y: number };
  planStart: Point;
  toPlan: (clientX: number, clientY: number) => Point;
  /** False until the pointer has travelled far enough to be a drag, not a click. */
  moved: boolean;
  lastPosition: Point | null;
}

export interface MountPlanEditorOptions {
  /** The plan to start from. Defaults to an empty plan — never seeded data. */
  plan?: Plan;
  /** Prefix for generated item ids, e.g. 'tbl'. */
  idPrefix?: string;
  view: Omit<EditorViewOptions, 'availability'>;
  availability?: EditorAvailability;
  /** Category stamped on newly added items, e.g. a table type. */
  newItemCategory?: string;
  /** Status stamped on newly added items. */
  newItemStatus?: string;
  /** Called after every state change that altered the plan. */
  onChange?: (plan: Plan) => void;
  /** Called when the operator presses Save. */
  onSave?: (plan: Plan) => void;
  /** Called when the operator presses "Reload — someone else saved changes". */
  onReload?: () => void;
}

export interface PlanEditorHandle {
  getPlan(): Plan;
  /** Replaces the plan and clears the dirty flag — a load or a reload. */
  setPlan(plan: Plan): void;
  setAvailability(availability: EditorAvailability): void;
  setSaving(saving: boolean): void;
  setConflict(conflict: boolean): void;
  /** Marks the current plan as saved without changing it. */
  markSaved(): void;
  render(): void;
  destroy(): void;
}

/**
 * Renders the editor into `el` and wires it up. Returns a handle the host uses
 * to feed it backend state — nothing in here fetches anything itself.
 */
export function mountPlanEditor(el: HTMLElement, options: MountPlanEditorOptions): PlanEditorHandle {
  let state: EditorState = initialEditorState({
    ...(options.plan ? { plan: options.plan } : {}),
    ...(options.idPrefix ? { idPrefix: options.idPrefix } : {}),
  });
  let availability: EditorAvailability = options.availability ?? { kind: 'ready' };
  let saving = false;
  let conflict = false;
  let drag: DragSession | null = null;
  /**
   * A finished drag must not also read as a click. The click that follows a
   * pointerup lands on whatever is under the pointer — a placement cell, which
   * would move the table a second time, or the floor in drawing mode, which
   * would leave a stray vertex behind every drag.
   */
  let suppressNextClick = false;

  const gridCols = (): number => options.view.gridCols ?? DEFAULT_GRID_COLS;
  const gridRows = (): number => options.view.gridRows ?? DEFAULT_GRID_ROWS;
  /** Every plan-mutating gesture is gated on this — see the note on `onPointerDown`. */
  const interactive = (): boolean => availability.kind === 'ready';

  const render = (): void => {
    // Re-rendering by innerHTML destroys the focused element, which silently
    // ejects a keyboard user to the top of the document after every keystroke
    // that changes state. The form path is the accessibility floor here, and
    // arrow-key nudging re-renders on every press, so losing focus is not
    // cosmetic — it would make the keyboard route unusable after one step. So
    // focus is put back where it was.
    const restore = captureFocus(el);
    el.innerHTML = renderPlanEditor(state, { ...options.view, availability, saving, conflict });
    restore();
  };

  const apply = (next: EditorState, planChanged = true): void => {
    const previousPlan = state.plan;
    state = next;
    render();
    if (planChanged && state.plan !== previousPlan) options.onChange?.(state.plan);
  };

  const onClick = (event: Event): void => {
    if (suppressNextClick) {
      suppressNextClick = false;
      return;
    }
    const target = event.target as HTMLElement | null;
    if (!target) return;

    const actionEl = target.closest<HTMLElement>('[data-plan-action]');
    if (actionEl) {
      handleAction(actionEl.dataset.planAction ?? '', actionEl);
      return;
    }

    const itemEl = target.closest<SVGElement>('[data-plan-item]');
    if (itemEl) {
      const id = itemEl.getAttribute('data-plan-item');
      if (id) apply(selectItem(state, id), false);
      return;
    }

    if (state.mode === 'drawing') {
      const point = planPointFromEvent(el, event as MouseEvent);
      if (point) apply(addDraftVertex(state, point), false);
      return;
    }

    // Clicking a placement cell moves the selected item there. The grid is
    // drawn behind the items, so this only fires on bare floor — a click that
    // lands on a table has already been handled as a selection above.
    //
    // This branch is why `placeSelectedAtCell` exists: it was written and
    // tested with the first editor and then never called from anywhere, so the
    // grid the renderer draws, the cells it tags with `data-plan-cell` and the
    // state function that consumes them were three halves of a feature nobody
    // could use.
    if (!interactive()) return;
    const cellEl = target.closest<SVGElement>('[data-plan-cell]');
    if (!cellEl) return;
    const ref = parsePlanCellRef(cellEl.getAttribute('data-plan-cell'));
    if (!ref) return;
    const centre = gridCellCenter(state.plan.width, state.plan.height, gridCols(), gridRows(), ref.col, ref.row);
    if (centre) apply(placeSelectedAtCell(state, centre));
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    const itemEl = (event.target as HTMLElement | null)?.closest<SVGElement>('[data-plan-item]');
    if (!itemEl) return;
    const id = itemEl.getAttribute('data-plan-item');
    if (!id) return;

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      apply(selectItem(state, id), false);
      return;
    }

    // Arrow keys are the keyboard's drag. They are deliberately scoped to a
    // FOCUSED item rather than to the editor as a whole, so arrowing through a
    // rotation select or a number input still does what those controls do.
    const nudge = NUDGE_KEYS[event.key];
    if (!nudge) return;
    if (!interactive() || state.mode === 'drawing') return;
    event.preventDefault();
    const selected = state.selectedItemId === id ? state : selectItem(state, id);
    apply(nudgeSelected(selected, nudge[0], nudge[1], event.shiftKey ? COARSE_MOVE_STEP : DEFAULT_MOVE_STEP));
  };

  const releaseCapture = (pointerId: number): void => {
    try {
      if (el.hasPointerCapture(pointerId)) el.releasePointerCapture(pointerId);
    } catch {
      // The pointer is already gone; there is nothing left to release.
    }
  };

  const endDrag = (): DragSession | null => {
    const session = drag;
    drag = null;
    if (session) {
      releaseCapture(session.pointerId);
      el.classList.remove('is-dragging');
    }
    return session;
  };

  /**
   * Start of a drag.
   *
   * Two things here are load-bearing and neither is obvious.
   *
   * FIRST, the capture goes on `el`, not on the table. `render()` replaces
   * `el.innerHTML` wholesale, so every node inside it — including the group the
   * pointer went down on — is a different object after any state change. `el`
   * is the only node that survives, so it is the only node that can hold a
   * capture for the length of a gesture.
   *
   * SECOND, selection is applied BEFORE the group is looked up, because
   * selecting re-renders and would otherwise hand the drag a detached node that
   * moves nothing anyone can see.
   *
   * The gate on `availability.kind === 'ready'` is the same gate the form
   * controls carry. It is NOT weakened for dragging: a plan that could not be
   * read must not be edited, because a position saved against a plan the
   * operator was never shown is how a stored layout gets silently overwritten.
   */
  const onPointerDown = (event: PointerEvent): void => {
    // A click always follows a pointerdown, so clearing here bounds the
    // suppression to the gesture that armed it. Without this a drag whose
    // trailing click never arrives — the re-render on pointerup detaches the
    // node the click was aimed at, and browsers differ on what happens then —
    // would leave the flag set and silently swallow the operator's NEXT click.
    suppressNextClick = false;
    if (drag || !event.isPrimary) return;
    if (!interactive() || state.mode === 'drawing') return;
    const target = event.target as Element | null;
    if (!target || target.closest('[data-plan-action]')) return;

    const itemEl = target.closest<SVGGraphicsElement>('[data-plan-item]');
    const id = itemEl?.getAttribute('data-plan-item');
    if (!id) return;

    if (state.selectedItemId !== id) apply(selectItem(state, id), false);

    const group = el.querySelector<SVGGraphicsElement>(`[data-plan-item="${cssEscape(id)}"]`);
    const item = state.plan.items.find((i) => i.id === id);
    const toPlan = planPointMapper(el);
    if (!group || !item || !toPlan) return;

    // A non-invertible screen matrix — an SVG with no laid-out size — inverts
    // to all-NaN rather than throwing, and NaN propagates silently all the way
    // into a saved position. Check the first conversion and decline the drag if
    // it is not a real point.
    const planStart = toPlan(event.clientX, event.clientY);
    if (!Number.isFinite(planStart.x) || !Number.isFinite(planStart.y)) return;

    try {
      el.setPointerCapture(event.pointerId);
    } catch {
      // Without capture the gesture would be lost the moment the pointer left
      // the table, which is worse than not starting one.
      return;
    }

    drag = {
      pointerId: event.pointerId,
      itemId: id,
      group,
      originalTransform: itemTransform(item.x, item.y, item.rotationDeg),
      rotationDeg: item.rotationDeg,
      bounds: rotatedShapeBounds(item.shape, item.rotationDeg),
      itemStart: { x: item.x, y: item.y },
      clientStart: { x: event.clientX, y: event.clientY },
      planStart,
      toPlan,
      moved: false,
      lastPosition: null,
    };
  };

  /**
   * The whole point of this handler is what it does NOT do: it never calls
   * `apply`, so it never re-renders. It writes one attribute on one live node.
   *
   * Going through the state machine per move would mean an `innerHTML` swap of
   * the entire editor — every control, every list row — for each of the ~60
   * events a second a drag produces, destroying and restoring focus each time.
   * The state machine is told once, on pointerup.
   */
  const onPointerMove = (event: PointerEvent): void => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    // The host can revoke `ready` mid-gesture — a save that came back 409, a
    // reload that found an unreadable record. That already re-rendered, so the
    // group being moved is detached and the operator is looking at a plan they
    // may no longer edit. Abandon the gesture rather than let it reach the
    // state machine on pointerup.
    if (!interactive()) {
      endDrag();
      return;
    }
    if (!drag.moved) {
      if (!hasPassedDragThreshold(event.clientX - drag.clientStart.x, event.clientY - drag.clientStart.y)) return;
      drag.moved = true;
      el.classList.add('is-dragging');
    }
    event.preventDefault();
    const candidate = dragCandidate({
      itemStart: drag.itemStart,
      pointerStart: drag.planStart,
      pointerNow: drag.toPlan(event.clientX, event.clientY),
    });
    const next = clampItemOrigin(candidate, drag.bounds, state.plan.width, state.plan.height);
    // Belt and braces against the same NaN path: the matrix was finite at
    // pointerdown, but a resize mid-gesture could make it singular, and the
    // last finite position is a better thing to commit than a NaN one.
    if (!Number.isFinite(next.x) || !Number.isFinite(next.y)) return;
    drag.lastPosition = next;
    // The same function the renderer uses, so the committed re-render below
    // produces a byte-identical transform and the table does not jump.
    drag.group.setAttribute('transform', itemTransform(next.x, next.y, drag.rotationDeg));
  };

  const onPointerUp = (event: PointerEvent): void => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const session = endDrag();
    if (!session?.moved || !session.lastPosition) return;
    suppressNextClick = true;
    // Re-checked here as well as in `onPointerMove`, because a release with no
    // move in between never passes through that handler.
    if (!interactive()) return;
    // `setSelectedPosition` moves whatever is selected, so this checks that it
    // is still the thing that was dragged. Nothing in the current code can move
    // the selection mid-gesture, but the failure it would cause is a table
    // silently jumping to another table's drop point — worth one comparison.
    if (state.selectedItemId !== session.itemId) {
      session.group.setAttribute('transform', session.originalTransform);
      return;
    }
    // ONE state change for the whole gesture: one dirty flag, one onChange.
    apply(setSelectedPosition(state, session.lastPosition));
  };

  /**
   * The gesture was taken away — a system swipe, a second finger, the browser
   * deciding this was a scroll after all. Put the table back where it was
   * rather than committing a position the operator never finished choosing.
   */
  const onPointerCancel = (event: PointerEvent): void => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const session = endDrag();
    if (session?.moved) session.group.setAttribute('transform', session.originalTransform);
  };

  const onChangeEvent = (event: Event): void => {
    const input = (event.target as HTMLElement | null)?.closest<HTMLInputElement | HTMLSelectElement>('[data-plan-input]');
    if (!input) return;
    handleInput(input.dataset.planInput ?? '', input.value);
  };

  function handleAction(action: string, element: HTMLElement): void {
    switch (action) {
      case 'plan-add-item':
        apply(addPresetItem(state, { preset: readPreset(el, 'add-preset'), params: readAddParams(el), position: centreOf(state.plan), ...(options.newItemCategory ? { category: options.newItemCategory } : {}), ...(options.newItemStatus ? { status: options.newItemStatus } : {}) }));
        return;
      case 'plan-begin-draw':
        apply(beginCustomDraw(state), false);
        return;
      case 'plan-undo-vertex':
        apply(undoDraftVertex(state), false);
        return;
      case 'plan-commit-draw':
        apply(commitCustomDraw(state, { ...(options.newItemCategory ? { category: options.newItemCategory } : {}), ...(options.newItemStatus ? { status: options.newItemStatus } : {}) }));
        return;
      case 'plan-cancel-draw':
        apply(cancelCustomDraw(state), false);
        return;
      case 'plan-add-seat':
        apply(addSeatToSelected(state));
        return;
      case 'remove-seat':
        apply(removeSeatFromSelected(state, element.dataset.planSeat ?? ''));
        return;
      case 'plan-delete-item':
        apply(deleteSelectedItem(state));
        return;
      case 'select-item':
        apply(selectItem(state, element.dataset.planItemId ?? null), false);
        return;
      case 'plan-save': {
        // The caps are the server's; failing here costs a round trip and tells
        // the operator which item is at fault, instead of a rejected PUT.
        const issues = validatePlan(state.plan);
        if (issues.length > 0) {
          apply(withValidationIssues(state, issues), false);
          return;
        }
        options.onSave?.(state.plan);
        return;
      }
      case 'plan-reload':
        options.onReload?.();
        return;
      default:
    }
  }

  function handleInput(name: string, raw: string): void {
    const numeric = Number(raw);
    switch (name) {
      case 'label':
        apply(renameSelected(state, raw));
        return;
      case 'rotation':
        apply(setSelectedRotation(state, numeric));
        return;
      case 'x':
        apply(setSelectedPosition(state, { x: numeric, y: currentPosition(state).y }));
        return;
      case 'y':
        apply(setSelectedPosition(state, { x: currentPosition(state).x, y: numeric }));
        return;
      case 'preset':
      case 'width':
      case 'height':
      case 'diameter':
        apply(setSelectedPreset(state, readPreset(el, 'preset'), readShapeParams(el)));
        return;
      case 'seat-count':
        apply(setSelectedSeatCount(state, numeric));
        return;
      case 'seat-kind':
        apply(setSelectedSeatKind(state, raw === 'bench' ? 'bench' : ('chair' as SeatKind)));
        return;
      case 'status':
        apply(setSelectedStatus(state, raw));
        return;
      default:
    }
  }

  el.addEventListener('click', onClick);
  el.addEventListener('keydown', onKeyDown);
  el.addEventListener('change', onChangeEvent);
  el.addEventListener('pointerdown', onPointerDown);
  // Move, up and cancel are bound to `el` rather than to the window because the
  // capture taken in `onPointerDown` retargets them here for the length of the
  // gesture — including when the pointer leaves the element entirely.
  el.addEventListener('pointermove', onPointerMove);
  el.addEventListener('pointerup', onPointerUp);
  el.addEventListener('pointercancel', onPointerCancel);
  render();

  return {
    getPlan: () => state.plan,
    setPlan(plan: Plan) {
      apply(loadPlan(state, plan), false);
      conflict = false;
      render();
    },
    setAvailability(next: EditorAvailability) {
      availability = next;
      render();
    },
    setSaving(next: boolean) {
      saving = next;
      render();
    },
    setConflict(next: boolean) {
      conflict = next;
      render();
    },
    markSaved() {
      state = markSaved(state);
      conflict = false;
      render();
    },
    render,
    destroy() {
      endDrag();
      el.removeEventListener('click', onClick);
      el.removeEventListener('keydown', onKeyDown);
      el.removeEventListener('change', onChangeEvent);
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerup', onPointerUp);
      el.removeEventListener('pointercancel', onPointerCancel);
      el.innerHTML = '';
    },
  };
}

function currentPosition(state: EditorState): Point {
  const item = state.plan.items.find((i) => i.id === state.selectedItemId);
  return item ? { x: item.x, y: item.y } : { x: 0, y: 0 };
}

function centreOf(plan: Plan): Point {
  return { x: plan.width / 2, y: plan.height / 2 };
}

function readPreset(root: HTMLElement, field: string): PresetId {
  const el = root.querySelector<HTMLSelectElement>(`[data-plan-input="${field}"]`);
  const value = el?.value ?? 'square';
  return (['square', 'rectangle', 'round', 'booth'] as PresetId[]).includes(value as PresetId)
    ? (value as PresetId)
    : 'square';
}

function readAddParams(root: HTMLElement): PresetParams {
  return readParams(root, 'add-width', 'add-height', 'add-diameter');
}

function readShapeParams(root: HTMLElement): PresetParams {
  return readParams(root, 'width', 'height', 'diameter');
}

function readParams(root: HTMLElement, widthField: string, heightField: string, diameterField: string): PresetParams {
  const read = (field: string): number | undefined => {
    const el = root.querySelector<HTMLInputElement>(`[data-plan-input="${field}"]`);
    if (!el) return undefined;
    const value = Number(el.value);
    return Number.isFinite(value) && value > 0 ? value : undefined;
  };
  const width = read(widthField);
  const height = read(heightField);
  const diameter = read(diameterField);
  return {
    ...(width === undefined ? {} : { width }),
    ...(height === undefined ? {} : { height }),
    ...(diameter === undefined ? {} : { diameter }),
  };
}

/**
 * Builds a screen→plan converter, inverting the SVG's screen matrix once.
 *
 * The matrix rather than arithmetic over the bounding rect: the plan is drawn
 * with preserveAspectRatio, so the letterboxing offset is not something the
 * caller can compute from width and height alone.
 *
 * Callers that convert repeatedly — a drag — hold the returned function for the
 * whole gesture instead of asking again per event; `getScreenCTM()` forces
 * layout. The cached matrix is only valid while the SVG does not move under the
 * pointer, which is exactly the invariant a re-render-free drag maintains.
 */
function planPointMapper(root: HTMLElement): ((clientX: number, clientY: number) => Point) | null {
  const svg = root.querySelector('svg');
  if (!svg) return null;
  const matrix = svg.getScreenCTM();
  if (!matrix) return null;
  const inverse = matrix.inverse();
  return (clientX: number, clientY: number): Point => {
    const point = new DOMPoint(clientX, clientY).matrixTransform(inverse);
    return { x: point.x, y: point.y };
  };
}

/** One-shot conversion, for the paths that convert a single click. */
function planPointFromEvent(root: HTMLElement, event: MouseEvent): Point | null {
  const toPlan = planPointMapper(root);
  return toPlan ? toPlan(event.clientX, event.clientY) : null;
}

/**
 * Remembers which control had focus and returns a function that puts it back
 * after the markup has been replaced.
 *
 * Controls are matched by their stable `data-plan-*` identity rather than by
 * node, because every node is new after an innerHTML swap. A text input also
 * gets its caret back, so typing a table name does not reverse itself.
 */
function captureFocus(root: HTMLElement): () => void {
  const active = typeof document === 'undefined' ? null : (document.activeElement as HTMLElement | null);
  if (!active || !root.contains(active)) return () => undefined;

  const input = active.dataset.planInput;
  const action = active.dataset.planAction;
  const seat = active.dataset.planSeat;
  const itemId = active.dataset.planItemId;
  const planItem = active.getAttribute('data-plan-item');
  const selectionStart = selectionOf(active, 'selectionStart');
  const selectionEnd = selectionOf(active, 'selectionEnd');

  let selector: string | null = null;
  if (input) selector = `[data-plan-input="${cssEscape(input)}"]`;
  else if (action && seat) selector = `[data-plan-action="${cssEscape(action)}"][data-plan-seat="${cssEscape(seat)}"]`;
  else if (action && itemId)
    selector = `[data-plan-action="${cssEscape(action)}"][data-plan-item-id="${cssEscape(itemId)}"]`;
  else if (action) selector = `[data-plan-action="${cssEscape(action)}"]`;
  else if (planItem) selector = `[data-plan-item="${cssEscape(planItem)}"]`;
  if (!selector) return () => undefined;

  return () => {
    const next = root.querySelector<HTMLElement>(selector as string);
    if (!next) return;
    next.focus();
    if (selectionStart !== null && selectionEnd !== null && isTextInput(next)) {
      try {
        next.setSelectionRange(selectionStart, selectionEnd);
      } catch {
        // Not every input type supports a selection range; focus alone is enough.
      }
    }
  };
}

function isTextInput(el: HTMLElement): el is HTMLInputElement {
  return el instanceof HTMLInputElement && (el.type === 'text' || el.type === 'search' || el.type === 'url');
}

function selectionOf(el: HTMLElement, key: 'selectionStart' | 'selectionEnd'): number | null {
  return isTextInput(el) ? el[key] : null;
}

/** CSS.escape where it exists; a conservative fallback where it does not. */
function cssEscape(value: string): string {
  const globalCss = (globalThis as { CSS?: { escape?: (v: string) => string } }).CSS;
  if (globalCss?.escape) return globalCss.escape(value);
  return value.replace(/["\\]/g, '\\$&');
}
