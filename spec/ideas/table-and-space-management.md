---
format: https://specscore.org/idea-specification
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
- **Seat dragging and concave outlines.** Seats are derived from the outline by arc length and are not individually positionable; a concave outline needs a seat-normal rule that convexity currently supplies for free, and that rule — not the dragging — is the open design question.
- ~~Free pointer dragging of tables~~ — **done, second increment.** The first floor plan editor deliberately shipped without it, on the authority of the line above: a form-driven 2D layout (shape presets, typed dimensions, 15-degree rotation steps, typed or clicked positions, click-to-place convex outlines) is what "simple 2D grid layout" means here, and building it first made every operation keyboard-operable by construction. Table dragging was then added ON TOP of that, not instead of it: a pointer drag, an arrow-key nudge, a clicked placement cell and a typed X/Y all end at the same clamp, so the pointer route reaches nothing the keyboard cannot. The cut is what made adding it cheap and safe; keeping the form is what keeps it accessible.

## Key Assumptions to Validate

| Tier | Assumption | How to validate |
|------|------------|-----------------|
| Must-be-true | `bookius` can represent custom table metadata (shape, dimensions). | Check Bookius resource attributes. |

## SpecScore Integration

- **Promotes to:** `table-space-management`, `table-space-management/floor-plan-editor`
- **Dependencies:** `bookius`

## Open Questions

None at this time.

---
*This document follows the https://specscore.org/idea-specification*
