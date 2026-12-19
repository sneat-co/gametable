---
format: https://specscore.org/decision-specification
status: Draft
---

# Decision: Eventius records who is coming; Bookius holds the table; ToGethered only decides where

**Status:** Draft
**Date:** 2026-09-01
**Owner:** alex
**Tags:** architecture,rsvp,bookings,ecosystem
**Source Idea:** gametable
**Supersedes:** —
**Superseded By:** —

## Context

`spec/plans/the-gathering-pilot.md` records founder decision 3 as *"RSVP is
ToGethered's shared game night link. GameTable does not build a second RSVP."*
Task 6 implements it: mint a ToGethered spot-day link, and a cold visitor
"drafts an intent". `web/src/togethered-link.ts` is built against that.

Reviewing task 8 exposed that this puts game-night attendance on the wrong
module, and that the plan disagrees with the ecosystem and with its own
research.

**What each module actually is, read from the code:**

| Module | Evidence | Question it answers |
|---|---|---|
| Calendarius | `dbo4calendarius.HappeningBase` | When is the game night? |
| **Eventius** | `eventius/rsvp.go`, `rsvp_store_dalgo.go`; `RecordAttendanceRequest{HostSpaceID, EventID, ResponderUserID, Answer}` — commented *"EventID is the event (happening) the RSVP is for"*; owns `HappeningCreator` | **Who is coming?** |
| RSVP.express | README: *"the standalone front door for 'confirm who's coming', built on the Sneat eventus-mvp RSVP engine"* | Front door for the above |
| **ToGethered** | `facade4togd`: `CastVote`, `AdvancePhase`, `SetOutingBounds`, `RemoveOutingOption`, `RetractCoPresence` | **Where and when should we go?** |
| **Bookius** | `facade4bookius.CreateBooking`; capacity authority per `(BookingTypeID, slot)` via `BookingSlotTargetDbo`, refusing with `ErrBookingSlotFull` | **Is this table held?** |

ToGethered is a *decision* engine — voting on options and advancing an outing
through phases. Using its intent as the record of attendance overloads it.
Meanwhile the organiser-GTM research concluded **"Eventius RSVP is the wedge"**
and WP-1 fixed Eventius' dead share-link host so minted RSVP links would work —
shipped to production 2026-08-13, six days *before* the pilot plan was written.
Decision 3 conflated *the link you paste into a Facebook group* with *the thing
that records who is coming*.

**Relationship to `sneat-specs` decision 0001 (Unified invite & RSVP model,
In Review).** That decision makes `sneat-core-modules/invitus` the one canonical
invite and promotes eventus's RSVP model into a universal `InviteResponse`,
with `target.type = happening` deriving to eventus/rsvp. It is **designed but
not built**: `dbo4invitus.InviteDbo.TargetType` admits only `""`, `tracker`,
`user`, `commitment` — there is no `happening` — and no `InviteResponseDbo`
exists. Eventius is therefore both the only working engine today *and* the
model 0001 designates for promotion. Building on Eventius now is the interim
of the decided direction, not a detour from it.

## Decision

**1. Eventius records attendance.** Who is coming to a venue's game night is an
Eventius RSVP against the Calendarius happening that backs it. GameTable does
not build, and does not borrow, a second attendance store.

**2. Founder decision 3 is amended, not merely reinterpreted.** RSVP is
Eventius', not ToGethered's. Task 6 is rebuilt on Eventius and
`web/src/togethered-link.ts` is replaced by an Eventius minted link.

**3. ToGethered stays for deciding where and when.** It remains the right home
for choosing which venue or which night — voting, options, phases. It is not on
the attendance path. This keeps founder decision 1 (ToGethered and Competios as
engines beneath GameTable) intact while correcting which engine does what.

**4. Bookius holds tables, one BookingType per table.** A physical table is one
Bookius `BookingType` with capacity 1 per slot, so Bookius answers
authoritatively "is table 3 free at 19:00" rather than the weaker "are any
tables free". Venue provisioning creates one BookingType per table and
GameTable stores the returned ids as opaque references.

**5. A table booking carries no attendance.** `TableBookingRecord.RSVPs` and
`InvitationToken` are **deleted, not moved**. Attendance is an Eventius RSVP on
the happening; a table booking is a capacity hold with a party size. "Who is
sitting at table 3" is not modelled at MVP — party size is enough to hold a
table, and the venue's floor view reads occupancy, not identities.

**6. Bookius gains an optional `UserID`.** `BookingDbo` identifies a visitor by
name/email/phone. Sneat products book as signed-in users and need "my
bookings", so `BookingDbo` gains an optional `UserID` plus a list-by-user
query. This is a generic gap, not a GameTable special case.

**7. `botapp.VenueBotService` is unfrozen.** The fortnight freeze from
2026-08-19 has lapsed. `RSVPToReservation` and `GetBookingByInviteToken` are
removed. Seven non-test call sites across three files in
`sneat-bots/extensions/gametable` change; no shared bots infrastructure is
touched. The bot's "invite a friend" hands out the Eventius night link.

## Rationale

Each module already answers exactly one question, and the code says which.
Eventius keys attendance to a happening and owns the happening creator;
ToGethered votes on options and advances phases; Bookius enforces capacity per
`(BookingTypeID, slot)` inside a transaction. Routing attendance through
ToGethered would have made the record of who is coming a by-product of a voting
aggregate, and would have left the purpose-built engine — already live, already
fixed for minted links — unused. Keeping attendance out of the table booking
keeps Bookius generic and leaves one place to migrate when `sneat-specs`
decision 0001 lands.

## Declined Alternatives

### Keep ToGethered as decision 3 says

No rework now, but game-night
attendance runs through the voting engine while the purpose-built RSVP engine
sits live in production, and RSVP.express would later disagree with it.

### Move RSVPs and invite tokens into Bookius

Makes a booking self-contained,
but grows a generic capacity module into group-RSVP semantics to serve one
product, and duplicates what Eventius already does against the happening.

### One BookingType per venue, capacity = table count

Less provisioning, but
Bookius could then only answer "are any tables free"; GameTable would remain
the real allocator and the capacity-authority claim would be hollow.

### Wait for invitus `InviteResponse` (decision 0001)

Correct long-term home,
but it is unbuilt — no `happening` target type, no `InviteResponseDbo` — and
the pilot cannot wait on a module that has not started.

## Consequences at Decision Time

Task 8 becomes: extend Bookius with list (by booking type and slot range, and
by user), cancel that releases capacity, and the optional `UserID`; provision
one BookingType per table; re-point GameTable's reservation flow at Bookius;
delete `booking_engine.go`, `TableBookingRepository`, and the RSVP/invite-token
surface. Task 6 moves from ToGethered to Eventius.

Participants and invite tokens leave Bookius' scope entirely, so Bookius stays
a generic capacity authority rather than growing group-RSVP semantics for one
product.

The bot loses per-table invites. This is accepted: The Gathering runs on
Facebook and Discord, the plan already calls the Telegram bot a closing
flourish rather than the spine, and a night-level Eventius link is the thing an
organiser actually pastes into a group.

When `sneat-specs` decision 0001 is implemented, GameTable's Eventius RSVPs
migrate to invitus `InviteResponse` records with `target.type = happening`.
GameTable reads attendance through Eventius rather than storing it, so that
migration is Eventius' to make and GameTable should not acquire attendance
storage that would have to migrate too.

## Observed Consequences

None observed yet.

## Affected Features

- [gaming-events-and-nights](../features/gaming-events-and-nights/README.md)
- [table-space-management](../features/table-space-management/README.md)
- [operator-console](../features/operator-console/README.md)

---
*This document follows the https://specscore.org/decision-specification*
