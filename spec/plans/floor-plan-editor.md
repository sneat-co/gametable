---
format: https://specscore.org/plan-specification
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

**Scope cut, with authority — and then paid back.** Tasks 1-4 shipped with no
free pointer dragging and no concave outlines, on the authority of the source
Idea's *Not Doing* line ("simple 2D grid/list layout is sufficient for MVP").
Convexity is not only a simplification: it is what makes each edge's outward
normal unambiguous, and therefore what makes automatic seat placement correct
without hand-editing.

Task 6 adds the dragging, and the order turned out to matter more than it looked.
Because every operation already existed as a pure state function with a form
control in front of it, the drag had somewhere to land: it is a DOM layer that
computes a candidate position and calls the same `setSelectedPosition` the
number inputs call. Nothing about keyboard reachability had to be retrofitted,
because nothing was taken away. Concave outlines stay cut — they need a
seat-normal rule that convexity supplies for free, and that rule is the open
question, not the gesture.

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

**Blocked on the backend release chain, one link shorter than it was.** The tag
half is now done: `spec/decisions/0006` turned version bumping on, and merging it
cut **`backend/v0.4.0`** — the first published version containing
`GET`/`PUT .../floor_plan`. Before that the routes were in no tag at all, so no
consumer could pin them no matter how many times `backend/` merged.

What remains is not this repository's to do: `sneat-go` (pinned `v0.3.0`) and
`sneat-bots` (pinned `v0.1.0`) have to bump to `v0.4.0` and be deployed. Until
they are, the routes are absent from the deployed API, the editor renders its
honest unreachable state, and this AC cannot be observed — by anyone, in either
direction. Still nothing here is waiting on code.

### Task 6: Pointer dragging, with the keyboard reaching everywhere it does

**Id:** task-6
**Repository:** sneat-co/gametable
**Verifies:** table-space-management/floor-plan-editor#ac:a-table-moves-the-same-way-by-pointer-and-by-keyboard, table-space-management/floor-plan-editor#ac:the-editor-offers-no-gesture-it-cannot-perform
**Depends-On:** 2
**Status:** complete

Move a table by dragging it, by arrow keys on a focused table, or by clicking a
placement cell — all three landing on the same clamp and the same move step.

The drag captures the pointer on the MOUNT element, because `render()` replaces
`el.innerHTML` and the mount is the only node that survives a state change. It
caches the SVG's inverted screen matrix once at pointerdown, mutates the dragged
group's `transform` directly while the pointer moves, and calls the state machine
exactly once on release — one dirty transition and one `onChange` for one
gesture, rather than sixty of each. A four-pixel threshold keeps a tap a
selection, and a completed drag suppresses the click that follows it, so a drag
cannot also place a vertex or trigger a cell placement.

This task also closed a live wave-1 defect. `placeSelectedAtCell` was written and
tested in task 2 and then never called from anywhere: the renderer drew the grid,
tagged every cell with `data-plan-cell`, and no handler read it. Three halves of
a feature, all green in CI, reachable by nobody.

Clamping moved from the item ORIGIN to the item's ROTATED OUTLINE, in
`setItemPosition` — so the typed X/Y, the cell click, the nudge and the drag all
agree about where the room ends, and a rotation re-applies it rather than letting
a table be turned through a wall a drag could not have pushed it through.

**Honest value line.** Editing is gated on `availability === 'ready'`, which
requires a successful `GET .../floor_plan`. That gate is NOT weakened for
dragging — a plan that could not be read must not be edited, because a position
saved against a plan the operator was never shown is how a stored layout gets
silently overwritten.

Measured against the deployed API on 2026-09-02:

    GET https://api.sneat.cloud/v0/gametable/spaces/{id}/floor_plan  -> 404
    GET https://api.sneat.cloud/v0/gametable/spaces/{id}/summary     -> 200

The route is absent, not failing. So on the deployed site today NONE of this is
reachable:
every operator sees the honest unreachable state and an editor that offers no
drag instruction, exactly as `AC: the-editor-offers-no-gesture-it-cannot-perform`
requires. It becomes visible when a consumer pins `backend/v0.4.0` (cut by
`spec/decisions/0006`) and deploys. This task is complete; the value is deferred,
and saying so is the point.

**`/summary`'s `200` above is a snapshot of that day's deployed pin, not a
standing route.** It had no caller anywhere — not in this repository, not in
`sneat-bots`, not in `sneat-go` — and it answered with The Gathering's
compiled-in tables for any space id, which is exactly what `REQ:
single-writer-layout` already forbade the editor from seeding itself off. The
W4′ venue-bot-route security fix deletes it from source entirely rather than
authenticate a lie; squashed as `feat(backend)!:` for the exported break it
carries alongside it, merging that change cuts `backend/v0.5.0` — the first
tag without `/summary` in it. Once a consumer bumps past `v0.4.0` and
redeploys, that second row reads `404` too.

### Task 7: The dashboard draws the venue's own stored plan

**Id:** task-7
**Repository:** sneat-co/gametable
**Verifies:** table-space-management/floor-plan-editor#ac:unreachable-storage-is-stated-not-guessed
**Depends-On:** 4, 6
**Status:** complete

The operator console's Tables tab resolves the venue's real Space id through
`resolveVenueSpaceId` — never the browser-minted `space-${slug}` the console
hands out — and, when the `GET` succeeds, replaces the browser-local preview with
the stored plan drawn through the same renderer, labelled as the venue's saved
layout.

Every other outcome leaves the labelled demo preview exactly as it was, which is
the honest answer in each case: "not registered" and "could not check which
venues you manage" are not evidence about a layout, and a transport failure is
indistinguishable from a missing route. The single exception is an UNREADABLE
stored record — the one failure the browser genuinely knows about — which adds a
notice saying a record exists and that the picture below it is not that record.

A successful read of an EMPTY plan still replaces the preview. Once this browser
can see the venue's real record, showing demo furniture in its place would be
strictly less true than showing an empty room and saying no layout is saved yet.

The read is cached per venue slug for the page load, and every DOM write
re-checks the slug stamped on the panel. Both are consequences of
`attachOperatorEvents` being re-invoked from a dozen places in the console:
without the cache, adding a table fires two authenticated requests and flickers
the panel stored → demo → stored; without the slug check, switching venue while
a read is in flight lets one venue's layout land on another venue's page, under
a label saying it is stored and real.

The public venue portal is deliberately NOT part of this task; see the two
decisions under *Open Questions*.

### Task 8: Adversarial review of tasks 6 and 7

**Id:** task-8
**Repository:** sneat-co/gametable
**Verifies:** table-space-management/floor-plan-editor#ac:the-editor-offers-no-gesture-it-cannot-perform
**Depends-On:** 6, 7
**Status:** complete

`mount.ts` is untestable here by construction — the repo runs vitest in the node
environment with no jsdom, deliberately, and this plan's *Approach* explains
why. So the DOM layer is reviewed by reading rather than by running, and that
review is a task rather than an afterthought.

It earned its place. Beyond the two cross-venue and gate-timing defects found
during implementation, it turned up: the availability gate being checked at
pointerdown but not at commit, so a Save that failed mid-drag left the release
writing into a plan the editor had just declared unwritable; no handle method
cancelling a live drag, so `setPlan` could take a stale gesture's coordinates
into a freshly loaded plan; no `lostpointercapture` handler, which would have
disabled dragging for the rest of a session with no visible cause; a sticky
click-suppression flag that could swallow a keyboard-activated Save; arrow keys
consuming Alt+Left and Cmd+Left, i.e. Back; a reshape that skipped the clamp
rotation had just gained; and a "keyboard reaches the same lattice as a drag"
claim in three artifacts that was false — the nudge was relative where the drag
snapped absolutely — guarded by a test that asserted 300 + 30 is a multiple of
10 and would have passed with the parity permanently broken.

The last one is the reason this is written down. A wrong test is worse than no
test: it converts an unverified claim into a verified-looking one, and three
spec artifacts had already been written on the strength of it.

## Open Questions

- Concave outlines are the remaining geometry increment. They need a seat-normal
  rule that convexity currently supplies for free; that rule is the open design
  question.
- The **public** portal render is blocked on two builds, each recorded as its own
  decision: `spec/decisions/0007` (the read route stays authenticated; a public
  read surface is a new endpoint with a publish flag and a visitor projection)
  and `spec/decisions/0008` (a public slug does not resolve to a Space id; the
  resolver is operator-only until a claimed, unique, stored slug exists). Neither
  may be worked around by relaxing the route's authentication.
- Extraction of `web/src/plan-editor/` into a shared package is the follow-up to
  make at the **second** consumer (CommunityCentrum rooms or Assetus plans), not
  before: one consumer cannot tell a general seam from an accidental one.

---
*This document follows the https://specscore.org/plan-specification*
