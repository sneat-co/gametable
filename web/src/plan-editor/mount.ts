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
import { renderPlanEditor, type EditorAvailability, type EditorViewOptions } from './editor-view.ts';
import { validatePlan, type Plan, type Point, type SeatKind } from './model.ts';
import type { PresetId, PresetParams } from './presets.ts';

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

  const render = (): void => {
    // Re-rendering by innerHTML destroys the focused element, which silently
    // ejects a keyboard user to the top of the document after every keystroke
    // that changes state. Since the form path IS the accessibility story here
    // (there is no dragging), losing focus is not cosmetic — it makes the
    // editor unusable without a mouse. So focus is put back where it was.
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
    }
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const itemEl = (event.target as HTMLElement | null)?.closest<SVGElement>('[data-plan-item]');
    if (!itemEl) return;
    const id = itemEl.getAttribute('data-plan-item');
    if (!id) return;
    event.preventDefault();
    apply(selectItem(state, id), false);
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
      el.removeEventListener('click', onClick);
      el.removeEventListener('keydown', onKeyDown);
      el.removeEventListener('change', onChangeEvent);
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
 * Turns a click anywhere on the plan into plan coordinates.
 *
 * Uses the SVG's own screen matrix rather than arithmetic over the bounding
 * rect: the plan is drawn with preserveAspectRatio, so the letterboxing offset
 * is not something the caller can compute from width and height alone.
 */
function planPointFromEvent(root: HTMLElement, event: MouseEvent): Point | null {
  const svg = root.querySelector('svg');
  if (!svg) return null;
  const matrix = svg.getScreenCTM();
  if (!matrix) return null;
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  return { x: point.x, y: point.y };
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
