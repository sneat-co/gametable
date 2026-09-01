// A framework-agnostic 2D plan editor: geometry, an SVG renderer, a form-driven
// state machine and an optional DOM mount.
//
// NOTHING in this directory imports GameTable state, router, views or API
// clients, and nothing in it names a table, a room or an asset. A plan holds
// ITEMS; what an item means is the host's business. That is deliberate — the
// same core is meant to lay out rooms in CommunityCentrum and assets in
// Assetus, adopted through a thin wrapper rather than a fork.
//
// Extraction into a shared package is the follow-up to make at the SECOND
// consumer, not before: one consumer cannot tell a general seam from an
// accidental one.

export * from './model.ts';
export * from './geometry.ts';
export * from './presets.ts';
export * from './operations.ts';
export * from './render.ts';
export * from './editor-state.ts';
export * from './editor-view.ts';
export * from './mount.ts';
