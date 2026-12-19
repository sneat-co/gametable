---
format: https://specscore.org/feature-specification
status: Draft
---

# Feature: Looking For Players Sessions

> [SpecsCore.**Studio**](https://specscore.studio): | [Explore](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/looking-for-players-sessions?op=explore) | [Edit](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/looking-for-players-sessions?op=edit) | [Ask question](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/looking-for-players-sessions?op=ask) | [Request change](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/looking-for-players-sessions?op=request-change) |
**Status:** Draft
**Source Ideas:** looking-for-players
**Supersedes:** —

## Summary

The channel-neutral GameTable capability that binds a player-intent aggregate to a game, a venue, and a physical table with real seat capacity — and converts a filled session into a held table.

**This is not a Discord feature.** Discord is its first and best surface; the same capability belongs on the venue portal and in the Telegram venue bot. It is specified here, in GameTable's domain, precisely so that it does not become a Discord-shaped thing that has to be rebuilt twice.

## Problem

Every LFG tool in the market fills a group and stops. SpellBot fills a Magic game into a virtual table; Apollo caps a roster of named sign-up slots; Raid-Helper exports a CSV. None of them can hold a physical seat, because none of them knows the venue owns anything.

Meanwhile the venue's side of the loop never closes. BGE's Tabletop runs same-day table availability through a plain chat channel where *"space is not confirmed until the actual day"*. Philly Game Shop's customers RSVP with Discord's native check mark, and cancelling requires separately messaging staff, because the RSVP does not release the seat.

And the pain that organisers actually report is not recruitment but attrition: players ghost after the first session, so organisers re-recruit permanently. A tool that only helps with the first half of that is helping with the easy half.

GameTable already owns the analogous job on the competitive side: `docs/strategy/build-reuse-integrate.md` row 11 names *Match Table Allocation* as **Build Missing**, GameTable's one owned competition job — binding a tournament fixture to a physical table number. A play session is the same job for casual play.

## Behavior

### REQ: intent-belongs-to-togethered

A session MUST NOT hold its own attendance or RSVP records.

- Who wants in, how strongly, and how visibly is ToGethered's `IntentBase` (`Likelihood: no|unlikely|maybe|likely|yes`, `Visibility: circle|spot-followers|public`), already live and already channel-neutral.
- A `PlaySession` holds a **typed opaque reference** to a ToGethered intent aggregate. It MUST NOT copy, cache as authoritative, or derive a member list from it — the same discipline GameTable applies to Competios entities.
- Counts rendered on any surface are read through that reference at render time.
- This requirement exists because pilot founder decision 3 states that RSVP is ToGethered's and *"GameTable does not build a second RSVP"*. A session-local attendance list would be exactly that.

### REQ: gametable-owns-the-physical-half

A `PlaySession` MUST carry, and be the authority for: the game (an Assetus library reference or a free-text title where the venue does not own it), the venue Space, the scheduled window, the allocated physical table or tables, `minPlayers`, `maxPlayers`, experience level, the organiser, and the hold with its expiry.

- `maxPlayers` MUST default to the allocated table's real seat count, and MUST be reduced to the game's `MaxPlayers` where the game seats fewer. The physical constraint and the game constraint are different and both real.
- `minPlayers` gates the transition to FILLED and therefore the table confirmation.
- A session MAY exist without an allocated table (the venue's staff will sort it), and MAY be created with a table already fixed (a venue-run learn-to-play on Table 6), in which case no hold is placed.

### REQ: feasibility-is-checked-before-anyone-commits

At draft, before the session is visible to anyone else, GameTable MUST check and report:

1. that the requested window falls inside the venue's opening hours;
2. whether the venue owns a copy of the game and whether that copy is already promised to another session in an overlapping window;
3. whether a table matching the required seat count and kind is free in that window.

Each check MUST be reported as a stated fact, and a failed check MUST offer the nearest workable alternative rather than only refusing. This is the moment that distinguishes GameTable from every generic scheduling tool, and it costs nothing because no resource has been consumed yet.

### REQ: hold-then-confirm-never-auto-reserve

GameTable MUST place a **hold**, not a reservation, when a session is published, and MUST NOT convert a hold into a confirmed booking merely because a player threshold was met without the venue's configured consent.

- A hold has an expiry, defaulting to 24 hours before the session start, is visible to the operator, blocks double-allocation, and self-releases.
- On reaching `minPlayers`, the hold becomes a confirmed reservation automatically **if** the venue has enabled auto-confirm for that shape of session. Default: auto-confirm on for a session fitting inside one table's capacity, off for anything needing more than one table.
- Where auto-confirm is off, the confirmation appears on the operator console as a single action.
- The capacity authority is Bookius. GameTable MUST NOT adjudicate capacity locally, and no channel surface MUST ever do so.
- Every hold and confirm write MUST carry an idempotency key so a retried or replayed request cannot double-allocate.

### REQ: session-lifecycle

A session MUST move through exactly these states: `DRAFT → OPEN → FILLED → PLAYED`, with `CANCELLED` and `EXPIRED` reachable from `OPEN` and `FILLED`, and `FILLED → OPEN` on dropping below `minPlayers`.

- `DRAFT` is visible only to its creator.
- `OPEN` is public; joins and leaves MUST update the existing published artifact in place on every surface, never produce a new one.
- `FILLED` opens a participant-scoped discussion space where the surface supports one, and notifies each participant once with the table.
- Dropping below `minPlayers` returns the session to `OPEN`, keeps the hold, and produces exactly one public notice that mentions nobody.
- `CANCELLED` MUST retain the published artifact in a visibly cancelled state rather than deleting it, and MUST release the hold.

### REQ: waitlist

Joining a session that is at `maxPlayers` MUST join a waitlist rather than being refused.

- The waitlist is ordered by join time.
- On any participant leaving, the first waitlister MUST be promoted automatically and notified individually.
- A waitlister MUST be able to leave the waitlist, and MUST be able to see their position.

### REQ: replacement-without-ping-fatigue

When a seat opens, GameTable MUST produce **one** public notice per drop-out.

- The notice MUST NOT mention any individual, and MUST NOT use `@everyone` or `@here` on any surface, and this MUST NOT be configurable.
- Where the venue has configured a game-interest audience, the notice MAY address that audience and no other.

### REQ: experience-level-is-one-field-not-a-second-object

Experience level MUST be a single value on the session — *any*, *beginner-friendly*, or *experienced* — rendered as a badge. A beginner-friendly session MUST NOT be a distinct kind of session; a separate object would fragment the model for what is a copy change and a filter.

### REQ: channel-neutral-by-construction

Every rule above MUST hold on every surface. Specifically: a waitlist that exists only in Discord is a defect; a session created on the venue portal MUST be joinable from Discord and the reverse; and no session state MUST be reconstructable only from a chat message's contents.

## Acceptance Criteria

### AC: session-holds-no-attendance-of-its-own

Scenario: A session's participant list is read
Given a `PlaySession` with four participants
When the session record is inspected in storage
Then it carries a typed opaque reference to a ToGethered intent aggregate and no participant identity list, and every rendered count is resolved through that reference.

### AC: feasibility-is-reported-before-publication

Scenario: A player drafts a session outside opening hours
Given a venue that closes at 20:00 on Sundays
When a player drafts a session for Sunday 21:00
Then the draft is not publishable as-is, the response states that the venue closes at 20:00 on Sundays, and it offers the nearest workable alternative window.

### AC: capacity-comes-from-the-table-and-the-game

Scenario: A four-seat game is placed on a six-seat table
Given a game whose `MaxPlayers` is 4 and an allocated table seating 6
When the session is created without an explicit maximum
Then `maxPlayers` is 4, and the fifth person to join joins the waitlist.

### AC: filling-holds-then-confirms-one-table

Scenario: A session reaches its minimum
Given an OPEN session for four players on Table 4 with a hold in place and auto-confirm enabled for single-table sessions
When the fourth player joins
Then the session becomes FILLED, the hold becomes a confirmed Bookius reservation for that table and window, each participant is notified exactly once with the table identified, and no participant is mentioned publicly.

### AC: multi-table-session-does-not-auto-confirm

Scenario: A session needing two tables fills
Given an OPEN session for eight players requiring two tables, at a venue with the default auto-confirm settings
When the eighth player joins
Then the session becomes FILLED, both tables remain held rather than confirmed, and the confirmation appears on the operator console as a single pending action.

### AC: drop-out-promotes-the-waitlist-and-notifies-once

Scenario: A player leaves a full session with a waitlist
Given a FILLED session at 4 of 4 with two people waitlisted
When the second participant leaves
Then the first waitlister becomes a participant, is notified individually, the session remains FILLED, the published artifact is updated in place, and no public notice mentioning anyone is produced.

### AC: drop-below-minimum-keeps-the-hold

Scenario: A filled session loses a player and has no waitlist
Given a FILLED session at 4 of 4 with an empty waitlist and a confirmed table
When a participant leaves
Then the session returns to OPEN, the table remains held rather than released, exactly one public notice is produced, and that notice mentions no one.

### AC: cancelled-session-releases-the-table-and-stays-visible

Scenario: The organiser cancels
Given an OPEN session with a held table
When the organiser cancels it
Then the hold is released, the published artifact remains visible in a cancelled state on every surface where it was published, and each participant is notified once.

### AC: same-session-behaves-identically-on-a-second-surface

Scenario: A session created in Discord is joined from the venue portal
Given a session published to a venue's Discord channel
When a player joins it from `gametable.space` instead
Then the participant count, waitlist position and table state are identical on both surfaces, and the Discord post updates in place without being re-posted.

## Open Questions

1. Can a ToGethered intent aggregate exist for a one-off session that is not a spot-day, or must GameTable mint a spot-day per session? This is ToGethered's model to change and the whole ownership split depends on it.
2. Should a session be able to span more than one physical table? The model says yes; MVP auto-confirm says no. Confirm the model can express "six players across a 4-seater and a 2-seater" before building.
3. Who may cancel a session besides its organiser? Venue staff certainly. Does a session nobody joined expire silently, or does someone have to decide?
4. Does a recurring group belong here as a repeating session, or is it a membership belonging with ToGethered's spot-follower model? Deferred deliberately; the answer changes the aggregate.
5. Does the "venue copy already promised" check need a hard claim on an individual physical copy, or does the session-level soft check suffice? Hard claims drift without a counter check-out loop.

---
*This document follows the https://specscore.org/feature-specification*
