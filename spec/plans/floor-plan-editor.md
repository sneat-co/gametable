---
format: https://specscore.md/plan-specification
status: Draft
---
# Plan: Floor Plan Editor

**Status:** Draft
**Source Feature:** table-space-management/floor-plan-editor
**Date:** 2026-09-01
**Owner:** alex
**Supersedes:** —

## Summary

Building the venue floor plan editor end to end: a reusable, domain-neutral
geometry-and-rendering core, a form-driven editor on top of it, a persisted
layout record on the venue's own Space, and the client integration that resolves
a real backend Space id and refuses to pretend when it cannot reach storage.

The layout record is deliberately thin. `REQ: physical-table-catalog` on the
parent Feature says a physical table is an `assetus` asset; this plan stores
only where that asset stands and where its seats are, joined by `tableId`.

## Approach

Four tasks, and the ordering is not arbitrary.

**The core comes first and knows nothing.** `web/src/plan-editor/` imports
nothing from GameTable and names nothing a table, because the same core is
meant to lay out rooms in CommunityCentrum and assets in Assetus. Building it
first, before any GameTable vocabulary exists to lean on, is what keeps that
true — retrofitting neutrality onto a module that grew up inside a host is
much harder than starting neutral.

**Everything above the transport is a pure function.** Geometry, the SVG
renderer, the edit operations and the editor's state machine all take values
and return values. That is what lets the whole feature be tested as strings in
vitest's default node environment: no jsdom, no new devDependency, no
`package-lock.json` churn in a repo whose CI runs `npm ci`.

**Backend and client can be built in parallel but not shipped in either order.**
Merging `web/` auto-deploys gametable.space; merging `backend/` does not deploy
anything, because the backend reaches production through a tag and a consumer
pin bump that are a deliberate human checkpoint. So the web deploy lands first
by construction, and must be *safe* while the routes are absent — which is what
task 4's honest-unavailable state and read-only preview are for.

**Scope cut, with authority.** No free pointer dragging and no concave outlines.
The source Idea's *Not Doing* line — "simple 2D grid/list layout is sufficient
for MVP" — is the authority. Convexity is not only a simplification: it is what
makes each edge's outward normal unambiguous, and therefore what makes automatic
seat placement correct without hand-editing.

**Code complete is not acceptance.** Tasks 1-4 are implementation and they are
done and merged. The acceptance criterion they serve —
`floor-plan-layout-persists-across-devices` — asserts that a colleague on
another device sees the same plan, and that cannot be true of a backend that is
not deployed. The floor plan routes reach production only through a backend tag
and a consumer pin bump, which is a deliberate human checkpoint, so task 5
exists to hold the AC open until it has actually been observed: tasks 1-4 name
the AC because they build toward it, but the plan is not done while task 5 is
blocked. Marking the AC verified on the strength of passing tests would be
exactly the kind of claim this project's spec discipline exists to prevent.

## Tasks

### Task 1: Domain-neutral plan geometry and renderer

**Id:** task-1
**Repository:** sneat-co/gametable
**Verifies:** table-space-management/floor-plan-editor#ac:floor-plan-layout-persists-across-devices
**Depends-On:** —
**Status:** complete

Build `web/src/plan-editor/` as a framework-agnostic module with zero GameTable
imports: the plan model with versioned JSON and convexity validation, pure
geometry (outlines, edge normals, arc-length seat distribution, rotation,
placement grid), and a string-returning SVG renderer that applies exactly one
rotation transform per item so seats follow their table for free.

### Task 2: Form-driven editor with no drag

**Id:** task-2
**Repository:** sneat-co/gametable
**Verifies:** table-space-management/floor-plan-editor#ac:floor-plan-layout-persists-across-devices
**Depends-On:** 1
**Status:** complete

Add the edit operations, the editor state machine and the editor markup: shape
presets, 15-degree rotation steps, typed positions and a placement grid,
click-to-place convex outlines with a readable rejection, and chair/bench
seating with automatic re-layout on every change. Every operation reachable from
the keyboard; the DOM wiring isolated to a single `mount` module so a host with
its own rendering can drive the state machine directly.

### Task 3: Persisted floor plan on the venue Space

**Id:** task-3
**Repository:** sneat-co/gametable
**Verifies:** table-space-management/floor-plan-editor#ac:concurrent-save-is-refused-not-merged
**Depends-On:** 1
**Status:** complete

Add `VenueFloorPlanDbo` as the GameTable space-module record — which is what
gives it membership authorization and a transaction from `dal4spaceus` — with
caps enforced in `Validate()`, and verified `GET`/`PUT` routes carrying an
`expectedUpdatedAt` compared inside the write transaction so a stale save is a
409 rather than an overwrite. The path `spaceId` is validated before it reaches
`dal4spaceus`, whose key builder panics on a malformed one.

### Task 4: Client integration and honest unavailable state

**Id:** task-4
**Repository:** sneat-co/gametable
**Verifies:** table-space-management/floor-plan-editor#ac:unreachable-storage-is-stated-not-guessed
**Depends-On:** 2, 3
**Status:** complete

Wire the editor into `/manage/venue/:venueSlug/floor-plan` above the generic tab
route that would otherwise claim it, resolve the venue's real backend Space id
(never a browser-minted `space-${slug}`), map the table-type drift in one
adapter at the API boundary, and render every transport failure as "storage is
not reachable" without asserting a cause the browser cannot see. Ship read-only
value in the same deploy: the Tables tab draws the venue's own tables through
the same renderer, labelled as browser-local.

### Task 5: Verify the layout survives a second device

**Id:** task-5
**Repository:** sneat-co/gametable
**Verifies:** table-space-management/floor-plan-editor#ac:floor-plan-layout-persists-across-devices
**Depends-On:** 4
**Status:** blocked

Observe the acceptance criterion against a deployed backend: one operator saves
a layout, a colleague who is a member of the same Space opens the editor in a
different browser and sees it, and a non-member is refused.

**Blocked on the backend release chain.** The floor plan routes are merged but
not deployed: production runs a tagged `backend/vX.Y.Z` that consumers pin, and
cutting that tag is a human checkpoint this plan does not own. Until it runs,
`GET`/`PUT .../floor_plan` are absent from the deployed API, the editor renders
its honest unreachable state, and this AC cannot be observed — by anyone, in
either direction. Nothing here is waiting on code.

## Open Questions

- Free pointer dragging and concave outlines are the next increment. Concave
  outlines need a seat-normal rule that convexity currently supplies for free;
  that rule is the open design question, not the dragging.
- Extraction of `web/src/plan-editor/` into a shared package is the follow-up to
  make at the **second** consumer (CommunityCentrum rooms or Assetus plans), not
  before: one consumer cannot tell a general seam from an accidental one.

---
*This document follows the https://specscore.md/plan-specification*
