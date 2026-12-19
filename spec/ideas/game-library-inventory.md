---
format: https://specscore.org/idea-specification
status: Specifying
---

# Idea: Game Library Inventory

**Status:** Specifying
**Date:** 2026-08-18
**Owner:** alex
**Promotes To:** game-library-inventory
**Supersedes:** —
**Related Ideas:** extends:gametable

## Problem Statement

How might board game cafés, gaming stores, and clubs track their physical game library (titles, copies, expansions, condition, missing parts) and help guests discover the right game to play on their table?

## Context

Board game cafés maintain libraries of 200–1,000+ games. Games experience wear and tear, missing pieces, or misplaced boxes. Guests often struggle to pick a game matching their group size and available time without extensive staff guidance.

## Recommended Direction

Expose a game library management and discovery system powered by `assetus`, enriched with player counts, play times, complexity weights, condition grades, and shelf locations. Provide guests with a searchable public game menu on their phones.

## Alternatives Considered

- Using generic barcode inventory tools (Libib) or standalone BGG links. Rejected: disconnected from table status and venue operations.

## MVP Scope

1. Game catalog with title, player counts (min/max), duration, complexity, and shelf location.
2. Condition grade tracking (Mint, Good, Worn) and missing parts notes.
3. Search and filter for players ("Find games for 4 players under 60 minutes").
4. Check-out / in-play assignment to specific tables.

## Not Doing (and Why)

- Full manual rulebook ingestion — link to official PDF rulebooks and video tutorials instead.

## Key Assumptions to Validate

| Tier | Assumption | How to validate |
|------|------------|-----------------|
| Must-be-true | `assetus` can store physical game items and condition logs. | Verify Assetus asset category and history. |

## SpecScore Integration

- **Promotes to:** `game-library-inventory`
- **Dependencies:** `assetus`

## Open Questions

None at this time.

---
*This document follows the https://specscore.org/idea-specification*
