---
format: https://specscore.org/feature-specification
status: Draft
---

# Feature: Competitions and Tournaments

> [SpecsCore.**Studio**](https://specscore.studio): | [Explore](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/competitions-and-tournaments?op=explore) | [Edit](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/competitions-and-tournaments?op=edit) | [Ask question](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/competitions-and-tournaments?op=ask) | [Request change](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/competitions-and-tournaments?op=request-change) |
**Status:** Draft
**Source Ideas:** gametable, competitions-and-tournaments
**Supersedes:** —

## Summary

The tournament and competitive league operations system: single-elimination knockout, round-robin formats, entrant seeding, automatic match table number assignment, retry-safe score entry, immutable results with auditable adjudication, and public mobile brackets.

## Problem

Running in-store tournaments on paper or spreadsheets results in bracket drift, disputed match outcomes, and players constantly crowding the desk asking "What table am I on?". Point-tool bracket generators don't know about physical venue tables or store member profiles.

## Behavior

### REQ: competios-engine-integration

Tournament formats, bracket generation, and match state MUST be executed through the `competios` competition engine:
- Single-elimination knockout (including bye handling);
- Complete round-robin with head-to-head tie-break ladders;
- Immutable ordered result entry;
- Appended adjudication actions (void, replay, forfeit) for dispute resolution.

### REQ: physical-table-pairing-allocation

When a tournament round is generated, GameTable MUST assign each match pairing to a specific physical table number (e.g. "Match 1: Alex vs Brian $\rightarrow$ Table 3; Match 2: Ciara vs David $\rightarrow$ Table 4").

### REQ: live-mobile-tournament-view

Players and spectators MUST be able to view live tournament fixtures, assigned match tables, and standings on any smartphone browser without logging in.

### REQ: official-sanction-coexistence

When a tournament is an official sanctioned event (e.g. Magic Prerelease or FIDE rated chess), GameTable MUST display the official event code (EventLink) or provide TRF export without attempting to replace the official federation record.

## Acceptance Criteria

### AC: bracket-allocates-tables

Scenario: A knockout tournament round is locked
Given 8 enrolled players and Tables 1–4
When the tournament is locked and Round 1 is generated
Then 4 matches are created, each assigned to Tables 1, 2, 3, and 4 respectively.

### AC: score-entry-advances-bracket

Scenario: An arbiter enters a match score
Given an active knockout match on Table 2
When the score is submitted
Then the winner advances to the semifinals in the public bracket immediately.

## Open Questions

None at this time.

---
*This document follows the https://specscore.org/feature-specification*
