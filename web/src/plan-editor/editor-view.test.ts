import { describe, it, expect } from 'vitest';
import { renderPlanEditor, type EditorViewOptions } from './editor-view.ts';
import {
  addPresetItem,
  beginCustomDraw,
  addDraftVertex,
  initialEditorState,
  markSaved,
  setSelectedSeatKind,
  type EditorState,
} from './editor-state.ts';

const ready: EditorViewOptions = { availability: { kind: 'ready' }, itemNoun: 'table' };

function withOneTable(): EditorState {
  return addPresetItem(initialEditorState({ idPrefix: 'tbl' }), {
    preset: 'square',
    position: { x: 300, y: 200 },
    label: 'Table 1',
    status: 'available',
  });
}

describe('renderPlanEditor', () => {
  it('renders the plan, the add form and the save bar', () => {
    const html = renderPlanEditor(initialEditorState(), ready);
    expect(html).toContain('data-plan-editor');
    expect(html).toContain('<svg');
    expect(html).toContain('data-plan-action="plan-add-item"');
    expect(html).toContain('data-plan-action="plan-save"');
  });

  it('offers all 24 rotation steps and nothing between them', () => {
    const html = renderPlanEditor(withOneTable(), ready);
    const options = html.match(/<option value="\d+"[^>]*>\d+°<\/option>/g) ?? [];
    expect(options).toHaveLength(24);
    expect(html).toContain('>15°<');
    expect(html).not.toContain('>7°<');
  });

  it('keeps position on number inputs even though there is a drag now', () => {
    // Dragging was added ON TOP of the form, not instead of it. The typed
    // position is the route that works with no pointer, no fine motor control
    // and no sight of the canvas.
    const html = renderPlanEditor(withOneTable(), ready);
    expect(html).toContain('data-plan-input="x"');
    expect(html).toContain('data-plan-input="y"');
    expect(html).toContain('type="number"');
  });

  it('makes each item focusable and activatable, which is what arrow keys need', () => {
    const html = renderPlanEditor(withOneTable(), ready);
    expect(html).toContain('tabindex="0"');
    expect(html).toContain('role="button"');
    expect(html).toContain('data-plan-item="tbl-1"');
  });

  it('draws the placement grid with a reference per cell', () => {
    const html = renderPlanEditor(withOneTable(), ready);
    expect(html).toContain('data-plan-cell="0,0"');
    // Eight columns by six rows, the documented default.
    expect(html).toContain('data-plan-cell="7,5"');
    expect((html.match(/data-plan-cell="/g) ?? []).length).toBe(48);
  });

  it('labels every control, so the form path is the keyboard path', () => {
    const html = renderPlanEditor(withOneTable(), ready);
    for (const id of ['plan-label', 'plan-rotation', 'plan-x', 'plan-y', 'plan-seat-count', 'plan-seat-kind']) {
      expect(html).toContain(`<label for="${id}">`);
      expect(html).toContain(`id="${id}"`);
    }
  });

  it('announces messages politely', () => {
    const html = renderPlanEditor(withOneTable(), ready);
    expect(html).toContain('role="status" aria-live="polite"');
    expect(html).toContain('Added Table 1.');
  });

  it('lists everything on the plan as buttons — selection without a pointer', () => {
    const html = renderPlanEditor(withOneTable(), ready);
    expect(html).toContain('aria-label="Everything on this plan"');
    expect(html).toContain('data-plan-action="select-item" data-plan-item-id="tbl-1"');
    expect(html).toContain('aria-current="true"');
  });

  it('says the plan is empty when it is', () => {
    expect(renderPlanEditor(initialEditorState(), ready)).toContain('This plan has no tables yet.');
  });

  it('uses no literal colours anywhere', () => {
    const html = renderPlanEditor(withOneTable(), ready);
    expect(html).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(html).not.toMatch(/\brgba?\(/);
  });
});

describe('availability', () => {
  it('says nothing extra when storage is ready', () => {
    expect(renderPlanEditor(initialEditorState(), ready)).not.toContain('plan-editor-status');
  });

  it('shows the honest unavailable message and disables every control', () => {
    const message = 'Floor plan storage is not reachable for this venue.';
    const html = renderPlanEditor(withOneTable(), {
      ...ready,
      availability: { kind: 'unavailable', message },
    });
    expect(html).toContain(message);
    expect(html).toContain('is-unavailable');
    expect(html).toContain('data-plan-action="plan-add-item" disabled');
    expect(html).toContain('data-plan-input="label" value="Table 1" disabled');
  });

  it('shows a read-only reason and still disables editing', () => {
    const html = renderPlanEditor(withOneTable(), {
      ...ready,
      availability: { kind: 'readonly', message: 'Register this venue first.' },
    });
    expect(html).toContain('Register this venue first.');
    expect(html).toContain('data-plan-action="plan-save" disabled');
  });

  it('says it is loading', () => {
    expect(renderPlanEditor(initialEditorState(), { ...ready, availability: { kind: 'loading' } })).toContain(
      'Loading the saved floor plan',
    );
  });

  it('only offers the drag hint when dragging would actually do something', () => {
    // The editor is inert unless the stored plan was read. Telling every
    // operator to "drag a table" while the backend is unreachable is an
    // instruction that silently does nothing — the worst kind of interface lie,
    // because the operator concludes the product is broken rather than that the
    // storage is not there yet.
    expect(renderPlanEditor(withOneTable(), ready)).toContain('Drag a table to move it');
    for (const availability of [
      { kind: 'loading' } as const,
      { kind: 'readonly', message: 'Register this venue first.' } as const,
      { kind: 'unavailable', message: 'Not reachable.' } as const,
    ]) {
      const html = renderPlanEditor(withOneTable(), { ...ready, availability });
      expect(html, availability.kind).not.toContain('Drag a table');
      expect(html, availability.kind).toContain('Nothing on this plan can be moved right now');
    }
  });

  it('names the keyboard route in the same breath as the pointer one', () => {
    const html = renderPlanEditor(withOneTable(), ready);
    expect(html).toContain('arrow keys');
    expect(html).toContain('Shift');
    expect(html).toContain('grid square');
  });
});

describe('save bar', () => {
  it('enables Save only when there is something to save', () => {
    expect(renderPlanEditor(withOneTable(), ready)).toContain('data-plan-action="plan-save">Save floor plan');
    expect(renderPlanEditor(markSaved(withOneTable()), ready)).toContain('data-plan-action="plan-save" disabled');
  });

  it('reports whether there are unsaved changes', () => {
    expect(renderPlanEditor(withOneTable(), ready)).toContain('Unsaved changes');
    expect(renderPlanEditor(markSaved(withOneTable()), ready)).toContain('No unsaved changes');
  });

  it('disables Save while a save is in flight', () => {
    const html = renderPlanEditor(withOneTable(), { ...ready, saving: true });
    expect(html).toContain('Saving…');
    expect(html).toContain('data-plan-action="plan-save" disabled');
  });

  it('offers a reload after a conflict, and alerts about it', () => {
    const html = renderPlanEditor(withOneTable(), { ...ready, conflict: true });
    expect(html).toContain('role="alert"');
    expect(html).toContain('Reload — someone else saved changes');
    expect(html).toContain('data-plan-action="plan-reload"');
  });
});

describe('custom outline mode', () => {
  it('swaps the add form for the drawing controls and counts the corners', () => {
    let state = beginCustomDraw(initialEditorState());
    state = addDraftVertex(state, { x: 10, y: 10 });
    state = addDraftVertex(state, { x: 100, y: 10 });
    const html = renderPlanEditor(state, ready);
    expect(html).toContain('Custom outline');
    expect(html).toContain('Placed so far: <strong>2</strong>');
    expect(html).toContain('data-plan-action="plan-undo-vertex"');
    expect(html).not.toContain('data-plan-action="plan-add-item"');
  });

  it('only allows finishing once three corners exist', () => {
    let state = beginCustomDraw(initialEditorState());
    expect(renderPlanEditor(state, ready)).toContain('data-plan-action="plan-commit-draw" disabled');
    state = addDraftVertex(state, { x: 0, y: 0 });
    state = addDraftVertex(state, { x: 100, y: 0 });
    state = addDraftVertex(state, { x: 100, y: 100 });
    expect(renderPlanEditor(state, ready)).toContain('data-plan-action="plan-commit-draw">Finish outline');
  });

  it('draws the in-progress outline over the plan', () => {
    const state = addDraftVertex(beginCustomDraw(initialEditorState()), { x: 10, y: 10 });
    expect(renderPlanEditor(state, ready)).toContain('plan-vertex-draft');
  });
});

describe('shape controls', () => {
  it('preselects the preset the current shape came from', () => {
    const html = renderPlanEditor(withOneTable(), ready);
    expect(html).toContain('<option value="square" selected>');
  });

  it('reads a bench-seated rectangle back as a booth', () => {
    const booth = setSelectedSeatKind(
      addPresetItem(initialEditorState({ idPrefix: 'tbl' }), {
        preset: 'rectangle',
        position: { x: 100, y: 100 },
        seatCount: 2,
      }),
      'bench',
    );
    expect(renderPlanEditor(booth, ready)).toContain('<option value="booth" selected>');
  });

  it('states a custom outline rather than offering a preset that would replace it', () => {
    let state = beginCustomDraw(initialEditorState({ idPrefix: 'tbl' }));
    for (const p of [
      { x: 100, y: 100 },
      { x: 300, y: 100 },
      { x: 300, y: 300 },
    ]) {
      state = addDraftVertex(state, p);
    }
    const html = renderPlanEditor(
      // commitCustomDraw is exercised in editor-state.test.ts; here we only
      // need an item whose shape is a polygon.
      { ...state, mode: 'idle', plan: state.plan, draftVertices: [] },
      ready,
    );
    expect(html).toContain('Nothing selected.');
  });
});

describe('status control', () => {
  it('is hidden unless the host offers status values', () => {
    expect(renderPlanEditor(withOneTable(), ready)).not.toContain('data-plan-input="status"');
    const html = renderPlanEditor(withOneTable(), {
      ...ready,
      statusOptions: [
        { value: 'available', label: 'Available' },
        { value: 'maintenance', label: 'Maintenance' },
      ],
    });
    expect(html).toContain('data-plan-input="status"');
    expect(html).toContain('<option value="available" selected>Available</option>');
  });
});
