---
format: https://specscore.org/idea-specification
status: Specifying
---

# Idea: Gaming Events and Nights

**Status:** Specifying
**Date:** 2026-08-18
**Owner:** alex
**Promotes To:** gaming-events-and-nights
**Supersedes:** —
**Related Ideas:** extends:gametable

## Problem Statement

How might gaming venue operators and community organizers create, schedule, and promote recurring game nights (Board Game Mondays, Friday Night Magic, Warhammer Saturdays) and collect player RSVPs without forcing players to download an app or register new accounts?

## Context

Weekly recurring game nights drive community retention and store foot traffic. Organizers announce events across Facebook, Discord, and WhatsApp, but struggle to know how many players are actually attending until people walk through the door.

## Recommended Direction

Expose a game night management surface powered by `calendarius` (recurring schedules) and `eventius` / `rsvp.express` (mobile-first anonymous RSVP). Generate clean share links with rich OpenGraph cards that organizers can paste directly into WhatsApp, Discord, and Facebook.

## Alternatives Considered

- Using Meetup.com. Rejected: expensive organizer pricing ($300/yr) and poor gaming-specific features.
- Using Eventbrite. Rejected: high ticketing fees and heavy registration friction for free weekly nights.

## MVP Scope

1. Recurring game night templates (day of week, time, title, game genre, max seats).
2. Shareable public event links with one-tap RSVP ("Going", "Maybe").
3. Real-time attendee counter and participant list for organizers.
4. "Add to Google Calendar" and `.ics` download buttons for players.

## Not Doing (and Why)

- Paid ticketing checkout in MVP — free RSVP first; payments gated behind Paymentus integration.

## Key Assumptions to Validate

| Tier | Assumption | How to validate |
|------|------------|-----------------|
| Must-be-true | Players will RSVP using a lightweight mobile web link pasted into Discord/WhatsApp. | Pilot test on a live game night in Limerick. |

## SpecScore Integration

- **Promotes to:** `gaming-events-and-nights`
- **Dependencies:** `calendarius`, `eventius`, `togethered`

## Open Questions

None at this time.

---
*This document follows the https://specscore.org/idea-specification*
