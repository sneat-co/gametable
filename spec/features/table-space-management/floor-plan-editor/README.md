---
format: https://specscore.md/feature-specification
status: Draft
---

# Feature: Floor Plan Editor

> [SpecScore.**Studio**](https://specscore.studio): | [Explore](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/table-space-management/floor-plan-editor?op=explore) | [Edit](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/table-space-management/floor-plan-editor?op=edit) | [Ask question](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/table-space-management/floor-plan-editor?op=ask) | [Request change](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/table-space-management/floor-plan-editor?op=request-change) |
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

Free pointer dragging is explicitly **not** in this scope — see *Not Doing* on the source Idea, which sanctions a simple 2D grid layout for the MVP.

### REQ: single-writer-layout

For a venue with a real backend Space, the editor MUST be the single writer of the layout. It MUST NOT merge with, sync to, or seed itself from the browser-local table list, and any browser-local table data displayed elsewhere MUST be labelled as such.

The editor MUST NOT seed itself from `GET /v0/gametable/spaces/{spaceId}/summary`: that endpoint answers with The Gathering's hardcoded pilot tables for **any** space id, so seeding from it would show a venue somebody else's furniture. A venue with no saved plan renders an empty room.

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

- Free pointer dragging and concave outlines are deferred. Concave outlines need a seat-normal rule that convexity currently provides for free; that rule is the open design question, not the dragging.

---
*This document follows the https://specscore.md/feature-specification*
