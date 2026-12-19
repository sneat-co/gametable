---
format: https://specscore.org/decision-specification
status: Draft
---

# Decision: Looking-For-Players intent stays in ToGethered; GameTable owns the game, the table and the hold

**Status:** Draft
**Date:** 2026-08-19
**Owner:** alex
**Tags:** discord,domain-ownership,togethered
**Source Idea:** looking-for-players
**Supersedes:** —
**Superseded By:** —

## Context

Looking-For-Players is the strongest capability in the Discord design and the one most likely to be built in the wrong place, because it sits exactly on a product boundary.

ToGethered owns *"informal player intent and regular social coordination"* — its own words, in `competios/docs/strategy/ecosystem-and-cross-sell.md`. It ships `IntentBase{Likelihood: no|unlikely|maybe|likely|yes, Visibility: circle|spot-followers|public}` against a spot-day, live since 2026-08-15, with anonymous-draft-then-sign-in-at-submit already built and Discord already named as a target channel in its own Feature. The Gathering pilot plan's third founder decision is explicit: *"RSVP is ToGethered's shared game night link. GameTable does not build a second RSVP."*

But ToGethered cannot hold an LFG session either. It has no concept of a specific game, a physical table, a seat count, or a minimum-players threshold. "Four people said yes to Monday" and "Ark Nova needs exactly four, one of whom brings the copy, on a table that seats four" are different objects.

Meanwhile GameTable already carries the analogous responsibility on the competitive side: `docs/strategy/build-reuse-integrate.md` row 11 names *Match Table Allocation* as **Build Missing** — GameTable's one owned competition job is binding a fixture to a physical table number.

## Decision

Looking-For-Players is split along the boundary the ecosystem already draws.

**ToGethered owns the intent**: who wants in, how strongly, how visibly, the public aggregate, and the sign-in-at-submit path. A GameTable `PlaySession` holds a **typed opaque reference** to a ToGethered intent aggregate and never copies, caches as authoritative, or derives a member list from it.

**GameTable owns the physical half**: the game, the venue, the specific physical table, the seat capacity, minimum and maximum players, experience level, the library-copy check, and the hold with its expiry.

**The channel adapter owns only presentation**: the post, the buttons, the thread, the DMs.

And the session **holds** a table rather than reserving one. A hold has an expiry, is visible to the operator, blocks double-allocation and self-releases; it becomes a confirmed Bookius reservation on filling only where the venue has enabled auto-confirm for that shape of session — on by default for a session fitting inside one table, off above that.

## Rationale

Modelling an LFG join as a GameTable attendance record would be building a second RSVP, which the founder has already decided against, and would fork the attendance signal that the operator console is being built to read. The alternative — pushing tables into ToGethered — would mean inventing GameTable inside ToGethered.

The split is not a compromise; it is the same shape GameTable already has. A tournament fixture is a competitive artifact that needs a table; an LFG session is a social artifact that needs a table. GameTable allocates both. That symmetry is what makes this GameTable's capability rather than a Discord feature or a ToGethered feature, and it is why the capability is specified as channel-neutral, with Discord merely its first and best surface.

Hold-rather-reserve is a separate call inside the same decision, and it departs from the original brief, which proposed reserving when enough players join. Auto-reserving on a threshold means a Discord post made half-seriously on Tuesday removes a real table from Friday's inventory. The venue would be the party surprised by its own tables disappearing, and a venue that stops trusting the bot's table state stops using the bot.

## Declined Alternatives

### GameTable models the whole session, attendance included

Simplest to build, fully self-contained, no cross-product dependency and no coordination with another owner. Declined because it is a second RSVP implementation — precisely what pilot founder decision 3 forbids — and because it would fork the attendance signal the operator console reads.

### ToGethered models the whole session, table included

Keeps all intent in one place and one product. Declined because ToGethered would have to grow a physical-table model, seat capacity, opening hours and a booking-authority relationship, which is inventing GameTable inside ToGethered.

### Reuse the existing table booking and its RSVPs map

`TableBookingRecord.RSVPs` already exists with `going|maybe|declined|invited`. Declined twice over: it is itself a second RSVP implementation that should be retired, and a booking is a commitment, whereas the entire value of LFG lives in the period *before* commitment, while the group is still forming.

### Discord-only LFG with no domain model

Fastest to demo, and the demo is the point. Declined because a waitlist that exists only in Discord is a defect, and the same capability is wanted on the venue portal and in Telegram — where it would then have to be built a second time.

## Consequences at Decision Time

- GameTable gains a new `PlaySession` aggregate with ports, estimated M, authored on dalgo from the outset — never with an in-memory production implementation, since pilot task-14 is deleting the last one.
- A cross-product dependency on ToGethered is created, carrying an unresolved question for that owner: can an intent aggregate exist for a one-off session that is not a spot-day, or must GameTable mint a spot-day per session?
- A table hold with an expiry must be expressible in Bookius as distinct from a confirmed booking, which is new and depends on pilot task-7 landing.
- `TableBookingRecord.RSVPs` is now on a deprecation path, to be re-pointed at ToGethered intents once the `botapp.VenueBotService` freeze lifts.
- Recurring groups are deferred, because a recurring group is a membership rather than a session and the boundary with ToGethered's spot-follower model is unresolved.
- Every rendered participant count costs a read through the intent reference rather than a local field. That is the price of not forking the signal.

## Observed Consequences

None observed yet.

## Affected Features

- [looking-for-players-sessions](../features/looking-for-players-sessions/README.md)
- [table-space-management](../features/table-space-management/README.md)

---
*This document follows the https://specscore.org/decision-specification*
