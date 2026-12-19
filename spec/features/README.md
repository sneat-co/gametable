---
format: https://specscore.org/features-index-specification
---

# Features

Feature specifications for GameTable.space.

## Index

| Feature | Status | Description |
|---------|--------|-------------|
| [Gaming Venue Profile](gaming-venue-profile/README.md) | Draft | The venue profile and identity management system: store/venue name, address, play hours, amenities (WiFi, accessible tables, terrain loan, snacks/drinks), social links, and staff administrator management over a Sneat Space. |
| [Table and Space Management](table-space-management/README.md) | Draft | The physical room, zone, and table management engine: table numbers, shapes, dimensions, seating capacity, live status (`available`, `reserved`, `in_play`, `maintenance`), and reservation scheduling. |
| [Game Library Inventory](game-library-inventory/README.md) | Draft | The physical board game library and equipment tracking system: game catalog, player counts, play duration, complexity ratings, condition grades (Mint, Good, Worn), missing piece logs, shelf locations, and customer game discovery menus. |
| [Gaming Events and Nights](gaming-events-and-nights/README.md) | Draft | The event schedule and game night coordination system: recurring weekly game night templates, mobile-first RSVP links, seat capacity limits, participant rosters, and automatic table reservations backed by Sneat `calendarius` happenings. |
| [Competitions and Tournaments](competitions-and-tournaments/README.md) | Draft | The tournament and competitive league operations system: single-elimination knockout, round-robin formats, entrant seeding, automatic match table number assignment, retry-safe score entry, immutable results with auditable adjudication, and public mobile brackets. |
| [Operator Console](operator-console/README.md) | Draft | The daily operational cockpit for gaming venue staff: "Today" activity dashboard, live table floorplan timeline, quick check-in actions, game checkout, and instant chat channel link dispatch. |
| [Player Public Experience](player-public-experience/README.md) | Draft | The public, player-facing venue portal (`gametable.space/v/{venueSlug}`): venue info, play calendar, table reservations, live game library search, and mobile tournament tracking with zero required account creation. |
| [Landing and Conversion Experience](landing-and-conversion/README.md) | Draft | The high-converting public landing and product discovery experience at `gametable.space`: clear category positioning, interactive venue showcase, interactive operator demo, transparent €9/month Founding Venue offer, and founder-led outreach booking. |
| [Discord Venue Integration](discord-venue-integration/README.md) | Draft | Binding a venue Sneat Space to a Discord guild: installation, channel configuration, staff permissions, multi-tenant isolation, and the lifecycle of a bot that can be removed, re-added, or lose channel access. |
| [Looking For Players Sessions](looking-for-players-sessions/README.md) | Draft | The channel-neutral GameTable capability that binds a player-intent aggregate to a game, a venue, and a physical table with real seat capacity — and converts a filled session into a held table. |

## Open Questions

None at this time.

---
*This document follows the https://specscore.org/features-index-specification*
