---
format: https://specscore.org/feature-specification
status: Draft
---

# Feature: Player Public Experience

> [SpecsCore.**Studio**](https://specscore.studio): | [Explore](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/player-public-experience?op=explore) | [Edit](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/player-public-experience?op=edit) | [Ask question](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/player-public-experience?op=ask) | [Request change](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/player-public-experience?op=request-change) |
**Status:** Draft
**Source Ideas:** gametable
**Supersedes:** —

## Summary

The public, player-facing venue portal (`gametable.space/v/{venueSlug}`): venue info, play calendar, table reservations, live game library search, and mobile tournament tracking with zero required account creation.

## Problem

Players wanting to check a game store's schedule or browse a café's game library are often confronted with outdated static PDFs, closed Facebook groups, or mandatory mobile app downloads that create high friction and bounce rates.

## Behavior

### REQ: public-venue-portal

Every gaming venue on GameTable MUST have a dedicated, mobile-optimized public portal at `gametable.space/v/{venueSlug}` (or custom subdomain) showing:
- Venue hero banner, location, play hours, and Discord/WhatsApp community links;
- Upcoming game night calendar with one-tap RSVP;
- Searchable game library catalog with player count and complexity filters;
- Active tournament brackets and live standings;
- Table reservation request flow.

### REQ: zero-account-friction

Players MUST be able to view all public data, RSVP to events, search games, and track tournament brackets without downloading an app, creating an account, or setting a password.

### REQ: permanent-table-qr-routes

Each physical table MUST support a direct QR route (`gametable.space/v/{venueSlug}/t/{tableNumber}`) that players can scan to view current table info, browse the game library, or join the venue's community.

## Acceptance Criteria

### AC: public-portal-loads-fast

Scenario: A player opens a venue link from Instagram
Given the public URL `gametable.space/v/the-gathering`
When loaded on a 4G mobile device
Then the venue details, upcoming events, and game menu render in under 1 second.

### AC: table-qr-resolves-correct-table

Scenario: A guest scans the QR sticker on Table 3
Given table QR URL `/v/the-gathering/t/3`
When scanned
Then the mobile browser opens Table 3's live view with game library lookup.

## Open Questions

None at this time.

---
*This document follows the https://specscore.org/feature-specification*
