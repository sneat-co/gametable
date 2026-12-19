---
format: https://specscore.org/feature-specification
status: Draft
---

# Feature: Table and Space Management

> [SpecsCore.**Studio**](https://specscore.studio): | [Explore](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/table-space-management?op=explore) | [Edit](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/table-space-management?op=edit) | [Ask question](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/table-space-management?op=ask) | [Request change](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/table-space-management?op=request-change) |
**Status:** Draft
**Source Ideas:** gametable, table-and-space-management
**Supersedes:** —

## Summary

The physical room, zone, and table management engine: table numbers, shapes, dimensions, seating capacity, live status (`available`, `reserved`, `in_play`, `maintenance`), and reservation scheduling.

## Contents

| Child | Description |
|---|---|
| [floor-plan-editor](floor-plan-editor/README.md) | The visual floor plan: where each table stands, which way it faces, and where its seats are — standard shapes and custom-drawn convex outlines, chairs and benches, stored on the venue's own Space record so the layout survives the browser it was drawn in. |

## Problem

Gaming spaces have heterogeneous physical tables (standard 4-tops, 6x4 wargaming tables with terrain, private RPG rooms) and varied booking rules (per-hour, per-session, or table cover fee). Without visual table management, staff double-book tables or allocate 6x4 tables to 2-player card games while 40k players wait.

## Behavior

### REQ: physical-table-catalog

Each physical table MUST be created and stored as an `assetus` asset (`category: 'table'`) scoped to the venue Space. Operators MUST be able to define rooms/zones (e.g., "Main Board Game Floor", "Wargaming Mezzanine", "The Dungeon RPG Room") and configure individual table assets with:
- Table number / name (e.g. "Table 1", "Wargame Alpha");
- Asset category: `category: 'table'`;
- Table type & dimensions (e.g., `standard_4x4`, `wargame_6x4`, `rpg_round`);
- Seating capacity (e.g. 2, 4, 6, 8 seats);
- Attached equipment assets (e.g., neoprene mat, terrain set, dice trays);
- Condition grade (`Mint`, `Good`, `Worn`).

### REQ: table-state-lifecycle

A table MUST transition through well-defined operational states:
1. `available`: Open for walk-ins or assignment;
2. `reserved`: Allocated to an upcoming booking or scheduled event night;
3. `in_play`: Currently occupied with an active game session;
4. `maintenance`: Out of service.

### REQ: booking-engine-integration

Table reservations MUST be executed via `bookius` (`book-online.app`) contracts, supporting duration-based slots (e.g. 2 hours) and event session blocks (e.g. 6:00 PM – 10:30 PM).

## Acceptance Criteria

### AC: table-configuration-persists

Scenario: Operator creates a 6x4 wargaming table
Given a venue in setup mode
When the operator adds Table 7 with type `wargame_6x4` and capacity 2
Then the table appears in the floorplan and is available for wargaming match assignments.

### AC: table-status-updates-on-checkin

Scenario: Staff checks in a reserved group
Given a table in `reserved` status for an evening booking
When staff taps "Check In" on the operator console
Then the table status transitions to `in_play` and the session timer starts.

## Open Questions

None at this time.

---
*This document follows the https://specscore.org/feature-specification*
