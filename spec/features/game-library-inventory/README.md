---
format: https://specscore.org/feature-specification
status: Draft
---

# Feature: Game Library Inventory

> [SpecsCore.**Studio**](https://specscore.studio): | [Explore](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/game-library-inventory?op=explore) | [Edit](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/game-library-inventory?op=edit) | [Ask question](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/game-library-inventory?op=ask) | [Request change](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/game-library-inventory?op=request-change) |
**Status:** Draft
**Source Ideas:** gametable, game-library-inventory
**Supersedes:** —

## Summary

The physical board game library and equipment tracking system: game catalog, player counts, play duration, complexity ratings, condition grades (Mint, Good, Worn), missing piece logs, shelf locations, and customer game discovery menus.

## Problem

Board game cafés and gaming stores maintain hundreds of games. Physical boxes suffer wear and lost components. Customers spend valuable time asking staff for recommendations instead of browsing a structured digital menu tailored to their group size and available time.

## Behavior

### REQ: physical-game-records

Games and expansions MUST be stored as `assetus` assets (`category: 'game'`) carrying:
- Title, publisher, and edition;
- Player count range (e.g. 2–5 players, "Best with 4");
- Play duration (e.g. 45–60 min);
- Complexity rating (e.g. Light/Party, Medium/Strategy, Heavy);
- Shelf location (e.g. Shelf B3);
- Condition grade (`mint`, `good`, `worn`, `damaged`) and missing components notes.

### REQ: table-checkout-tracking

Staff MUST be able to assign a game box to a specific table (e.g. "Catan copy #2 $\rightarrow$ Table 4"), updating its status to `in_play` to prevent other guests from searching for it on the shelf.

### REQ: player-discovery-menu

The public venue portal MUST expose a searchable game menu with instant filters:
- "Games for [N] players"
- "Play time under [X] minutes"
- "Complexity (Casual vs Strategy vs Heavy)"
- "Available on shelf right now"

## Acceptance Criteria

### AC: game-asset-creation

Scenario: Operator logs a new board game into the library
Given a venue manager adding games
When they add *Wingspan* with 1–5 players and shelf location "A2"
Then the game is registered in Assetus and immediately searchable on the public game menu.

### AC: player-filter-accuracy

Scenario: A group of 6 players filters the game menu
Given 50 games in the library
When players select "6 players" and "Available now"
Then only games supporting 6+ players that are currently on the shelf are displayed.

## Open Questions

None at this time.

---
*This document follows the https://specscore.org/feature-specification*
