# Build vs. Reuse vs. Integrate Decision Matrix: GameTable.space

**Decision status:** Adopted
**Strategic Role:** Prevent scope explosion by establishing clear architectural boundaries across all 18 gaming venue capabilities.

---

## Decision Framework

| Strategy Category | Definition | Architectural Implication |
|---|---|---|
| **1. Reuse Existing Sneat** | Consume directly from a core module via published contract without domain changes. | Direct DI token / API client binding. Zero new backend domain code. |
| **2. Expose / Reframe** | Wrap an existing Sneat capability in gaming-specific UX/vocabulary. | GameTable UI component mapped to underlying Sneat domain entity. |
| **3. Small Adaptation** | Minor extension to an existing model or configuration preset. | Add gaming attributes (e.g. table dimensions, game category) to metadata. |
| **4. Build Missing** | Net-new capability unique to the gaming space vertical. | Author in GameTable repository and expose via vertical UI. |
| **5. Integrate Specialist** | Hard-glue or deep-link an external incumbent tool. | Outbound links, format import/export (TRF, CSV), or webhook events. |
| **6. Deliberately Defer** | Acknowledge requirement but gate behind post-pilot validation. | Document in SpecScore roadmap; do not promise in current sales proposals. |

---

## Detailed Capability Matrix

| # | Venue Capability | Decision | Underlying Engine / Service | Rationale & Effort |
|---|---|---|---|---|
| 1 | **Venue Space & Tenancy** | **Reuse Existing** | `spaceus` (`sneat-core-modules`) | Venue is a standard Sneat Space with staff roles and permission boundaries. Effort: Zero backend. |
| 2 | **Table & Room Layout** | **Expose / Reframe** | `assetus` (assets) + `bookius` (resources) | Physical tables are Assetus assets (`category: 'table'`) carrying physical properties (shape, dimensions, seats, attached equipment) exposed as bookable resources in Bookius. Effort: S. |
| 3 | **Table Reservations** | **Reuse Existing** | `bookius` | Duration-based and session-based table bookings. Effort: S. |
| 4 | **Game Library Inventory** | **Expose / Reframe** | `assetus` (`assetus.app`) | Physical board games, expansions, and terrain sets are Assetus assets (`category: 'game'`). Effort: S. |
| 5 | **Game Condition & Parts Log** | **Small Adaptation** | `assetus` | Use Assetus condition grades (Mint, Good, Worn) and missing parts notes. Effort: S. |
| 6 | **BoardGameGeek (BGG) Metadata** | **Small Adaptation** | External BGG XML API2 | Enrich game assets with player count, weight, and BGG link. Effort: S. |
| 7 | **Recurring Event Nights** | **Reuse Existing** | `calendarius` (`calendarius.app`) | Weekly recurring game nights (Board Games Mon, FNM Fri) use Calendarius recurrence rules. Effort: S. |
| 8 | **Event RSVP & Attendance** | **Reuse Existing** | `eventius` / `rsvp.express` | Lightweight, mobile-first RSVP links with zero account requirement. Effort: S. |
| 9 | **Seat Capacity & Limits** | **Reuse Existing** | `bookius` + `eventius` | Cap events by total players or per-table seats (e.g. 6 seats for a D&D table). Effort: S. |
| 10 | **Tournament Brackets (KO / RR)** | **Reuse Existing** | `competios` (`competios.com`) | Single-elimination knockout and round-robin points tables with results integrity. Effort: S (wiring). |
| 11 | **Match Table Allocation** | **Build Missing** | `gametable` Vertical Layer | Automatically assign tournament round pairings to physical table numbers (Table 1, Table 2). Effort: S. |
| 12 | **Live Tournament Standings** | **Expose / Reframe** | `competios` Public Projections | Mobile web bracket and standings view for players on the tournament floor. Effort: S. |
| 13 | **WhatsApp / Discord Dispatch** | **Expose / Reframe** | `togethered` / `sneat-bots` | Generate mobile-optimized share cards and links formatted for chat channels. Effort: S. |
| 14 | **Wizards EventLink (MTG)** | **Integrate Specialist** | Wizards Play Network API / Codes | Display official Companion event codes; link players to official app for sanctioning. Effort: XS. |
| 15 | **FIDE / ICU Chess TRF Export** | **Integrate Specialist** | TRF Tournament Report File | Export tournament results as standard TRF for federation rating submission. Effort: S. |
| 16 | **Best Coast Pairings (40k)** | **Integrate Specialist** | BCP Deep Link | Link wargaming tournament pages to BCP army lists and ITC score reporting. Effort: XS. |
| 17 | **Point of Sale (Food / Retail)** | **Integrate Specialist** | Square / Stripe / SumUp | Coexist with venue's existing retail POS; do not build duplicate cash registers. Effort: XS (pilot). |
| 18 | **Automated Swiss Pairings (100+)**| **Deliberately Defer** | `competios` Task 8 | Fast-follow in Competios roadmap; pilot uses knockout and round-robin. Effort: M (deferred). |

---

## Architectural Conclusion

GameTable.space builds **zero duplicate storage engines**. Over **85% of capabilities** are delivered by composing existing Sneat contracts (`bookius`, `assetus`, `calendarius`, `eventius`, `competios`, `contactus`).

GameTable's own development focuses exclusively on:
1. The **vertical operator console** (table floorplan, today's schedule, quick-action check-ins);
2. The **player-facing mobile portal** (`gametable.space/v/{slug}`);
3. The **cross-capability glue** (allocating tournament matches to physical table numbers and reserving game library copies for scheduled events).
