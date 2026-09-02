// The editor's markup — a pure function from state to an HTML string.
//
// EVERY operation is a form control: a preset select, size number inputs, a
// rotation select of 15-degree steps, x/y number inputs, and a click-to-place
// vertex mode for custom outlines. Pointer dragging was added on top of that
// and did not replace any of it — the form is the accessibility floor, and it
// is also what lets the whole view be asserted as a string in the default node
// test environment. A gesture that has no form control behind it is a gesture
// this editor does not have.
//
// Colour comes only from CSS custom properties; the host stylesheet decides
// what `--plan-*` means in its own theme.

import { rotationSteps } from './geometry.ts';
import type { EditorState } from './editor-state.ts';
import { selectedItem } from './editor-state.ts';
import type { PlanItem, SeatKind } from './model.ts';
import { PRESETS, presetForShape, type PresetDescriptor } from './presets.ts';
import { escapeAttribute, escapeText, renderPlanSvg, renderVertexDraft } from './render.ts';

/**
 * What the host knows about the storage behind this editor. `unavailable`
 * carries the honest message: the client cannot tell a missing route from a
 * CORS rejection from a network failure, so it never claims to.
 */
export type EditorAvailability =
  | { kind: 'loading' }
  | { kind: 'ready' }
  | { kind: 'readonly'; message: string }
  | { kind: 'unavailable'; message: string };

export interface EditorViewOptions {
  /** Heading above the plan. */
  title?: string;
  availability: EditorAvailability;
  /** Presets offered in the add form. Defaults to the built-in four. */
  presets?: readonly PresetDescriptor[];
  /** Status values the host offers per item. Omit to hide the control. */
  statusOptions?: ReadonlyArray<{ value: string; label: string }>;
  /** Placement grid resolution. */
  gridCols?: number;
  gridRows?: number;
  /** True while a save is in flight. */
  saving?: boolean;
  /** True when the last save was refused because someone else saved first. */
  conflict?: boolean;
  /** Label for the thing being laid out, e.g. "table". Domain-neutral default. */
  itemNoun?: string;
}

export const DEFAULT_GRID_COLS = 8;
export const DEFAULT_GRID_ROWS = 6;

/** The whole editor: plan on the left, the form that drives it on the right. */
export function renderPlanEditor(state: EditorState, options: EditorViewOptions): string {
  const noun = options.itemNoun ?? 'item';
  const interactive = options.availability.kind === 'ready';
  const cols = options.gridCols ?? DEFAULT_GRID_COLS;
  const rows = options.gridRows ?? DEFAULT_GRID_ROWS;

  const svg = renderPlanSvg(state.plan, {
    title: options.title ?? 'Floor plan',
    interactive,
    ...(state.selectedItemId ? { selectedItemId: state.selectedItemId } : {}),
    grid: { cols, rows },
  });

  const draft = state.mode === 'drawing' ? renderVertexDraft(state.draftVertices) : '';

  return [
    '<section class="plan-editor" data-plan-editor>',
    renderAvailability(options.availability),
    '<div class="plan-editor-body">',
    '<div class="plan-editor-canvas">',
    // The draft overlay is a second SVG layered over the plan so a vertex in
    // progress never has to be inserted into the committed plan to be seen.
    svg.replace('</svg>', `${draft}</svg>`),
    renderCanvasHint(state, options.availability, noun),
    '</div>',
    '<div class="plan-editor-panel">',
    renderMessage(state),
    renderAddPanel(state, options, noun),
    renderSelectedPanel(state, options, noun),
    renderItemList(state, noun),
    '</div>',
    '</div>',
    renderSaveBar(state, options),
    '</section>',
  ].join('');
}

function renderAvailability(availability: EditorAvailability): string {
  switch (availability.kind) {
    case 'loading':
      return '<p class="plan-editor-status" role="status">Loading the saved floor plan…</p>';
    case 'ready':
      return '';
    case 'readonly':
    case 'unavailable':
      return (
        `<p class="plan-editor-status is-${availability.kind}" role="status">` +
        escapeText(availability.message) +
        '</p>'
      );
  }
}

/**
 * The line under the plan that says what the pointer and the keyboard can do.
 *
 * It only promises dragging when dragging is actually available. The editor is
 * inert unless the stored plan was read, so a permanent "drag a table to move
 * it" would be an instruction that silently does nothing for every operator
 * whose backend is not reachable — which, until the floor plan routes ship, is
 * all of them.
 */
function renderCanvasHint(state: EditorState, availability: EditorAvailability, noun: string): string {
  if (state.mode === 'drawing') {
    return (
      '<p class="plan-editor-hint">Click the plan to place each corner. ' +
      `Placed so far: <strong>${state.draftVertices.length}</strong>. ` +
      'The outline must stay convex.</p>'
    );
  }
  if (availability.kind !== 'ready') {
    return `<p class="plan-editor-hint">Nothing on this plan can be moved right now — see the note above.</p>`;
  }
  const item = escapeText(noun);
  return (
    '<p class="plan-editor-hint">' +
    `Drag a ${item} to move it, or focus one with Tab and use the arrow keys — hold Shift for bigger steps. ` +
    `Click an empty grid square to send the selected ${item} there. ` +
    'Every move is also on the form to the right.</p>'
  );
}

function renderMessage(state: EditorState): string {
  // aria-live so a rejected click ("this outline bends back on itself") is
  // announced rather than only drawn.
  if (!state.message) return '<p class="plan-editor-message" role="status" aria-live="polite"></p>';
  return (
    `<p class="plan-editor-message is-${state.message.kind}" role="status" aria-live="polite">` +
    escapeText(state.message.text) +
    '</p>'
  );
}

function renderAddPanel(state: EditorState, options: EditorViewOptions, noun: string): string {
  const presets = options.presets ?? PRESETS;
  const disabled = options.availability.kind !== 'ready';

  if (state.mode === 'drawing') {
    return [
      '<fieldset class="plan-editor-group">',
      '<legend>Custom outline</legend>',
      '<div class="plan-editor-actions">',
      button('plan-undo-vertex', 'Undo last point', disabled || state.draftVertices.length === 0),
      button('plan-commit-draw', 'Finish outline', disabled || state.draftVertices.length < 3),
      button('plan-cancel-draw', 'Cancel', disabled),
      '</div>',
      '</fieldset>',
    ].join('');
  }

  const presetOptions = presets
    .map((p) => `<option value="${escapeAttribute(p.id)}">${escapeText(p.label)}</option>`)
    .join('');

  return [
    '<fieldset class="plan-editor-group">',
    `<legend>Add a ${escapeText(noun)}</legend>`,
    labelled('plan-add-preset', 'Shape', `<select id="plan-add-preset" data-plan-input="add-preset"${disabledAttr(disabled)}>${presetOptions}</select>`),
    labelled('plan-add-width', 'Width', numberInput('plan-add-width', 'add-width', 120, disabled)),
    labelled('plan-add-height', 'Height', numberInput('plan-add-height', 'add-height', 120, disabled)),
    labelled('plan-add-diameter', 'Diameter', numberInput('plan-add-diameter', 'add-diameter', 130, disabled)),
    '<div class="plan-editor-actions">',
    button('plan-add-item', `Add ${noun}`, disabled),
    button('plan-begin-draw', 'Draw a custom outline', disabled),
    '</div>',
    '</fieldset>',
  ].join('');
}

function renderSelectedPanel(state: EditorState, options: EditorViewOptions, noun: string): string {
  const item = selectedItem(state);
  const disabled = options.availability.kind !== 'ready';
  if (!item) {
    return `<fieldset class="plan-editor-group"><legend>Selected ${escapeText(noun)}</legend><p class="plan-editor-empty">Nothing selected.</p></fieldset>`;
  }

  return [
    '<fieldset class="plan-editor-group" data-plan-selected="' + escapeAttribute(item.id) + '">',
    `<legend>Selected ${escapeText(noun)}: ${escapeText(item.label)}</legend>`,
    labelled('plan-label', 'Name', `<input id="plan-label" type="text" data-plan-input="label" value="${escapeAttribute(item.label)}"${disabledAttr(disabled)}>`),
    renderShapeControls(item, options, disabled),
    labelled('plan-rotation', 'Rotation', renderRotationSelect(item, disabled)),
    labelled('plan-x', 'X position', numberInput('plan-x', 'x', item.x, disabled)),
    labelled('plan-y', 'Y position', numberInput('plan-y', 'y', item.y, disabled)),
    renderSeatControls(item, disabled),
    renderStatusControl(item, options, disabled),
    '<div class="plan-editor-actions">',
    button('plan-delete-item', `Remove this ${noun}`, disabled),
    '</div>',
    '</fieldset>',
  ].join('');
}

function renderShapeControls(item: PlanItem, options: EditorViewOptions, disabled: boolean): string {
  const presets = options.presets ?? PRESETS;
  const current = presetForShape(item.shape, item.seats[0]?.kind);
  if (current === null) {
    // A custom outline has no preset. Offering one would silently replace the
    // outline the operator drew, so it is stated instead of offered.
    const vertices = item.shape.kind === 'polygon' ? item.shape.vertices.length : 0;
    return `<p class="plan-editor-note">Custom outline with ${vertices} corners. Re-draw it to change its shape.</p>`;
  }
  const presetOptions = presets
    .map(
      (p) =>
        `<option value="${escapeAttribute(p.id)}"${p.id === current ? ' selected' : ''}>${escapeText(p.label)}</option>`,
    )
    .join('');
  const width = item.shape.kind === 'rect' ? item.shape.width : 120;
  const height = item.shape.kind === 'rect' ? item.shape.height : 120;
  const diameter = item.shape.kind === 'circle' ? item.shape.diameter : 130;

  return [
    labelled('plan-preset', 'Shape', `<select id="plan-preset" data-plan-input="preset"${disabledAttr(disabled)}>${presetOptions}</select>`),
    labelled('plan-width', 'Width', numberInput('plan-width', 'width', width, disabled)),
    labelled('plan-height', 'Height', numberInput('plan-height', 'height', height, disabled)),
    labelled('plan-diameter', 'Diameter', numberInput('plan-diameter', 'diameter', diameter, disabled)),
  ].join('');
}

function renderRotationSelect(item: PlanItem, disabled: boolean): string {
  const options = rotationSteps()
    .map((deg) => `<option value="${deg}"${deg === item.rotationDeg ? ' selected' : ''}>${deg}°</option>`)
    .join('');
  return `<select id="plan-rotation" data-plan-input="rotation"${disabledAttr(disabled)}>${options}</select>`;
}

function renderSeatControls(item: PlanItem, disabled: boolean): string {
  const kind: SeatKind = item.seats[0]?.kind ?? 'chair';
  const seatRows = item.seats
    .map(
      (seat) =>
        '<li class="plan-editor-seat">' +
        `<span>${escapeText(seat.id)} — ${escapeText(seat.kind)}</span>` +
        `<button type="button" data-plan-action="remove-seat" data-plan-seat="${escapeAttribute(seat.id)}"${disabledAttr(disabled)}>Remove</button>` +
        '</li>',
    )
    .join('');

  return [
    labelled('plan-seat-count', 'Seats', numberInput('plan-seat-count', 'seat-count', item.seats.length, disabled)),
    labelled(
      'plan-seat-kind',
      'Seat type',
      `<select id="plan-seat-kind" data-plan-input="seat-kind"${disabledAttr(disabled)}>` +
        `<option value="chair"${kind === 'chair' ? ' selected' : ''}>Chairs</option>` +
        `<option value="bench"${kind === 'bench' ? ' selected' : ''}>Benches</option>` +
        '</select>',
    ),
    '<div class="plan-editor-actions">',
    button('plan-add-seat', 'Add a seat', disabled),
    '</div>',
    `<ul class="plan-editor-seats">${seatRows}</ul>`,
  ].join('');
}

function renderStatusControl(item: PlanItem, options: EditorViewOptions, disabled: boolean): string {
  if (!options.statusOptions || options.statusOptions.length === 0) return '';
  const choices = options.statusOptions
    .map(
      (o) =>
        `<option value="${escapeAttribute(o.value)}"${o.value === item.status ? ' selected' : ''}>${escapeText(o.label)}</option>`,
    )
    .join('');
  return labelled('plan-status', 'Status', `<select id="plan-status" data-plan-input="status"${disabledAttr(disabled)}>${choices}</select>`);
}

/** A plain list of everything on the plan — the keyboard route to selection. */
function renderItemList(state: EditorState, noun: string): string {
  if (state.plan.items.length === 0) {
    return `<p class="plan-editor-empty">This plan has no ${escapeText(noun)}s yet.</p>`;
  }
  const rows = state.plan.items
    .map(
      (item) =>
        '<li>' +
        `<button type="button" data-plan-action="select-item" data-plan-item-id="${escapeAttribute(item.id)}"` +
        `${item.id === state.selectedItemId ? ' aria-current="true"' : ''}>` +
        `${escapeText(item.label)} — ${item.seats.length} seats</button>` +
        '</li>',
    )
    .join('');
  return `<nav class="plan-editor-list" aria-label="Everything on this plan"><ul>${rows}</ul></nav>`;
}

function renderSaveBar(state: EditorState, options: EditorViewOptions): string {
  const canSave = options.availability.kind === 'ready' && state.dirty && !options.saving;
  const parts = ['<div class="plan-editor-savebar">'];
  if (options.conflict) {
    parts.push(
      '<p class="plan-editor-message is-error" role="alert">Someone else saved changes to this plan. ' +
        'Reload to see theirs before saving yours.</p>',
      button('plan-reload', 'Reload — someone else saved changes', options.availability.kind === 'unavailable'),
    );
  }
  parts.push(
    `<span class="plan-editor-dirty">${state.dirty ? 'Unsaved changes' : 'No unsaved changes'}</span>`,
    button('plan-save', options.saving ? 'Saving…' : 'Save floor plan', !canSave),
    '</div>',
  );
  return parts.join('');
}

// --- small markup helpers ---------------------------------------------------

function labelled(id: string, label: string, control: string): string {
  return `<div class="plan-editor-field"><label for="${escapeAttribute(id)}">${escapeText(label)}</label>${control}</div>`;
}

function numberInput(id: string, name: string, value: number, disabled: boolean): string {
  return (
    `<input id="${escapeAttribute(id)}" type="number" inputmode="decimal"` +
    ` data-plan-input="${escapeAttribute(name)}" value="${value}"${disabledAttr(disabled)}>`
  );
}

function button(action: string, label: string, disabled: boolean): string {
  return (
    `<button type="button" data-plan-action="${escapeAttribute(action)}"${disabledAttr(disabled)}>` +
    escapeText(label) +
    '</button>'
  );
}

function disabledAttr(disabled: boolean): string {
  return disabled ? ' disabled' : '';
}
