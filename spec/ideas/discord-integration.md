---
format: https://specscore.org/idea-specification
status: Specifying
---
# Idea: Discord as a first-class GameTable venue channel

**Status:** Specifying
**Phase:** Post-pilot parallel track (backstage decision 0003)
**Date:** 2026-08-19
**Owner:** alex
**Promotes To:** discord-venue-integration, discord-venue-integration/discord-identity-linking, discord-venue-integration/discord-venue-broadcasts, discord-venue-integration/discord-venue-commands
**Supersedes:** —
**Related Ideas:** depends_on:looking-for-players

## Problem Statement

How might we put a gaming venue's real operational state — which physical tables exist, which are free, what is actually on the game shelf, and who has genuinely committed to Friday — inside the Discord server where its community already lives, without asking a single member to leave Discord, install anything, or learn a new tool?

## Context

Every priority Limerick prospect is Discord-native. The Gathering runs on "Facebook + Discord + phone/email, no formal RSVP procedure visible"; The Trading Post has a 1,000+ member Discord; UL Games Society lives there entirely. GameTable's adopted answer today is *Paste-Not-Port* — a fast public URL the organiser drops into the channel — and it works, which is why it stays.

What it cannot do is answer a question. Backstage decision 0003 (Accepted, 2026-08-13) approved Discord as parallel investment, feasibility-bounded and explicitly off the pilot critical path, with the build order *WhatsApp → Discord → Facebook page cross-posting*, and named its own review trigger: *"Discord adapter design review against the bots-fw adapter standard."* This Idea, and [the research behind it](../research/discord-integration-2026-08-19.md), are that review.

Two findings frame everything. First, **no Discord adapter exists anywhere in `bots-go-framework`** — `grep -rli discord` across all seventeen repositories returns nothing, and the platform enum is a closed four-value set. Second, **no existing Discord bot anywhere is aware of a physical venue's tables, opening hours or game library.** The real venues that lean hardest on Discord close that gap with manual staff work: Philly Game Shop's customers RSVP with Discord's native check mark and must *separately message staff* to actually release a seat.

## Recommended Direction

Ship **one GameTable-branded Discord application** — the venue's single Sneat bot, through which ToGethered and Competios capabilities surface — running purely on HTTP interactions with **no gateway connection**, as a new `bots-fw-discord` adapter behind the existing `botapp.VenueBotService` seam. Register commands per guild. Resolve tenancy from `guild_id` and never from user input.

Give it **five player commands and one admin command**, not the nine the Telegram bot carries. `/today`, `/tomorrow`, `/week`, `/calendar` and `/events` collapse into one `/tonight` with an autocompleting `when` option that can offer the venue's actual next nights by name. Answers are ephemeral by default with an explicit *Share to channel*; only sessions and broadcasts are public; only commitments earn a DM.

Build outward-in, in three workflows rather than fifteen commands: the venue's week posting itself (needs no identity and no interaction at all, and is sellable alone); questions only GameTable can answer; and — the hero — a Looking-For-Players post that ends in a held physical table.

Treat Discord as substrate, not competition. Mint native Discord Scheduled Events from Calendarius happenings rather than building a calendar. Read Discord's Interested list as a demand signal and never present it as attendance. Leave roles to Carl-bot and publish Linked Roles metadata instead of synchronising anything.

## Alternatives Considered

- **Stay with paste-a-link only (the current `build-reuse-integrate.md` row 13 posture).** Zero cost, already works, and remains the universal fallback. It loses because a link cannot answer "is there a 6×4 free on Saturday" — the question a wargaming club asks weekly and no software they own can answer. Decision 0003 already chose to invest past this.
- **A Discord surface owned by ToGethered rather than GameTable.** Attractive: ToGethered already owns intent, is already channel-neutral, and already names Discord in its own Feature. It loses on the physical half — ToGethered has no concept of a table, a seat count, a game or opening hours — and on brand: pilot founder decision 1 makes GameTable the branded front door. The intent half genuinely does go to ToGethered; see the [looking-for-players](looking-for-players.md) Idea.
- **Outbound webhook announcements only, no application.** A venue pastes a Discord incoming-webhook URL into GameTable and we post to it. Genuinely cheap — no OAuth, no verification, no tenancy model. It loses as the *end state* because it is one-directional, but it is very nearly MVP-1 and is why MVP-1 is separable and shippable first.
- **A gateway-connected bot.** Buys presence, reactions, real-time guild events and message content. It loses because it needs a persistent websocket in a request-scoped Cloud Run world, privileged intents, and a privacy conversation with venue owners — and nothing in the designed feature set needs any of it.

## MVP Scope

Three workflows, in strict order, each independently demonstrable:

1. **The venue's week posts itself** — Discord Scheduled Events minted from Calendarius happenings on a rolling 8-week horizon, a weekly digest, and a night-of reminder, all in one configured channel. No identity, no interactions, no member action. Sellable on its own.
2. **Ask the venue anything** — `/tonight`, `/games`, `/table`, `/me`, ephemeral by default, grounded in real tables, real capacity, real library and real opening hours.
3. **Looking For Players ending in a held table** — `/lfg` through to a table hold, specified in the [looking-for-players](looking-for-players.md) Idea.

If capacity tightens, cut 3 then 2. Never cut 1.

## Not Doing (and Why)

- **Bidirectional Discord role synchronisation** — it needs *Manage Roles*, must be reconciled forever against a system we do not control, and every bug is visible to the whole community as someone losing a badge. Linked Roles metadata gives the outcome with none of the risk.
- **A GameTable RSVP inside Discord** — ToGethered owns intent and attendance, and pilot founder decision 3 says so explicitly.
- **Player-entered tournament scores** — Competios exists because results integrity is hard; a button that says "I won" is the opposite of an auditable result.
- **Inline `[[game name]]` message triggers** — the Scryfall pattern is the most frictionless UX in the market and requires the `MESSAGE_CONTENT` privileged intent, i.e. reading every message in a venue's guild. `/games search:` with autocomplete gets most of the value at none of that cost.
- **Voice-channel features** — the community plays in the room.
- **`/start` and `/help`** — Discord's command picker is the help.
- **Anything during the two-week Gathering pilot** — decision 0003 keeps Discord off the pilot critical path, and the pilot plan contains no Discord task.

## Key Assumptions to Validate

| Tier | Assumption | How to validate |
|------|------------|-----------------|
| Must-be-true | A venue operator will install a bot into their Discord server during a founder conversation. | Ask the two Discord-heaviest Limerick prospects directly, before Phase 1 starts. It is a 30-second act with no migration, but it has never been tested. |
| Must-be-true | An HTTP-interactions-only adapter can meet Discord's 3-second acknowledgement deadline from Cloud Run, or defer unconditionally without the UX suffering. | Measure cold-start latency against a deferred-response prototype in Phase 1. |
| Must-be-true | A Discord post that produces a real table hold is a stronger demo than one that produces a headcount. | Run Demo 3 against a live venue schedule in a founder conversation. |
| Should-be-true | Venue operators will accept one configured channel rather than five. | Observe the first two installs; the default is one channel precisely because setup friction kills integrations. |
| Should-be-true | Members will link a Sneat account when asked at the moment of commitment rather than at the door. | Measure link-through rate on the first filled sessions. |
| Might-be-true | Discord round pairings carrying physical table numbers are worth a subscription to a TCG store on their own. | Pitch Demo 4 to The Trading Post and Gamers World. |

## SpecScore Integration

- **New Features this would create:**
  - `discord-venue-integration` (parent — the guild↔venue binding)
  - `discord-venue-broadcasts` (child — everything posted unprompted)
  - `discord-venue-commands` (child — everything asked)
  - `discord-identity-linking` (child — who a Discord user is in Sneat terms)
- **Existing Features affected:** `gaming-events-and-nights` (Discord Scheduled Events become a third dispatch surface), `game-library-inventory` (needs a play-duration field), `competitions-and-tournaments` (round pairings gain a Discord surface), `operator-console` (Discord connection state, channel health, Interested-vs-Confirmed).
- **Dependencies:** [looking-for-players](looking-for-players.md); the [The Gathering pilot](../plans/the-gathering-pilot.md) exit gate (task-13); pilot task-7/8 (Bookius as capacity authority) for holds; pilot task-10/11 for the competition surface. Upstream: a new `bots-fw-discord` module plus seven additions to `bots-fw`.
- **Decisions:** [0001](../decisions/0001-discord-http-interactions-adapter.md), [0002](../decisions/0002-one-gametable-discord-application.md), [0004](../decisions/0004-no-discord-role-synchronisation.md).
- **Research:** [GameTable on Discord — 2026-08-19](../research/discord-integration-2026-08-19.md).

## Open Questions

- Ratify Decisions 0001, 0002 and 0004? All three are consequential and currently Draft.
- Amend `docs/strategy/build-reuse-integrate.md` row 13 into 13a/13b/13c? As written it sizes a Discord application as an "Expose / Reframe, Effort S", which is the one document a planner would read to size this work.
- Does the guild↔tenant binding belong to GameTable or to `sneat-bots`? It is proposed as GameTable-owned because GameTable ships first, but it is platform-shaped, and deciding later means a migration.
- Is The Trading Post (1,000+ Discord members, tournament-heavy) a better second pilot venue than the current sequencing assumes?

---
*This document follows the https://specscore.org/idea-specification*
