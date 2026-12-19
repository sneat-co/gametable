---
format: https://specscore.org/feature-specification
status: Draft
---

# Feature: Gaming Venue Profile

> [SpecsCore.**Studio**](https://specscore.studio): | [Explore](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/gaming-venue-profile?op=explore) | [Edit](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/gaming-venue-profile?op=edit) | [Ask question](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/gaming-venue-profile?op=ask) | [Request change](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/gaming-venue-profile?op=request-change) |
**Status:** Draft
**Source Ideas:** gametable
**Supersedes:** —

## Summary

The venue profile and identity management system: store/venue name, address, play hours, amenities (WiFi, accessible tables, terrain loan, snacks/drinks), social links, and staff administrator management over a Sneat Space.

## Problem

Gaming spaces need a public profile and administrative identity that showcases their gaming amenities, weekly opening hours, and location, without forcing them to maintain disconnected Google Business profiles, Facebook pages, and custom website CMSs.

## Behavior

### REQ: venue-identity-over-space

A gaming venue MUST be represented as a Sneat Space (`spaceus`). Store metadata, contact numbers, address coordinates, and opening play hours MUST be stored per-space at `/spaces/{spaceID}/ext/gametable/profile`.

### REQ: gaming-amenities-profile

The venue profile MUST allow operators to specify gaming-specific amenities:
- Table types (4x4 board game, 6x4 wargaming, private RPG rooms);
- Game library size and rental policies;
- Food and beverage policies (licensed bar, snacks, outside food allowed);
- Accessibility (wheelchair accessible tables, ground floor access);
- Community links (Discord invite, WhatsApp community link, Facebook page, Instagram).

### REQ: staff-roles-and-permissions

Staff members (owners, store managers, tournament arbiters, event hosts) MUST be managed using Spaceus roles (`owner`, `admin`, `member`), granting appropriate access to table management, event hosting, and tournament results recording.

## Acceptance Criteria

### AC: venue-profile-persists

Scenario: Operator configures venue profile
Given a newly created gaming venue Space
When the operator configures the store name, address, play hours, and Discord link
Then the profile is saved and rendered on both the operator console and the public venue portal.

### AC: staff-role-enforcement

Scenario: Tournament host records match results
Given a staff member with the `arbiter` or `admin` role
When they access the tournament operations surface
Then they are authorized to submit match results and adjudicate disputes.

## Open Questions

None at this time.

---
*This document follows the https://specscore.org/feature-specification*
