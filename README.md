# GameTable.space

> The Operating Platform for Gaming Spaces, Friendly Local Game Stores, Board Game Cafés, and Tabletop Clubs.

Live site: [gametable.space](https://gametable.space)

---

## Overview

GameTable.space is a dedicated vertical SaaS and operating experience for organisations that provide, organise, or facilitate places for people to play games together:
- Friendly Local Game Stores (FLGSs);
- Board game cafés and bars;
- Tabletop and miniature wargaming venues (Warhammer 40k, Age of Sigmar, BattleTech);
- Trading Card Game (TCG) shops with organised play (Magic: The Gathering, Pokémon, Lorcana, One Piece, Yu-Gi-Oh);
- Tabletop RPG venues and communities (D&D, Pathfinder, indie RPGs);
- University gaming societies and community tabletop clubs.

## Core Metaphor: The Game Table

Gaming venues possess a scarce physical asset: **tables where people gather to play**. Around each table comes together:
$$\text{Venue} \longleftrightarrow \text{Spaces} \longleftrightarrow \text{Tables} \longleftrightarrow \text{Games} \longleftrightarrow \text{Events} \longleftrightarrow \text{Players} \longleftrightarrow \text{Communities} \longleftrightarrow \text{Tournaments}$$

## Ecosystem Architecture

GameTable.space is a **vertical composition layer** built on the Sneat platform:
- **`spaceus` & `contactus`**: Single shared Space identity and member relationship graph.
- **`bookius` (`book-online.app`)**: Table, room, and seat reservations.
- **`assetus`**: Physical game library and condition management.
- **`calendarius` & `eventius`**: Event schedules, recurring game night templates, and social RSVPs.
- **`competios`**: Tournament brackets, match table allocations, results integrity, and adjudication.
- **`togethered` & `rsvp.express`**: Channel-neutral RSVP links for WhatsApp, Discord, and Facebook.

## Repository Structure

```
gametable/
├── AGENTS.md                  # Working agreements and modeling rules
├── docs/
│   ├── assignment-prompt.md   # Originating assignment mandate
│   └── strategy/              # Commercial, competitive, and positioning strategy
├── spec/
│   ├── ideas/                 # SpecScore Ideas
│   ├── features/              # SpecScore Features
│   └── research/              # Market research and audits
├── web/                       # Public landing and operator web experience
└── specscore.yaml             # SpecScore repository configuration
```

## Going live

[`docs/going-live.md`](docs/going-live.md) — what must be true before a real
venue can pay us and get a working product: the signup-to-console journey, our
contract with the Paymentus subscriptions catalogue, the current blockers, and
the promises the product has to keep. The Stripe mechanics live in
[paymentus `docs/going-live.md`](https://github.com/sneat-co/paymentus/blob/main/docs/going-live.md).

## Quick Start

- Run SpecScore lint: `specscore spec lint`
- Build web experience: `cd web && npm install && npm run build`

## Funnel channels

Runtime user-flow hand-offs this product takes part in — how it feeds, and is
fed by, the rest of the Sneat ecosystem. Canonical map (all products, chains
and statuses): [backstage `docs/architecture/funnel-map.md`](https://github.com/sneat-co/backstage/blob/main/docs/architecture/funnel-map.md); [the record format](https://github.com/sneat-co/backstage/blob/main/docs/standards/funnel-channels-format.md).

These are **not** spec dependencies — see this product's backstage Idea doc
(`Related Ideas`) for those. Rows are verbatim excerpts of the canonical map;
edit them there, not here.

### Outbound

| ID | Source | Target | Channel | Trigger | Payload | Acquisition role | Status | Evidence |
|---|---|---|---|---|---|---|---|---|
| FC-gametable-eventius-01 | gametable | eventius | session-attendance-to-engine | Venue schedules a game session | Attendance request against the happening | internal | building | [gametable decision 0005](https://github.com/sneat-co/gametable/blob/main/spec/decisions/0005-venue-rsvp-and-booking-ownership.md) (Draft) + pilot task-6 `in_progress` |
| FC-gametable-calendarius-01 | gametable | calendarius | session-on-personal-calendar | Player takes a seat at a session | Cross-space calendar projection | acquires:sneat-app — player | planned | ADR 0021 §4 names venues as a consumer; capability not built |
