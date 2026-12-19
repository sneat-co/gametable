---
format: https://specscore.org/idea-specification
status: Specifying
---
# Idea: Looking For Players — turning player intent into a held physical table

**Status:** Specifying
**Phase:** Post-pilot; first surface is Discord
**Date:** 2026-08-19
**Owner:** alex
**Promotes To:** looking-for-players-sessions
**Supersedes:** —
**Related Ideas:** depends_on:table-and-space-management, depends_on:game-library-inventory

## Problem Statement

How might we let a player say "I want to play this game, on this evening, and I need three more people" and have that end — without anyone chasing anyone — in four confirmed players sitting at a specific physical table that the venue has actually set aside for them?

## Context

Looking-For-Players is the oldest unautomated ritual in tabletop. D&D servers keep paired `#players-looking-for-groups` / `#gms-looking-for-players` channels; Magic communities run SpellBot's `/lfg`, where ➕/➖ reactions fill a game and the bot edits the original post when it fills; wargaming clubs run bespoke opponent queues. The grammar is settled and should be copied almost unchanged.

The failure is not in finding players — it is in everything after. Roll20's forums describe the recurring pattern: posting LFG is trivial, but players ghost after character creation or session one, so organisers re-recruit permanently. And on the venue's side the loop never closes at all: BGE's Tabletop runs same-day table availability through a plain chat channel where *"space is not confirmed until the actual day"*.

Every bot surveyed fills a group and stops. **SpellBot fills into a virtual table. Apollo caps a roster. Neither can hold a physical seat**, because none of them knows the venue owns anything.

This Idea is deliberately separate from [discord-integration](discord-integration.md) because it is **not a Discord feature**. Discord is its best first surface; it belongs equally on the venue web page and in Telegram. And because its ownership crosses a product boundary, it needs its own decision rather than being buried inside a channel spec.

## Recommended Direction

Split the object in two, along the line the ecosystem already draws.

**ToGethered owns the intent.** It already ships `IntentBase{Likelihood: no|unlikely|maybe|likely|yes, Visibility: circle|spot-followers|public}` against a spot-day, live since 2026-08-15, with anonymous-draft-then-sign-in-at-submit already built and Discord already named as a target channel in its own Feature. Pilot founder decision 3 is explicit: *"RSVP is ToGethered's shared game night link. GameTable does not build a second RSVP."* Modelling an LFG join as a GameTable attendance record would violate that on day one.

**GameTable owns the physical half**: the game, the venue, the specific table, the seat capacity, min and max players, experience level, the library-copy check, and the hold. A GameTable **PlaySession** holds a typed opaque reference to a ToGethered intent aggregate and never copies or derives its member list — the same discipline pilot task-10 applies to Competios entities.

This is not a new pattern in GameTable; it is the existing one. `build-reuse-integrate.md` row 11 already names *Match Table Allocation* as **Build Missing**, GameTable's one owned competition job: binding a tournament fixture to a physical table number. **A play session is the same job for casual play.** A fixture is a competitive artifact that needs a table; an LFG session is a social artifact that needs a table. GameTable allocates both, and that symmetry is the whole justification for owning this.

**Hold, do not book.** At draft, check feasibility and show it — open until 23:00, copy available, Table 4 free — which is the differentiating moment and costs nothing. At post, place a hold with an expiry. Only on filling does the hold become a Bookius reservation, and only automatically when the session fits inside one table's capacity. Auto-reserving on a threshold is how a venue ends up with phantom Friday bookings from a Discord post someone made half-seriously on Tuesday.

## Alternatives Considered

- **GameTable models the whole session, attendance included.** Simplest to build and self-contained. It loses because it is a second RSVP implementation, which pilot founder decision 3 forbids, and because it would fork the attendance signal the operator console is being built to read.
- **ToGethered models the whole session, table included.** Keeps intent in one place. It loses because ToGethered would have to grow a physical-table model, seat capacity and a booking-authority relationship — inventing GameTable inside ToGethered.
- **No session object; just reuse the existing table booking with its `RSVPs` map.** `TableBookingRecord.RSVPs` already exists. It loses twice: it is itself a second RSVP implementation that should be retired, and a booking is a commitment, whereas the whole value of LFG is the period *before* commitment when the group is still forming.
- **Discord-only LFG, no domain model.** Fastest to demo. It loses because a waitlist that only exists on Discord is a bug, and because the same capability is wanted on the venue page and in Telegram.

## MVP Scope

One lifecycle, end to end, on one surface:

`/lfg` → **DRAFT** (ephemeral, feasibility-checked: opening hours, venue copy, matching free table) → **OPEN** (public post; table *held* with expiry; joins and leaves edit that same message in place, never re-post) → **FILLED** at minimum players (thread opens; hold becomes a confirmed reservation; each participant gets exactly one DM carrying the table number) → **PLAYED / CANCELLED / EXPIRED**, plus drop-below-minimum returning to OPEN with a single channel notice that mentions nobody.

Waitlist included: joining a full session joins the waitlist, and the first waitlister is auto-promoted and DM'd on a drop-out. It is the cheapest high-value element here and directly answers the ghosting problem.

## Not Doing (and Why)

- **Recurring groups / regular tables** — a recurring group is a *membership*, not a session; building it into the session object would make sessions carry membership semantics they should not have. It also probably belongs with ToGethered's spot-follower model, which is an open question for that owner.
- **Cross-venue session discovery** (SpellBot's cross-server queue browser) — a different product with a different privacy story. Venue-scoped game-interest notifications come first.
- **Hard reservation of a specific physical game copy** — without a check-out/check-in loop at the counter the count drifts from the shelf within a week, and a venue that stops trusting the inventory stops using the bot. The session-level "is our copy already promised at that time?" check is honest and does not drift.
- **Automatic reservation the instant the minimum is reached, with no venue control** — the brief proposes it; the venue would be the one surprised.
- **`@everyone` / `@here` on any session event** — not configurable. Ping fatigue is the fastest route to being muted, which is the same as being uninstalled.

## Key Assumptions to Validate

| Tier | Assumption | How to validate |
|------|------------|-----------------|
| Must-be-true | ToGethered can carry an intent aggregate for a one-off session that is not a spot-day — or GameTable can mint a spot-day per session cheaply. | Ask the ToGethered owner before Phase 4 starts. The whole ownership split depends on it. |
| Must-be-true | A hold with an expiry is expressible in Bookius as the capacity authority, distinct from a confirmed booking. | Confirm against Bookius after pilot task-7 lands. |
| Must-be-true | Players will use a structured `/lfg` rather than typing a free-text post, given both are available in the same channel. | Observe the first two weeks in a real venue guild; free text always remains available and always wins if the structured path has friction. |
| Should-be-true | Venue operators want sessions to hold tables automatically rather than approving each one. | Ship auto-confirm on for single-table sessions and off above that; watch which one they change. |
| Should-be-true | A waitlist meaningfully reduces empty seats caused by drop-outs. | Count promotions that resulted in attendance. |
| Might-be-true | Beginner-friendly as an explicit badge brings in players who would not otherwise join. | Compare join rates on badged and unbadged sessions. |

## SpecScore Integration

- **New Features this would create:** `looking-for-players-sessions`.
- **Existing Features affected:** `table-space-management` (holds are a new reservation state), `game-library-inventory` (session-level copy check), `gaming-events-and-nights` (a session is a lighter sibling of a happening), `operator-console` (sessions and holds appear on the floor view).
- **Dependencies:** ToGethered's intent aggregate (external, and carries the open question above); Bookius as capacity authority after pilot task-7/8; [discord-integration](discord-integration.md) for the first surface.
- **Decisions:** [0003 — LFG intent stays in ToGethered](../decisions/0003-lfg-intent-stays-in-togethered.md).
- **Research:** [GameTable on Discord — 2026-08-19](../research/discord-integration-2026-08-19.md), §9.

## Open Questions

- Can a ToGethered intent aggregate exist for a one-off session that is not a spot-day, or should GameTable mint a spot-day per session? This is ToGethered's model to change and it gates the whole split.
- Does ToGethered want the recurring-group concept, or should GameTable own "regular tables"?
- Should a session be able to span more than one physical table (six players, two 4-seaters)? Proposed yes for the model and no for MVP auto-confirm.
- Who may cancel a session besides its creator — venue staff certainly, but does a session that nobody has joined expire silently or need a decision?

---
*This document follows the https://specscore.org/idea-specification*
