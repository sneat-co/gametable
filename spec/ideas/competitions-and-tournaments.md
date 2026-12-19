---
format: https://specscore.org/idea-specification
status: Specifying
---

# Idea: Competitions and Tournaments

**Status:** Specifying
**Date:** 2026-08-18
**Owner:** alex
**Promotes To:** competitions-and-tournaments
**Supersedes:** —
**Related Ideas:** extends:gametable

## Problem Statement

How might gaming venue operators run physical tournaments (TCG tournaments, board game competitions, wargaming leagues) with verified results integrity, clear bracket progression, and physical match table allocations, without bracket drift or disputed scores?

## Context

Tournaments in physical game stores are high-stakes for players and organizers. Using spreadsheets or disposable brackets often leads to state drift, accidental overwrites, and disputed outcomes. Furthermore, generic tournament tools don't assign matches to physical venue tables (e.g. Table 1, Table 2).

## Recommended Direction

Integrate `competios` offline tournament engine (single-elimination knockout, round-robin, retry-safe writes, immutable results, explicit void/replay/forfeit adjudication) and link tournament round pairings directly to the venue's physical table numbers.

## Alternatives Considered

- Using Challonge or Toornament. Rejected: detached from venue physical tables, member profiles, and event calendar.

## MVP Scope

1. Tournament setup with format selection (knockout, round-robin).
2. Entrant list management with manual or random seeding.
3. Automatic match table allocation (Pairing A vs B $\rightarrow$ Table 3).
4. Score and match result recording with adjudication trail.
5. Live public mobile bracket and standings page.

## Not Doing (and Why)

- Full Swiss pairing math for 100+ players — fast-follow in Competios Task 8; pilot uses knockout and round-robin.
- Official MTG rating submission — hard-glue to Wizards EventLink.

## Key Assumptions to Validate

| Tier | Assumption | How to validate |
|------|------------|-----------------|
| Must-be-true | `competios` can provide the underlying bracket generation and immutable results storage. | Validate against Competios offline engine routes. |

## SpecScore Integration

- **Promotes to:** `competitions-and-tournaments`
- **Dependencies:** `competios`

## Open Questions

None at this time.

---
*This document follows the https://specscore.org/idea-specification*
