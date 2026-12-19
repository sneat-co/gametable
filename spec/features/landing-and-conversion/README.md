---
format: https://specscore.org/feature-specification
status: Draft
---

# Feature: Landing and Conversion Experience

> [SpecsCore.**Studio**](https://specscore.studio): | [Explore](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/landing-and-conversion?op=explore) | [Edit](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/landing-and-conversion?op=edit) | [Ask question](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/landing-and-conversion?op=ask) | [Request change](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/landing-and-conversion?op=request-change) |
**Status:** Draft
**Source Ideas:** gametable
**Supersedes:** —

## Summary

The high-converting public landing and product discovery experience at `gametable.space`: clear category positioning, interactive venue showcase, interactive operator demo, transparent €9/month Founding Venue offer, and founder-led outreach booking.

## Problem

Prospects encountering GameTable via cold outreach or founder walk-ins need to understand its value, see the working product in action, and understand the commercial terms within 60 seconds without generic marketing fluff or misleading capability claims.

## Behavior

### REQ: operational-positioning-hero

The homepage MUST lead with the clear, concrete value proposition: *"The Operating Platform for Gaming Spaces"* with supporting copy *"Run your tables, game library, events, and tournaments in one place — without forcing your community to switch their chat apps."*

### REQ: interactive-product-showcase

The landing experience MUST feature interactive live product demonstrations:
- **Interactive Floorplan**: Toggle between active tables, see current games in play, and inspect reservation slots;
- **Interactive Schedule & RSVP**: See tonight's game night card and simulate an instant RSVP;
- **Interactive Game Library**: Search real games by player count and complexity;
- **Interactive Tournament Bracket**: Live visual bracket with match table numbers.

### REQ: modularity-explorer

The page MUST include an interactive "Use What You Need" selector allowing venue operators to toggle modules (Tables, Library, Events, Tournaments) and see their custom tailored setup.

### REQ: honest-pricing-and-founder-cta

The page MUST clearly state the **€9/month or €99/year Founding Venue Subscription** (unlimited events, up to 100 players/event, founder-assisted onboarding in Limerick and Dublin) with direct mailto / booking CTA.

## Acceptance Criteria

### AC: landing-page-renders-interactive-showcase

Scenario: A game store owner opens gametable.space on a phone
Given a visitor on the homepage
When they explore the interactive showcase
Then they can filter the game library and view the tournament bracket without page reload.

### AC: honest-claims-enforced

Scenario: A visitor checks pricing and capabilities
Given the landing page copy
When read
Then all claims accurately distinguish between shipped capabilities, founder-assisted setup, and external integrations (Wizards EventLink, FIDE).

## Open Questions

None at this time.

---
*This document follows the https://specscore.org/feature-specification*
