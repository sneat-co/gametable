---
format: https://specscore.org/feature-specification
status: Draft
---

# Feature: Floor Plan Editor

> [SpecsCore.**Studio**](https://specscore.studio): | [Explore](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/table-space-management/floor-plan-editor?op=explore) | [Edit](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/table-space-management/floor-plan-editor?op=edit) | [Ask question](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/table-space-management/floor-plan-editor?op=ask) | [Request change](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/table-space-management/floor-plan-editor?op=request-change) |
**Status:** Draft
**Source Ideas:** table-and-space-management
**Supersedes:** —

## Summary

The visual floor plan: where each table stands, which way it faces, and where its seats are — edited in the browser and stored on the venue's own Space record. Standard shapes and custom-drawn convex outlines, seating as chairs or benches, and a layout that survives the browser it was drawn in.

This Feature owns the **layout** and nothing else. What a table *is* — its name, dimensions, condition and attached equipment — belongs to the parent's `REQ: physical-table-catalog`, which says a table is an `assetus` asset. A second copy of those attributes here would be a second truth that drifts, so a placement carries only a `tableId` that joins back to the asset.

## Problem

A venue's tables already exist as records. Where they *stand* does not exist anywhere at all.

That gap is not cosmetic. An operator allocating a Kill Team night needs to know that the two 6x4 tables are the ones against the far wall with room to walk between them; a tournament organiser calling pairings needs table numbers that map to a room a stranger can navigate; a player arriving for the first time needs to be told where to sit in a way that means something. Today all of that lives in the manager's head and is re-explained every week.

The list view cannot answer any of it, because a list has no geometry. A picture of the room can — but only if it is the *venue's* room. A generic diagram is decoration; a diagram that says "Table 7 is the round one in the corner, and it seats six" is an operational fact.

There is a second problem underneath. The layout has to be the same layout for everyone who opens it. GameTable's existing table list is `localStorage`-backed, which means it is one operator's private copy on one device. A floor plan drawn once and then invisible to the colleague opening the rota on their own laptop is worse than no floor plan, because it looks shared and is not.

## Behavior

### REQ: layout-only-record

The stored floor plan MUST be layout only. A `TablePlacement` MUST carry the position, rotation, outline and seats of one table plus the `tableId` that joins to its `assetus` asset, and MUST NOT duplicate the asset's own attributes (name beyond a display label, dimensions, capacity, condition, equipment). The parent Feature's `REQ: physical-table-catalog` remains the single definition of what a table is.

### REQ: shape-presets-and-custom-outlines

An operator MUST be able to give a table its outline from a preset — square, rectangle with an explicit width and height, round with an explicit diameter, or booth — or by drawing one, placing its corners one click at a time.

A custom outline MUST be **convex**, validated by cross-product sign both in the browser and on the server. A click that would make the outline concave MUST be refused with a reason the operator can read, and the outline drawn so far MUST be preserved rather than silently repaired.

Convexity is a correctness constraint, not a simplification: on a convex outline the outward normal of every edge is unambiguous, which is precisely what allows seats to be placed automatically and correctly without hand-editing each one.

### REQ: automatic-seat-layout

Seats MUST be derived from the outline by **arc length**: each seat takes an equal share of the perimeter and sits at the middle of its share, offset outward along the normal of the edge it lands on. A seat MUST be either a `chair` (one person) or a `bench` (a shared run along one edge); a bench MUST be clamped to stay within the edge it occupies.

Operators MUST be able to change the seat count, switch the whole run between chairs and benches, and add or remove individual seats. Every such change MUST re-derive the layout, so the seating is always a function of the outline rather than a hand-maintained list that can drift away from it.

### REQ: form-driven-editing

Every editing operation MUST be reachable without a pointing device: shape from a select, dimensions from number inputs, rotation from a select of 15° steps, and position from X/Y number inputs. A placement grid MAY be offered as a pointer convenience, and a custom outline is drawn by clicking, but neither may be the only route to an operation.

The form is the floor and not the ceiling. A pointer gesture MAY be added over it, but MUST NOT become the only way to reach a result — see `REQ: pointer-drag-with-keyboard-parity`.

### REQ: pointer-drag-with-keyboard-parity

An operator MAY move a table by dragging it, and every position a drag can reach MUST also be reachable from the keyboard. Arrow keys on a focused table MUST move it by the same step a drag snaps to, **and MUST snap the resulting position the same way** — an absolute snap, not a relative offset. A relative nudge would preserve whatever offset the item started with, and items routinely start off-lattice: a placement cell on the default 8×6 grid over an 800-unit floor puts a table at y = 66.67, and a clamped table sits wherever its own outline stops it. Two lattices that agree only for items already on one are not parity.

A drag MUST NOT consume a modifier the browser or the operating system owns. Only Shift (the coarse step) is the editor's; Alt, Control and Meta arrow combinations MUST be left alone, since they are Back and document navigation.

Moving an item MUST produce an announcement an assistive technology can read. An item's accessible name carries its label and seat count but no position, so an arrow-key move is otherwise silent, and a screen-reader user cannot distinguish a move from a table already against a wall.

A drag MUST NOT begin until the pointer has travelled a small threshold, and a completed drag MUST NOT also register as a click. Below the threshold a press is a selection: an operator who taps a table to select it MUST NOT thereby move it, mark the plan dirty, or place a stray outline vertex.

A drag MUST update the dragged item alone while it is in progress. It MUST NOT re-render the editor per pointer move, and it MUST commit exactly one position change when the pointer is released — one dirty transition and one change notification for one gesture. A gesture that ends where it began MUST NOT mark the plan dirty at all; nor MUST a nudge against a wall that could not move the item.

A gesture MUST be abandoned rather than committed whenever the ground moves under it: a host replacing the plan, the availability, the saving or conflict state; the browser taking the pointer capture back; `pointercancel`; or the operator pressing Escape. Each of those either re-renders (detaching the node the drag is moving) or ends the gesture without a release, and a drag that survived one would commit a position computed against a state that no longer exists. Abandoning MUST restore the item to where it started.

A lost pointer capture MUST end the drag. If it does not, no later drag can start, and the editor loses dragging for the rest of the session with no visible cause.

Dragging MUST be gated on the same availability as every other editing operation. When the stored plan cannot be read the editor MUST NOT offer a drag, and MUST NOT display an instruction to drag.

### REQ: whole-outline-stays-on-the-floor

Every route to a position — a typed X/Y, a clicked placement cell, an arrow-key nudge, a completed drag — MUST clamp against the item's **rotated outline**, not its origin, so no part of the furniture is placed through a wall. A rotation MUST re-apply that clamp, and so MUST a reshape: both change how much floor the outline covers, and a route that skips the clamp can reach a position no move could.

An item larger than the floor in an axis MUST be centred on that axis rather than pushed against one wall. Loading a stored plan MUST NOT clamp: an existing layout is shown as it was saved, and only an explicit move rewrites a position.

### REQ: touch-target-minimum

Every interactive control in the editor's **panel** — buttons, number inputs, selects, the item list — MUST present a touch target of at least 44 CSS pixels in both dimensions. That panel is a dense stack of controls, so an undersized target is bounded by *other* undersized targets and a missed tap does not do nothing, it does something else.

Targets **on the canvas** are exempt, and the exemption is stated rather than assumed: an item's drawn size is its real size in plan units scaled to the viewport, so a 120-unit table on a 1200-unit plan is about 34 CSS pixels on a phone. Enforcing 44 there would mean drawing furniture at a size it is not, which is the one thing a floor plan may not do. Instead, every canvas gesture MUST have a panel-side equivalent that does meet the minimum: the item list selects any item, and the X/Y inputs, the arrow keys and the rotation select move and turn it. An operator who cannot hit a table can still edit it.

The placement grid is a pointer convenience with no keyboard equivalent of its own, which is permitted by `REQ: form-driven-editing` precisely because the typed position reaches every result it can.

### REQ: single-writer-layout

For a venue with a real backend Space, the editor MUST be the single writer of the layout. It MUST NOT merge with, sync to, or seed itself from the browser-local table list, and any browser-local table data displayed elsewhere MUST be labelled as such.

A read-only surface that draws the stored plan (the operator dashboard's Tables tab) MUST resolve the Space id through the real-id resolver, MUST label what it is showing, and MUST NOT blend stored placements with browser-local tables in one picture. When the stored plan reads successfully it REPLACES the browser-local preview — including when it is empty, which is stated rather than papered over with demo furniture. When the read fails the browser-local preview stands unchanged, because a missing route, a CORS rejection and a network failure are indistinguishable and none of them is evidence about the venue's layout.

The editor MUST NOT seed itself from a venue's own tables read anywhere else in this product. `GET /v0/gametable/spaces/{spaceId}/summary` was the concrete case this rule was written against: `botapp.ListTables` ignored the space id it was given and the route answered with The Gathering's hardcoded pilot tables for **any** venue, so seeding the editor from it would have shown one venue somebody else's furniture. The W4′ venue-bot-route security fix deleted that route outright (`backend/v0.5.0`) rather than authenticate a lie, so there is no longer a `summary` endpoint to seed from by accident — the rule stays written down so a future one is not added without reading this paragraph first. A venue with no saved plan renders an empty room.

### REQ: real-space-resolution

The venue's backend Space id MUST be resolved from a real source — the id returned by an actual registration, or an exact title match among the Spaces the signed-in operator manages. A `space-${slug}` value minted by the browser-local venue registry MUST NEVER be sent to the API. When no real id resolves, the editor MUST say the venue is not registered and MUST disable saving.

### REQ: authenticated-floor-plan-routes

`GET` and `PUT /v0/gametable/spaces/{spaceId}/floor_plan` MUST verify the request before doing any work, with authentication required. The path `spaceId` is an untrusted lookup key; the authorization decision belongs to the space worker, which checks the signed-in user against the Space's member list. A caller who is not a member MUST be refused.

### REQ: optimistic-concurrency

A `PUT` MUST carry the `updatedAt` the editor loaded, the stored record MUST be re-read inside the write transaction, and a mismatch MUST be refused with `409` rather than overwriting. The editor MUST offer to reload rather than retrying the write.

### REQ: honest-unavailable-state

When floor plan storage cannot be reached, the editor MUST say that saving is not possible and MUST NOT assert a cause. A missing route, a CORS rejection and a network failure are indistinguishable to a browser, so no specific explanation may be claimed.

### REQ: stored-plan-caps

A stored plan MUST be capped at 300 placements, 64 seats per placement and 32 vertices per custom outline, enforced identically in the browser and on the server so an operator is told before the round trip rather than after it.

## Acceptance Criteria

### AC: floor-plan-layout-persists-across-devices

Scenario: An operator's layout is there for a colleague on another device
Given a venue registered on the Sneat backend, with a real Space id
And an operator who is a member of that Space
When the operator places three tables, rotates one by 45°, draws a custom four-corner outline for a fourth, sets it to six chairs, and saves
Then the plan is stored on the venue's own Space record
And a colleague who is a member of the same Space, opening the editor in a different browser, sees the same four tables in the same positions with the same rotations and the same seats
And a person who is not a member of that Space is refused.

### AC: concurrent-save-is-refused-not-merged

Scenario: Two operators edit the same plan
Given two operators who both loaded the venue's floor plan at the same version
When the first saves, and then the second saves
Then the second save is refused with a conflict
And the first operator's plan is unchanged
And the second operator is offered a reload rather than a retry.

### AC: a-table-moves-the-same-way-by-pointer-and-by-keyboard

Scenario: The same move, made two ways
Given an editor whose stored plan was read successfully
And a table at a known position
When the operator presses on the table, moves the pointer three move-steps to the right and releases
Then the table has moved three steps right, snapped onto the move-step lattice
And the plan is marked dirty exactly once
When the operator instead focuses the table with Tab and presses the right arrow three times
Then the table reaches the same position it reached by dragging
And a press that moves the pointer less than the drag threshold selects the table without moving it
And a table dragged towards a wall stops with its whole rotated outline still on the floor.

### AC: the-editor-offers-no-gesture-it-cannot-perform

Scenario: The backend cannot be reached
Given a venue whose floor plan storage is not reachable
When the operator opens the editor
Then no instruction to drag a table is shown
And pressing on a table does not move it
And the arrow keys do not move it
And clicking a placement cell does not move it
And the reason nothing can be changed is the one already stated by `AC: unreachable-storage-is-stated-not-guessed`.

### AC: unreachable-storage-is-stated-not-guessed

Scenario: The floor plan routes are not deployed yet
Given a venue with a real Space id
And a backend where the floor plan routes are not reachable
When the operator opens the editor
Then they are told that floor plan storage is not reachable and nothing can be saved
And no specific cause is asserted
And no other venue's tables are shown in place of the missing plan.

## Reuse

The geometry, renderer and edit operations live in `web/src/plan-editor/`, a module that imports nothing from GameTable and names nothing a table. A plan holds ITEMS; table semantics live in a host adapter at the API boundary.

This is deliberate and was asked for: the same core is intended to lay out **rooms in CommunityCentrum** and **assets in Assetus**, adopted through a thin wrapper rather than a fork. Extraction into a shared package is the follow-up to make at the *second* consumer, not before — one consumer cannot tell a general seam from an accidental one.

## Open Questions

- Concave outlines remain deferred. They need a seat-normal rule that convexity currently provides for free; that rule is the open design question.
- Seat dragging is not offered. Seats are a function of the outline (`REQ: automatic-seat-layout`), so an individually dragged seat would be erased by the next shape or count change unless the model gains a per-seat override — which is a modelling decision, not a gesture.
- Rendering the stored plan on the **public** venue portal is blocked on two separate builds, both recorded as decisions: a public read endpoint with a per-venue publish flag and a visitor projection (`spec/decisions/0007`), and a claimed, unique, stored venue slug with a public resolve route (`spec/decisions/0008`). Neither is scheduled, and neither may be worked around by relaxing `REQ: authenticated-floor-plan-routes`.
- The drag caches the SVG's inverted screen matrix at pointerdown. The invariant it needs is that the SVG neither **moves nor resizes** under the pointer, and only two of the three ways to break that are closed. A host re-render is handled — every entry point on the editor handle abandons a live drag first. The other two are not: `touch-action: none` stops a touch scroll, but pointer capture does **not** suppress a wheel or trackpad scroll, and a viewport resize mid-drag (a mobile URL bar collapsing) changes the matrix's *scale*, not just its offset, which would skew the whole gesture rather than merely offset it. Neither has been observed. The fix, if either is, is a `scroll`/`resize` listener that re-reads the matrix — not `getScreenCTM()` per pointermove, which forces layout sixty times a second.

---
*This document follows the https://specscore.org/feature-specification*
