---
format: https://specscore.org/idea-specification
status: Specifying
---

# Idea: GameTable.space — The Operating Platform for Gaming Spaces

**Status:** Specifying
**Date:** 2026-08-18
**Owner:** alex
**Promotes To:** gaming-venue-profile, table-space-management, game-library-inventory, gaming-events-and-nights, competitions-and-tournaments, operator-console, player-public-experience, landing-and-conversion
**Supersedes:** —
**Related Ideas:** depends_on:table-and-space-management, depends_on:game-library-inventory, depends_on:gaming-events-and-nights, depends_on:competitions-and-tournaments

## Problem Statement

How might we empower Friendly Local Game Stores, board game cafés, tabletop clubs, and TCG shops to manage their physical table capacity, game library inventory, weekly event schedules, and tournament brackets from a single operational platform — without forcing their players to install proprietary apps or migrate out of their existing WhatsApp and Discord communities?

## Context

Gaming venues possess a scarce, high-demand resource: physical table space. Surrounding each game table is a complete operational and social loop connecting venue spaces, physical games, scheduled nights, player RSVPs, tournament brackets, and retail revenue.

Current tools force organizers to endure fragmented spreadsheets, disjointed bracket generators, or generic restaurant reservation systems that ignore gaming context. GameTable.space acts as the vertical operating platform, composing the Sneat ecosystem's capabilities (`bookius`, `assetus`, `calendarius`, `eventius`, `competios`, `contactus`, `spaceus`) into a unified venue product.

## Recommended Direction

1. Anchor product architecture and user experience in the mental model of **The Game Table**.
2. Provide a dedicated web and mobile experience at `gametable.space`.
3. Support modular progressive adoption: venues can start with just an event link, table bookings, game inventory, or tournaments.
4. Execute a channel-neutral "Paste-Not-Port" dispatch strategy for WhatsApp, Discord, and Facebook.
5. Offer a €9/month or €99/year Founding Venue Subscription with founder-assisted onboarding, launching in Limerick first, expanding to Dublin, and then London.

## Alternatives Considered

- **Monolithic closed SaaS**: Building custom, non-interoperable stores for bookings, events, and brackets. Rejected due to high development overhead and loss of Sneat ecosystem data advantages.
- **Table reservation only tool**: Ignoring tournaments, game libraries, and community events. Rejected because community events drive 80%+ of game store visits.

## MVP Scope

1. Venue profile and room/table layout configuration.
2. Searchable physical game library catalog.
3. Event and recurring game night publisher with shareable mobile RSVP links.
4. Knockout and round-robin tournament generator with match table allocation.
5. Operator "Today" dashboard for table management and attendance check-in.
6. Public mobile-friendly venue portal (`gametable.space/v/{slug}`).

## Not Doing (and Why)

- **Replacing official publisher sanctioning tools** (Wizards EventLink, FIDE/ICU, BCP) — GameTable acts as the operational table and social coordination layer around them.
- **Custom POS hardware** — GameTable integrates table session states with standard POS (Square/Stripe) rather than building registers.
- **Mandatory native player apps** — All public event views, brackets, and game lookups must run in standard mobile web browsers.

## Key Assumptions to Validate

| Tier | Assumption | How to validate |
|------|------------|-----------------|
| Must-be-true | The Sneat extension graph (`bookius`, `assetus`, `calendarius`, `eventius`, `competios`) can power venue operations without duplicate backend engines. | Wire GameTable interfaces to Sneat extension contracts. |
| Must-be-true | Venue operators value having tables, game libraries, and tournament brackets in one place over fragmented spreadsheets. | In-person discovery interviews with Limerick venue operators. |
| Should-be-true | Operators will pay €9/month for an operational platform that saves coordination time. | Present founding venue subscription during pilot outreach. |

## SpecScore Integration

- **Features Created in this Repo:**
  - `gaming-venue-profile`
  - `table-space-management`
  - `game-library-inventory`
  - `gaming-events-and-nights`
  - `competitions-and-tournaments`
  - `operator-console`
  - `player-public-experience`
  - `landing-and-conversion`
- **Ecosystem Umbrella:** Linked to `backstage/spec/features/gametable/README.md`.

## Open Questions

1. How to best handle table deposits for high-demand tournament days? (Resolved: integrate with Paymentus/connected Stripe once payment capabilities ship).
2. Should game library barcodes be scanned via mobile camera? (Planned: camera-based barcode scan for game check-in/out).

---
*This document follows the https://specscore.org/idea-specification*
