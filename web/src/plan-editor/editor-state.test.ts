import { describe, it, expect } from 'vitest';
import {
  addDraftVertex,
  addPresetItem,
  addSeatToSelected,
  beginCustomDraw,
  cancelCustomDraw,
  clearMessage,
  commitCustomDraw,
  describeValidationIssues,
  deleteSelectedItem,
  initialEditorState,
  loadPlan,
  markSaved,
  nudgeSelected,
  placeSelectedAtCell,
  removeSeatFromSelected,
  renameSelected,
  selectItem,
  selectedItem,
  setSelectedPosition,
  setSelectedPreset,
  setSelectedRotation,
  setSelectedSeatCount,
  setSelectedSeatKind,
  setSelectedShape,
  setSelectedStatus,
  undoDraftVertex,
  withValidationIssues,
  type EditorState,
} from './editor-state.ts';
import { COARSE_MOVE_STEP, DEFAULT_MOVE_STEP, dragCandidate } from './geometry.ts';
import { MAX_SEATS_PER_ITEM, emptyPlan } from './model.ts';

function withOneTable(): EditorState {
  const state = initialEditorState({ idPrefix: 'tbl' });
  return addPresetItem(state, { preset: 'square', position: { x: 300, y: 200 }, label: 'Table 1' });
}

describe('initialEditorState', () => {
  it('starts empty, clean and with nothing selected', () => {
    const state = initialEditorState();
    expect(state.plan.items).toEqual([]);
    expect(state.selectedItemId).toBeNull();
    expect(state.dirty).toBe(false);
    expect(state.mode).toBe('idle');
  });
});

describe('adding items', () => {
  it('adds a preset item, selects it and marks the plan dirty', () => {
    const state = withOneTable();
    expect(state.plan.items).toHaveLength(1);
    expect(state.plan.items[0].id).toBe('tbl-1');
    expect(state.selectedItemId).toBe('tbl-1');
    expect(state.dirty).toBe(true);
    expect(state.message?.kind).toBe('success');
  });

  it('gives each new item a free id', () => {
    const second = addPresetItem(withOneTable(), { preset: 'round', position: { x: 500, y: 300 } });
    expect(second.plan.items.map((i) => i.id)).toEqual(['tbl-1', 'tbl-2']);
  });

  it('deletes the selected item and clears the selection', () => {
    const after = deleteSelectedItem(withOneTable());
    expect(after.plan.items).toEqual([]);
    expect(after.selectedItemId).toBeNull();
  });

  it('says so rather than throwing when nothing is selected', () => {
    const after = deleteSelectedItem(initialEditorState());
    expect(after.message?.kind).toBe('error');
    expect(after.plan.items).toEqual([]);
  });
});

describe('selection', () => {
  it('selects an item that exists and refuses one that does not', () => {
    const state = withOneTable();
    expect(selectedItem(selectItem(state, 'tbl-1'))?.id).toBe('tbl-1');
    const bad = selectItem(state, 'nope');
    expect(bad.message?.kind).toBe('error');
    expect(bad.selectedItemId).toBe('tbl-1');
  });

  it('clears the selection with null', () => {
    expect(selectItem(withOneTable(), null).selectedItemId).toBeNull();
    expect(selectedItem(initialEditorState())).toBeNull();
  });
});

describe('editing the selected item', () => {
  it('renames it', () => {
    expect(selectedItem(renameSelected(withOneTable(), 'Wargame Alpha'))?.label).toBe('Wargame Alpha');
  });

  it('snaps its rotation onto a 15-degree step', () => {
    expect(selectedItem(setSelectedRotation(withOneTable(), 52))?.rotationDeg).toBe(45);
  });

  it('moves it, keeping the whole 120x120 outline on the floor', () => {
    const moved = setSelectedPosition(withOneTable(), { x: -20, y: 5000 });
    expect(selectedItem(moved)).toMatchObject({ x: 60, y: emptyPlan().height - 60 });
  });

  it('places it at a grid cell', () => {
    const placed = placeSelectedAtCell(withOneTable(), { x: 75, y: 66.66 });
    expect(selectedItem(placed)).toMatchObject({ x: 75, y: 66.66 });
  });

  it('re-seats a RESHAPE on the floor too, so it cannot be grown through a wall', () => {
    // Same argument as rotation: a bigger outline covers more floor. Typing a
    // width was the one route to a position that did not re-clamp.
    const atWall = setSelectedPosition(withOneTable(), { x: 5000, y: 400 });
    expect(selectedItem(atWall)?.x).toBe(emptyPlan().width - 60);
    const grown = setSelectedPreset(atWall, 'square', { width: 400 });
    expect(selectedItem(grown)?.shape).toEqual({ kind: 'rect', width: 400, height: 400 });
    expect(selectedItem(grown)!.x).toBe(emptyPlan().width - 200);

    const shaped = setSelectedShape(atWall, { kind: 'rect', width: 400, height: 100 });
    expect(selectedItem(shaped)!.x).toBe(emptyPlan().width - 200);
  });

  it('re-seats a rotation on the floor, so it cannot be turned through a wall', () => {
    // Against the left wall square-on; at 45 degrees the same table is wider,
    // so it has to come away from the wall to stay on the floor.
    const atWall = setSelectedPosition(withOneTable(), { x: 0, y: 400 });
    expect(selectedItem(atWall)?.x).toBe(60);
    const turned = setSelectedRotation(atWall, 45);
    expect(selectedItem(turned)?.rotationDeg).toBe(45);
    expect(selectedItem(turned)!.x).toBeGreaterThan(60);
  });

  it('changes its preset shape, keeping its seat count', () => {
    const round = setSelectedPreset(withOneTable(), 'round', { diameter: 200 });
    expect(selectedItem(round)?.shape).toEqual({ kind: 'circle', diameter: 200 });
    expect(selectedItem(round)?.seats).toHaveLength(4);
  });

  it('accepts an explicit shape too', () => {
    const shaped = setSelectedShape(withOneTable(), { kind: 'rect', width: 300, height: 90 });
    expect(selectedItem(shaped)?.shape).toEqual({ kind: 'rect', width: 300, height: 90 });
  });

  it('sets a status the host defines', () => {
    expect(selectedItem(setSelectedStatus(withOneTable(), 'maintenance'))?.status).toBe('maintenance');
  });

  it('adds and removes seats, and switches their kind', () => {
    const added = addSeatToSelected(withOneTable());
    expect(selectedItem(added)?.seats).toHaveLength(5);

    const seatId = selectedItem(added)!.seats[0].id;
    const removed = removeSeatFromSelected(added, seatId);
    expect(selectedItem(removed)?.seats).toHaveLength(4);

    const benched = setSelectedSeatKind(added, 'bench');
    expect(selectedItem(benched)?.seats.every((s) => s.kind === 'bench')).toBe(true);

    expect(selectedItem(setSelectedSeatCount(added, 8))?.seats).toHaveLength(8);
  });

  it('surfaces the seat cap as a message rather than silently capping', () => {
    const full = setSelectedSeatCount(withOneTable(), MAX_SEATS_PER_ITEM);
    const after = addSeatToSelected(full);
    expect(after.message?.kind).toBe('error');
    expect(selectedItem(after)?.seats).toHaveLength(MAX_SEATS_PER_ITEM);
  });

  it('reports a seat that is not there', () => {
    expect(removeSeatFromSelected(withOneTable(), 'nope').message?.kind).toBe('error');
  });

  it('asks for a selection instead of failing silently', () => {
    const bare = initialEditorState();
    expect(renameSelected(bare, 'x').message?.text).toContain('Select an item');
    expect(addSeatToSelected(bare).message?.kind).toBe('error');
    expect(removeSeatFromSelected(bare, 's').message?.kind).toBe('error');
  });
});

describe('nudgeSelected — the keyboard half of dragging', () => {
  it('moves by whole steps, in the direction asked for', () => {
    expect(selectedItem(nudgeSelected(withOneTable(), 1, 0))).toMatchObject({ x: 300 + DEFAULT_MOVE_STEP, y: 200 });
    expect(selectedItem(nudgeSelected(withOneTable(), 0, -1))).toMatchObject({ x: 300, y: 200 - DEFAULT_MOVE_STEP });
    expect(selectedItem(nudgeSelected(withOneTable(), -1, 1))).toMatchObject({
      x: 300 - DEFAULT_MOVE_STEP,
      y: 200 + DEFAULT_MOVE_STEP,
    });
  });

  it('takes the coarse step when the caller asks for it', () => {
    expect(selectedItem(nudgeSelected(withOneTable(), 1, 0, COARSE_MOVE_STEP))).toMatchObject({
      x: 300 + COARSE_MOVE_STEP,
    });
  });

  it('pulls an OFF-lattice item onto the lattice, rather than preserving its offset', () => {
    // The version of this test that started from the fixture's x = 300 proved
    // only that 300 + 30 is a multiple of 10. It would have passed with the
    // parity permanently broken, which is what a relative nudge would have
    // given: a drag snaps the ABSOLUTE position, so it always lands on a
    // multiple of the step, while adding the step keeps whatever offset the
    // item started with. Off-lattice starts are the normal case — a placement
    // cell on the default 8x6 grid over an 800-unit floor is y = 66.67.
    const offLattice = placeSelectedAtCell(withOneTable(), { x: 75, y: 66.66 });
    expect(selectedItem(offLattice)).toMatchObject({ x: 75, y: 66.66 });

    const nudged = nudgeSelected(offLattice, 1, 1);
    expect(selectedItem(nudged)!.x % DEFAULT_MOVE_STEP).toBe(0);
    expect(selectedItem(nudged)!.y % DEFAULT_MOVE_STEP).toBe(0);
  });

  it('reaches exactly the positions a drag reaches, from the same start', () => {
    // The real parity assertion: run both routes and compare. `dragCandidate`
    // is what a pointer drag commits, so a nudge of N steps must equal a drag
    // of N steps' worth of pointer travel.
    const start = placeSelectedAtCell(withOneTable(), { x: 75, y: 66.66 });
    const item = selectedItem(start)!;

    let byKeyboard = start;
    for (let i = 0; i < 3; i += 1) byKeyboard = nudgeSelected(byKeyboard, 1, 0);

    const dragged = setSelectedPosition(
      start,
      dragCandidate({
        itemStart: { x: item.x, y: item.y },
        pointerStart: { x: 0, y: 0 },
        pointerNow: { x: 3 * DEFAULT_MOVE_STEP, y: 0 },
      }),
    );

    expect(selectedItem(byKeyboard)!.x).toBe(selectedItem(dragged)!.x);
    expect(selectedItem(byKeyboard)!.y).toBe(selectedItem(dragged)!.y);
  });

  it('stops at the wall like every other route to a position', () => {
    let state = setSelectedPosition(withOneTable(), { x: 0, y: 400 });
    for (let i = 0; i < 20; i += 1) state = nudgeSelected(state, -1, 0);
    expect(selectedItem(state)).toMatchObject({ x: 60 });
  });

  it('marks the plan dirty, because it changed the plan', () => {
    expect(nudgeSelected(markSaved(withOneTable()), 1, 0).dirty).toBe(true);
  });

  it('does NOT dirty a plan when the item could not actually move', () => {
    // A table pinned against a wall answers every further nudge with its own
    // position. Marking that dirty would offer Save for work nobody did.
    const atWall = markSaved(setSelectedPosition(withOneTable(), { x: 0, y: 400 }));
    expect(atWall.dirty).toBe(false);
    const pushed = nudgeSelected(atWall, -1, 0);
    expect(selectedItem(pushed)).toMatchObject({ x: 60 });
    expect(pushed.dirty).toBe(false);
    expect(pushed.plan).toBe(atWall.plan);
  });

  it('says where the item ended up, because nothing else announces a move', () => {
    // The item's accessible name is its label and seat count — no position. A
    // screen-reader user pressing arrows would otherwise get silence, and could
    // not tell a move from a table already against the wall.
    const message = nudgeSelected(withOneTable(), 1, 0).message;
    expect(message?.kind).toBe('info');
    expect(message?.text).toContain('Table 1');
    expect(message?.text).toContain(String(300 + DEFAULT_MOVE_STEP));
  });

  it('does nothing at all for a zero nudge', () => {
    const saved = markSaved(withOneTable());
    expect(nudgeSelected(saved, 0, 0)).toBe(saved);
  });

  it('asks for a selection instead of moving something arbitrary', () => {
    const bare = initialEditorState();
    expect(nudgeSelected(bare, 1, 0).message?.text).toContain('Select an item');
    expect(nudgeSelected(bare, 1, 0).plan).toBe(bare.plan);
  });
});

describe('custom outlines', () => {
  const start = () => beginCustomDraw(initialEditorState({ idPrefix: 'tbl' }));

  it('collects clicked corners', () => {
    let state = start();
    expect(state.mode).toBe('drawing');
    state = addDraftVertex(state, { x: 0, y: 0 });
    state = addDraftVertex(state, { x: 100, y: 0 });
    state = addDraftVertex(state, { x: 100, y: 100 });
    expect(state.draftVertices).toHaveLength(3);
  });

  it('refuses the click that would make the outline concave, keeping what was drawn', () => {
    let state = start();
    for (const p of [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ]) {
      state = addDraftVertex(state, p);
    }
    const rejected = addDraftVertex(state, { x: 50, y: 50 });
    expect(rejected.message?.kind).toBe('error');
    expect(rejected.message?.text).toContain('convex');
    expect(rejected.draftVertices).toHaveLength(4);
  });

  it('takes back the last corner', () => {
    let state = addDraftVertex(start(), { x: 0, y: 0 });
    state = addDraftVertex(state, { x: 10, y: 0 });
    expect(undoDraftVertex(state).draftVertices).toHaveLength(1);
  });

  it('commits the outline into a real, selected, seated item', () => {
    let state = start();
    for (const p of [
      { x: 100, y: 100 },
      { x: 300, y: 100 },
      { x: 300, y: 300 },
      { x: 100, y: 300 },
    ]) {
      state = addDraftVertex(state, p);
    }
    const committed = commitCustomDraw(state, { label: 'The Dungeon', seatCount: 6 });
    expect(committed.mode).toBe('idle');
    expect(committed.draftVertices).toEqual([]);
    expect(committed.plan.items).toHaveLength(1);
    expect(committed.selectedItemId).toBe('tbl-1');
    const item = committed.plan.items[0];
    expect(item.label).toBe('The Dungeon');
    expect(item.shape.kind).toBe('polygon');
    expect(item.seats).toHaveLength(6);
    // The outline is stored item-local, around an origin at its centroid.
    expect(item).toMatchObject({ x: 200, y: 200 });
  });

  it('refuses to commit an outline that is not yet a shape', () => {
    const twoPoints = addDraftVertex(addDraftVertex(start(), { x: 0, y: 0 }), { x: 10, y: 0 });
    const committed = commitCustomDraw(twoPoints);
    expect(committed.message?.kind).toBe('error');
    expect(committed.plan.items).toEqual([]);
  });

  it('cancels cleanly, and refuses drawing actions outside drawing mode', () => {
    const cancelled = cancelCustomDraw(addDraftVertex(start(), { x: 0, y: 0 }));
    expect(cancelled.mode).toBe('idle');
    expect(cancelled.draftVertices).toEqual([]);

    const idle = initialEditorState();
    expect(addDraftVertex(idle, { x: 0, y: 0 }).message?.kind).toBe('error');
    expect(commitCustomDraw(idle).message?.kind).toBe('error');
    expect(undoDraftVertex(idle)).toBe(idle);
  });
});

describe('load, save and messages', () => {
  it('loading a plan clears the dirty flag and any stale selection', () => {
    const dirty = withOneTable();
    const loaded = loadPlan(dirty, emptyPlan());
    expect(loaded.dirty).toBe(false);
    expect(loaded.selectedItemId).toBeNull();
    expect(loaded.plan.items).toEqual([]);
  });

  it('loading a plan keeps a selection that still exists', () => {
    const state = withOneTable();
    expect(loadPlan(state, state.plan).selectedItemId).toBe('tbl-1');
  });

  it('markSaved clears dirty without touching the plan', () => {
    const state = withOneTable();
    const saved = markSaved(state);
    expect(saved.dirty).toBe(false);
    expect(saved.plan).toBe(state.plan);
  });

  it('clears the message', () => {
    expect(clearMessage(withOneTable()).message).toBeNull();
  });
});

describe('save-time validation', () => {
  it('names the first few problems and counts the rest', () => {
    const message = describeValidationIssues([
      { path: 'items[0].shape', message: 'rect width and height must be positive numbers' },
      { path: 'items[1].seats', message: 'too many seats' },
      { path: 'items[2].id', message: 'item id is required' },
      { path: 'items[3].id', message: 'duplicate item id' },
    ]);
    expect(message).toContain('items[0].shape: rect width');
    expect(message).toContain('(and 1 more)');
  });

  it('says nothing when there is nothing wrong', () => {
    expect(describeValidationIssues([])).toBe('');
    const state = withOneTable();
    expect(withValidationIssues(state, [])).toBe(state);
  });

  it('records the refusal without touching the plan', () => {
    const state = withOneTable();
    const refused = withValidationIssues(state, [{ path: 'items', message: 'too many items' }]);
    expect(refused.message?.kind).toBe('error');
    expect(refused.message?.text).toContain('too many items');
    expect(refused.plan).toBe(state.plan);
  });
});
