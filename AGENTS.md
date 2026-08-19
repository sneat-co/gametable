# GameTable.space working agreements

## Domain ownership

This repository is the authoritative home for **GameTable.space** — the vertical operating platform for Friendly Local Game Stores (FLGSs), board game cafés, tabletop clubs, TCG shops, and wargaming venues.

It owns:
- Gaming venue profile, space layout, and table management UX;
- Operator daily cockpit ("Today" view, active tables, player check-in, game checkout);
- Game library catalog, condition tracking, and table allocation UX;
- Gaming event management, recurring game nights, and social RSVP surfaces;
- Tournament management and bracket progression UX for gaming venues;
- Player-facing public venue portal (`gametable.space/v/{venueSlug}`);
- Landing, positioning, marketing, and founding venue onboarding flows;
- Integration dispatch interfaces (WhatsApp, Discord, Facebook, GCal, EventLink, Swiss-Manager).

It does not own:
- Core space tenancy, authentication, or relationship-graph storage (`spaceus`, `contactus`, `linkage` in `sneat-core-modules`);
- Booking engine and seat reservation persistence (`bookius` / `book-online.app`);
- Generic asset lifecycle and storage backend (`assetus`);
- Calendar happening lifecycles and time slot calculation (`calendarius`, `eventius`);
- Game-agnostic competition logic, tie-break algorithms, or results integrity engine (`competios`);
- Chat bot runtime transport (`sneat-bots` / `bots-go-framework`).

Define narrow ports and consume published contracts (`@sneat/extension-*-contract`) for platform capabilities.

## Modelling rules

- **The Game Table is the central atom**: All physical activity, reservations, game night allocations, and tournament matches attach to a physical Table or Space.
- **Tenant is a Sneat Space**: Every venue (e.g. *The Gathering — Limerick*) is a standard Sneat Space (`spaceus`).
- **Modular adoption**: A venue may activate any subset of capabilities (Tables, Library, Events, Tournaments) without requiring monolithic configuration.
- **Paste-Not-Port**: Generate public, no-account URLs that travel directly into existing WhatsApp, Discord, and Facebook channels.
- **Hard Glue**: Link to and coexist with official publisher sanctioning tools (Wizards EventLink, Swiss-Manager TRF, Best Coast Pairings) rather than attempting replacement.

## Specifications

Specs live under `spec/` and are managed with SpecScore.
- Ideas live in `spec/ideas/` and are indexed in `spec/ideas/README.md`.
- Features live in `spec/features/` and are indexed in `spec/features/README.md`.
- Always run `specscore spec lint` before committing to ensure the spec tree is 100% clean.
