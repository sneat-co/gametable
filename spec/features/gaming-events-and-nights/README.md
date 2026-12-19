---
format: https://specscore.org/feature-specification
status: Draft
---

# Feature: Gaming Events and Nights

> [SpecsCore.**Studio**](https://specscore.studio): | [Explore](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/gaming-events-and-nights?op=explore) | [Edit](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/gaming-events-and-nights?op=edit) | [Ask question](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/gaming-events-and-nights?op=ask) | [Request change](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/gaming-events-and-nights?op=request-change) |
**Status:** Draft
**Source Ideas:** gametable, gaming-events-and-nights
**Supersedes:** —

## Summary

The event schedule and game night coordination system: recurring weekly game night templates, mobile-first RSVP links, seat capacity limits, participant rosters, and automatic table reservations backed by Sneat `calendarius` happenings.

## Problem

Weekly game nights (Board Game Mondays, Friday Night Magic, Casual Commander, Warhammer Open Play, D&D campaigns) are the lifeblood of gaming spaces. Organizers post on Facebook and Discord but have no way of knowing if 4 or 40 people are arriving until game time.

## Behavior

### REQ: calendarius-happenings-model

Every event and recurring game night MUST be modeled as a Sneat `calendarius` happening stored in Firestore under `/spaces/{spaceId}/happenings/{happeningId}`:
- Unique happening document ID (e.g. `happening-gathering-mtg-rcq-2026`);
- Reference to parent Sneat Space (`spaceId`);
- Title, category (Organised Play, TCG, Wargaming, TTRPG, Board Games), and happening type (tournament, recurring night, prerelease, campaign);
- Schedule (day of week, start and end time range);
- Physical table asset bindings referencing `assetus` table asset IDs (`allocatedAssetIds`);
- Seat capacity cap and admission/entry fee;
- Live synchronisation support from official venue event sources (e.g. `https://www.gathering.ie/events`).

### REQ: mobile-first-rsvp-links

Every happening MUST produce a shareable public URL that renders an instant RSVP interface:
- Options: "Going", "Maybe", "Can't Go";
- Display name entry with zero account or password requirement;
- Real-time attendee counter and participant list;
- "Add to Google Calendar" and `.ics` download buttons;
- Instant WhatsApp and Discord Markdown announcement formatters.

### REQ: automated-table-allocation

When an event is scheduled with a capacity cap (e.g. 24 players), GameTable MUST automatically allocate the corresponding physical table assets in `assetus` and bookable table slots in `bookius` (e.g. Tables 1–4 and Booth Alpha) during the event window.

## Acceptance Criteria

### AC: happening-persists-in-calendarius

Scenario: An operator publishes a weekly board game night
Given a venue Space in Firestore `/spaces/space-gathering-limerick`
When the operator schedules "Board Games Monday"
Then a `calendarius` happening is created at `/spaces/space-gathering-limerick/happenings/happening-gathering-board-games-monday` binding physical tables `asset-tbl-01` through `asset-tbl-04`.

### AC: anonymous-rsvp-updates-count

Scenario: A player taps an RSVP link in WhatsApp
Given a happening with 16 of 24 spots filled
When a player enters their name "Sean" and taps "Going"
Then the attendee count increments to 17 and Sean appears on the organizer's roster.

## Open Questions

None at this time.

---
*This document follows the https://specscore.org/feature-specification*
