---
format: https://specscore.md/idea-specification
status: Specifying
---

# Idea: Table and Space Management

**Status:** Specifying
**Date:** 2026-08-18
**Owner:** alex
**Promotes To:** table-space-management, table-space-management/floor-plan-editor
**Supersedes:** —
**Related Ideas:** extends:gametable

## Problem Statement

How might gaming venue operators configure their physical gaming spaces, manage table capacities and layouts (including standard 4-tops, 6x4 wargaming tables, and private RPG rooms), and prevent double-bookings between casual walk-ins, reservations, and scheduled events?

## Context

Physical tables are the core revenue-generating and space-limiting asset in gaming venues. Different game genres require distinct table dimensions (a 40k wargame requires 6x4 feet, a board game requires a 4-top, an RPG requires a private quiet table). Generic restaurant booking tools do not understand table shapes or multi-hour gaming sessions.

## Recommended Direction

Expose a visual table and room configuration system powered by `bookius` (`book-online.app`), allowing operators to define rooms, tables, dimensions, seating capacity, and booking rules (duration vs session vs cover fee).

## Alternatives Considered

- Using generic restaurant booking SaaS (ResDiary, OpenTable). Rejected: lacks gaming table dimensions and multi-hour session models.

## MVP Scope

1. Room and zone definition (e.g. Main Hall, Wargaming Floor, RPG Room).
2. Table creation with dimensions, shapes, and seat counts.
3. Live table status indicator (`available`, `reserved`, `in_play`, `maintenance`).
4. Table booking and walk-in assignment.

## Not Doing (and Why)

- Full 3D architectural CAD modeling — simple 2D grid/list layout is sufficient for MVP.
- Free pointer dragging of tables and seats, and concave outlines, in the first floor plan editor. The line above is the authority for that cut: a form-driven 2D layout — shape presets, typed dimensions, 15-degree rotation steps, typed or clicked positions, click-to-place convex outlines — is what "simple 2D grid layout" means here, and it has the side benefit of being fully keyboard operable. Dragging and concave outlines are a later increment.

## Key Assumptions to Validate

| Tier | Assumption | How to validate |
|------|------------|-----------------|
| Must-be-true | `bookius` can represent custom table metadata (shape, dimensions). | Check Bookius resource attributes. |

## SpecScore Integration

- **Promotes to:** `table-space-management`, `table-space-management/floor-plan-editor`
- **Dependencies:** `bookius`

## Open Questions

None at this time.
