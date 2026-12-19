---
format: https://specscore.org/plan-specification
status: Draft
---
# Plan: Discord Integration

**Status:** Draft
**Source:** idea:discord-integration
**Date:** 2026-08-19
**Owner:** alex
**Supersedes:** —

## Summary

The path from today's state — paste-a-link into a venue's Discord, and no
Discord code anywhere in `bots-go-framework` — to a GameTable-branded Discord
application that answers questions no other bot can answer and turns a
Looking-For-Players post into a held physical table.

Spans four repositories: `bots-go-framework` (a new adapter plus seven core
additions), `sneat-bots` (the delivery layer), `gametable` (the domain), and
`sneat-go` (wiring only). Each task names its **Repository:**; read that line
before starting.

Design evidence, alternatives and the full rationale:
[Research: GameTable on Discord — 2026-08-19](../research/discord-integration-2026-08-19.md).

**This plan does not start until [The Gathering pilot](the-gathering-pilot.md)
clears its exit gate (its task-13).** Backstage decision 0003 approved Discord
as parallel investment *"off the pilot critical path"*, with the build order
**WhatsApp → Discord → Facebook page cross-posting**. That order is about
product sequencing rather than literal serialisation: Phase 0 here can overlap
Meta's WhatsApp template-review latency (pilot task-15), because that latency
is Meta's queue, not our engineering.

Decisions this plan encodes, all currently **Draft and awaiting founder
ratification** — task-1 is that gate:

1. [0001](../decisions/0001-discord-http-interactions-adapter.md) — HTTP
   interactions only, no gateway, as a `bots-fw-discord` adapter.
2. [0002](../decisions/0002-one-gametable-discord-application.md) — one
   GameTable-branded Discord application; ToGethered and Competios surface
   through it.
3. [0003](../decisions/0003-lfg-intent-stays-in-togethered.md) — LFG intent is
   ToGethered's; GameTable owns the game, the table and the hold.
4. [0004](../decisions/0004-no-discord-role-synchronisation.md) — no role
   synchronisation; Linked Roles metadata only.

## Approach

**Milestones, not a single delivery.** Each phase ends at something the founder
can put in front of a venue owner.

| Phase | Tasks | Ends at |
|---|---|---|
| **0 · Prerequisites** | 1–3 | Decisions ratified, the Discord application exists, and the Telegram command layer has been split so a second platform can consume it. |
| **1 · Framework** | 4–5 | `bots-fw-discord` verifies a signed interaction and answers it. Nothing user-visible. |
| **2 · MVP-1 — the week posts itself** | 6–10 | **Shippable and sellable alone.** No identity, no interactions, no member action. |
| **3 · MVP-2 — ask the venue anything** | 11–12 | The proof that GameTable is not another scheduling bot. |
| **4 · MVP-3 — LFG ending in a held table** | 13–17 | The hero demo. |
| **5 · Competition surface** | 18 | The sharpest pitch for a TCG store. |
| **6 · Recognition** | 19 | Post-MVP; needs attendance history to mean anything. |

**Why task-2 comes before any Discord code.** `cmds4gametable` mixes workflow
and rendering — `book_command.go` is 305 lines of wizard logic *and* Telegram
keyboards. Writing a Discord delivery layer against `botapp.VenueBotService`
directly would duplicate that workflow logic in a second place, and the two
would drift within a month. Extracting platform-free workflow objects first is
the single most important sequencing decision in this plan, and it is the one
most likely to be skipped under time pressure.

**Why task-3 is not optional.** The Telegram bot's callback-data scheme has no
length guard anywhere, so with UUID-shaped table IDs the booking chain can
silently overflow Telegram's 64-byte cap. That is a live production bug. Both
platforms then share the fixed scheme, and the currently untested callback
router gains tests before a second consumer depends on it.

**Interface freeze.** `botapp.VenueBotService` and the `models4gametable` DTOs
are frozen for the pilot fortnight. Tasks 8, 12 and 14 change them and
therefore cannot start before the freeze lifts. The pilot plan's text describing
the interface as "16-method" should also be corrected: the source has 15.

**If the timebox tightens,** cut from the bottom: task-19, then 18, then the
whole of phase 4, then phase 3. Never cut phase 2 — it is the milestone that
stands alone.

**Founder-owned steps no agent can perform**, all in task-1: creating the
Discord application and its bot token, client secret and public key;
publishing a privacy policy before the first venue installs; and setting the
interactions endpoint URL.

## Tasks

### Task 1: Ratify the decisions and provision the Discord application

**Id:** task-1
**Repository:** sneat-co/gametable
**Verifies:** —
**Depends-On:** —
**Status:** planning

Founder gate. Ratify Decisions 0001–0004, or amend them; nothing downstream
should be built against a Draft architecture decision. Decide the two open
strategy questions: whether `docs/strategy/build-reuse-integrate.md` row 13 is
split into 13a/13b/13c, and whether the guild↔tenant binding is GameTable's or
`sneat-bots`'.

Then the founder-only provisioning: create the Discord application, capture its
bot token, client secret and public key into Secret Manager, and publish a
privacy policy. Discord requires one for verification at 75+ guilds; it should
exist before the first venue installs, not before the seventy-fifth.

### Task 2: Extract platform-free workflow objects out of the Telegram command layer

**Id:** task-2
**Repository:** sneat-co/sneat-bots, sneat-co/gametable
**Verifies:** —
**Depends-On:** —
**Status:** planning

Split `cmds4gametable` into workflow and rendering. Workflow objects — the
booking flow, day-schedule composition, favourites, the `/my` view — move into
`gametable/backend/botapp` as platform-free logic returning presentation
models. `cmds4gametable` keeps only Telegram rendering.

Close the one SDK leak while there: command code constructs
`tgbotapi.InlineKeyboardMarkup` directly instead of the framework's `botkb`
types, and a second platform cannot consume commands that build Telegram
objects.

Scope floor: the Telegram bot's behaviour is unchanged and its tests still
pass. **If the extraction cannot be completed inside the timebox, stop and
report the trade-off — do not start Discord code against the unsplit layer.**

### Task 3: Fix the callback-data overflow and test the callback router

**Id:** task-3
**Repository:** sneat-co/sneat-bots
**Verifies:** —
**Depends-On:** —
**Status:** planning

Replace the unbounded `_`-delimited callback-data concatenation with the
versioned scheme `v1|<action>|<sid>`, where `<sid>` is a server-side short ID
resolving to a stored parameter set. Assert the length at construction time —
64 bytes for Telegram, 100 characters for Discord — rather than at send time.

Add the missing tests: callback-data parsing and dispatch, the RSVP and
favourite-toggle actions, the `/start rsvp_<token>` deep link, and malformed
input. There is no test of the callback router today, and a second platform is
about to depend on it.

### Task 4: Discord primitives in bots-fw

**Id:** task-4
**Repository:** bots-go-framework/bots-fw, bots-go-framework/bots-go-core
**Verifies:** —
**Depends-On:** 1
**Status:** planning

Seven upstream additions, fixed in the framework rather than worked around in
the consumer: `PlatformDiscord` in the closed platform enum; an
interaction-shaped webhook input carrying an acknowledgement deadline, a
deferral capability and the interaction token's 15-minute lifetime; ephemeral
visibility on outbound messages; a modal primitive that honours "a modal must
be the first response to an interaction"; a command-registration contract
generalising `setMyCommands` to typed options, autocomplete, localisation and
default permissions; and the `botkb` Discord constraint set with its
degradation ladder (5 buttons per row, 40 components per message, 25 select
options, `custom_id` ≤ 100 characters).

`bots-fw` is v0.x: no `!` suffix and no `BREAKING CHANGE:` footers; describe
removals in prose.

### Task 5: The bots-fw-discord adapter

**Id:** task-5
**Repository:** bots-go-framework/bots-fw-discord
**Verifies:** discord-venue-integration#ac:unsigned-interaction-is-rejected
**Depends-On:** 4
**Status:** planning

A new module. Ed25519 verification over the **raw** request body inside
`GetBotContextAndInputs`, before any parsing and before tenant resolution —
capturing the body before JSON decoding is the classic bug here. Answer
Discord's initial PING with a PONG, still signature-verified. Then interaction
parsing, a responder translating `IsEdit` into interaction-response editing,
a REST client honouring `X-RateLimit-*` and `retry_after`, and diff-based
per-guild command synchronisation.

Benchmark: `bots-fw-whatsapp` v0.9.1 is 2,989 implementation and 3,613 test
lines. Expect 3,000–4,000 implementation lines here with a comparable test
ratio. **This is the "M" in decision 0003, not the "S" that strategy row 13
implies; if it is coming in far under that, something is being skipped.**

### Task 6: Guild-to-venue binding, minted from the operator console

**Id:** task-6
**Repository:** sneat-co/gametable
**Verifies:** discord-venue-integration#ac:binding-requires-space-authority, discord-venue-integration#ac:guild-cannot-be-bound-to-two-venues, discord-venue-integration#ac:reinstall-restores-configuration
**Depends-On:** 5
**Status:** planning

*Connect Discord* on the operator console, available only to an authenticated
owner or administrator of the venue Space, sending the operator through the
Discord install with a signed, single-use, short-lived `state` naming the
Space. Installing from Discord's directory without it creates no binding.

One guild, one Space, both ways. A guild already held by another venue is
refused by name. Being kicked marks the binding `detached` rather than
deleting it, so a re-install restores configuration instead of asking the
operator to redo it.

### Task 7: Channel mapping with one default, and named failure conditions

**Id:** task-7
**Repository:** sneat-co/gametable
**Verifies:** discord-venue-integration#ac:revoked-channel-permission-surfaces-not-crashes
**Depends-On:** 6
**Status:** planning

Setup asks for **one** channel. The model is four purposes — `schedule`,
`sessions`, `competitions`, `announcements` — each falling back to that venue
channel until the operator splits them. Channel selection uses a Discord
channel select restricted to channels the bot can actually post in.

A deleted channel or revoked permission falls back to the venue channel and
raises a named, actionable operator-console condition. HTTP 403 and error codes
50001/50013 are durable configuration failures, not transient errors: disable
that channel and stop retrying. Ten thousand invalid requests in ten minutes
earns a Cloudflare ban on the calling IP, which on a shared host silences every
venue.

### Task 8: Occurrence expansion and Discord Scheduled Events sync

**Id:** task-8
**Repository:** sneat-co/gametable
**Verifies:** discord-venue-broadcasts#ac:weekly-nights-appear-as-native-discord-events, discord-venue-broadcasts#ac:cancelled-happening-cancels-not-deletes
**Depends-On:** 7
**Status:** planning

Add `ListOccurrences(ctx, spaceID, from, to)` to the venue bot service —
`GamingHappeningSpec` describes recurrence but does not expand it, so every
consumer re-implements weekday maths and the Scheduled Events minter needs a
calendar, not a rule. Requires the interface freeze to have lifted.

Then project occurrences into native external Discord Scheduled Events on a
bounded, configurable horizon defaulting to eight weeks, carrying the venue
address as location and the ToGethered night link in the description. Use
Discord's `recurrence_rule` only where the schedule genuinely fits its limits
— single day-of-month for monthly, single weekday for every-other-week — and
mint individual occurrences otherwise. A cancelled happening sets the Discord
event to `CANCELED`; it is never deleted.

### Task 9: Weekly digest and night-of reminder

**Id:** task-9
**Repository:** sneat-co/gametable
**Verifies:** discord-venue-broadcasts#ac:digest-posts-once-unattended, discord-venue-broadcasts#ac:revoked-permission-stops-posting-and-raises-a-condition
**Depends-On:** 8
**Status:** planning

Exactly two scheduled posts, each individually switchable, and no others: a
weekly digest at a venue-configured local time (default Sunday 19:00) listing
the week's nights with time, activity, seats remaining where known and one
link; and a night-of reminder a configurable interval before start (default 3
hours) for nights with capacity or sign-ups.

Idempotent under retry, keyed on venue, purpose and occurrence. A post whose
window has passed is skipped, not posted late — a Sunday digest on Monday is
noise. Rendered as a vertical list inside one embed; never a table.

**Scope floor: two scheduled posts. Adding a third is a product decision, not
an implementation detail.**

### Task 10: Discord interest beside confirmed attendance on the operator console

**Id:** task-10
**Repository:** sneat-co/gametable
**Verifies:** discord-venue-broadcasts#ac:interested-count-never-presented-as-attendance
**Depends-On:** 8
**Status:** planning

Read each Scheduled Event's interested-user list and show it on the console
beside the confirmed count, distinctly labelled — *"Discord interest: 18 ·
Confirmed: 11"*. The gap between those two numbers is the exact problem venues
close by hand today, and naming it is a demo in itself.

The interested count must never feed capacity, seat allocation, table counts or
any figure the operator would act on: Discord's Interested list has no cap, no
confirmation and no relationship to a seat.

### Task 11: The read command surface

**Id:** task-11
**Repository:** sneat-co/sneat-bots, sneat-co/gametable
**Verifies:** discord-venue-commands#ac:five-commands-registered-not-nine, discord-venue-commands#ac:lookup-is-invisible-to-the-channel, discord-venue-commands#ac:wargaming-query-distinguishes-table-kind, discord-venue-commands#ac:unbound-guild-performs-no-domain-read, discord-venue-commands#ac:slow-query-defers-rather-than-failing, discord-venue-commands#ac:no-answer-renders-as-a-table
**Depends-On:** 5, 7
**Status:** planning

`/tonight`, `/table`, `/me` and the `/gametable` admin command, registered per
guild. Ephemeral by default with an explicit *Share to channel*. Venue resolved
from `guild_id` and never from a user-supplied option — that single control is
what prevents one venue's occupancy appearing in another venue's server, and
it deserves a dedicated test.

`/tonight when:` uses autocomplete offering the venue's actual next nights by
name, which is why five Telegram commands collapse into one. `/table kind:`
distinguishes a 6×4 from a 4-seater and never offers one as a substitute for
the other.

Acknowledge inside three seconds or defer. **Scope floor: five player commands
and one admin command. Do not port `/today`, `/tomorrow`, `/week`, `/calendar`,
`/events`, `/start` or `/help`.**

### Task 12: The game library query, and the play-duration field it needs

**Id:** task-12
**Repository:** sneat-co/gametable, sneat-co/sneat-bots
**Verifies:** discord-venue-commands#ac:library-query-respects-players-and-duration
**Depends-On:** 11
**Status:** planning

`GameAssetSpec` carries player counts, complexity, copies and a BGG link but
**no play duration**, so the best question in the product — "we're four and
we've got ninety minutes" — is unanswerable. Add it, sourced from BGG's XML
API2 (`playingtime`, `minplaytime`, `maxplaytime`), consistent with strategy
row 6 already calling BGG enrichment a Small Adaptation. Requires the interface
freeze to have lifted.

Then `/games` with `players`, `minutes`, `search` (autocomplete over this
venue's library) and `available-now`, each result carrying **Start a session**
and **Upcoming**. The first of those is the conversion moment for the whole
product: browsing becomes a held table in two taps.

### Task 13: Discord identity linking

**Id:** task-13
**Repository:** sneat-co/gametable, sneat-co/sneat-bots
**Verifies:** discord-identity-linking#ac:browsing-requires-nothing, discord-identity-linking#ac:join-is-preserved-across-linking, discord-identity-linking#ac:hold-requires-linking, discord-identity-linking#ac:one-person-across-three-surfaces, discord-identity-linking#ac:discord-id-cannot-be-claimed-twice
**Depends-On:** 11
**Status:** planning

Three tiers — Guest, Known, Linked — with the boundary between the last two
being *does this action create an obligation for someone else*. Browsing needs
nothing. Joining a session is available at Known. Holding a table, entering a
competition and receiving DMs require Linked.

OAuth2 with `identify` only; never `email`. A signed single-use `state` binds
the round-trip to the Discord user and guild. Linking **promotes** the existing
bots-fw platform-user record rather than creating a parallel person — that
reuse is what prevents a third identity. A Discord ID already attached to
another Sneat user is refused, never silently re-attached.

**Never match identities by display name, email guess or similarity.** Venue
communities are full of name collisions.

### Task 14: The PlaySession aggregate, bound to a ToGethered intent

**Id:** task-14
**Repository:** sneat-co/gametable, sneat-co/togethered
**Verifies:** looking-for-players-sessions#ac:session-holds-no-attendance-of-its-own, looking-for-players-sessions#ac:capacity-comes-from-the-table-and-the-game, looking-for-players-sessions#ac:feasibility-is-reported-before-publication
**Depends-On:** 13
**Status:** planning

GameTable's new owned capability, authored on dalgo from the outset — never
with an in-memory production implementation, since pilot task-14 is deleting
the last one. The session owns the game, venue, window, tables, min and max
players, level and hold. It holds a **typed opaque reference** to a ToGethered
intent aggregate and never copies or derives a member list from it.

`maxPlayers` defaults to the table's real seat count and is reduced to the
game's own maximum where that is lower. Feasibility — opening hours, venue copy
availability, a matching free table — is checked and *stated* at draft, before
anything is consumed. That check is the differentiating moment.

**Resolve first:** can a ToGethered intent aggregate exist for a one-off
session that is not a spot-day, or must GameTable mint a spot-day per session?
This is ToGethered's model to change and the whole ownership split depends on
it. **Do not resolve it by building a GameTable-local attendance list.**

### Task 15: Hold, then confirm, through Bookius

**Id:** task-15
**Repository:** sneat-co/gametable, sneat-co/bookius
**Verifies:** looking-for-players-sessions#ac:filling-holds-then-confirms-one-table, looking-for-players-sessions#ac:multi-table-session-does-not-auto-confirm, looking-for-players-sessions#ac:drop-below-minimum-keeps-the-hold, looking-for-players-sessions#ac:cancelled-session-releases-the-table-and-stays-visible
**Depends-On:** 14
**Status:** planning

A hold with an expiry, distinct from a confirmed booking, expressed in Bookius
as the capacity authority. Published sessions hold; filled sessions confirm
only where the venue enabled auto-confirm for that shape — on by default for a
session fitting inside one table, off above that. Cancelling releases the hold
and leaves the post visibly cancelled rather than deleted.

Every hold and confirm write carries an idempotency key derived from the
interaction id: Discord re-delivers on timeout, and a replayed confirm must not
double-allocate. The loser of a concurrent race gets alternatives, never a bare
error.

Depends on pilot task-7 having made Bookius the capacity authority.

### Task 16: The /lfg surface, waitlist and notification policy

**Id:** task-16
**Repository:** sneat-co/sneat-bots
**Verifies:** looking-for-players-sessions#ac:drop-out-promotes-the-waitlist-and-notifies-once
**Depends-On:** 15
**Status:** planning

`/lfg` producing an ephemeral feasibility-checked draft, then a public post
whose every state change **edits that same message** and never re-posts. A
filled session opens a thread and DMs each participant once with the table.

Waitlist: joining a full session waitlists you; a drop-out auto-promotes the
first waitlister and notifies them individually, and produces exactly one
public notice that mentions nobody.

Notification policy, enforced here: DM only about a commitment the recipient
personally made, and only to linked users; group-relevant goes to the thread;
everything else is a channel post or nothing. `@everyone` and `@here` are never
used and are not configurable. A member who blocked the bot is recorded
unreachable and never retried.

### Task 17: The same session on the venue portal

**Id:** task-17
**Repository:** sneat-co/gametable
**Verifies:** looking-for-players-sessions#ac:same-session-behaves-identically-on-a-second-surface
**Depends-On:** 16
**Status:** planning

Create and join a session from `gametable.space/v/{venueSlug}`, with the
Discord post updating in place. This is the task that proves the capability is
channel-neutral rather than Discord-shaped, and it is the one most likely to be
dropped as "already demoed". A waitlist that exists only in Discord is a
defect.

### Task 18: Round pairings carrying the physical table number

**Id:** task-18
**Repository:** sneat-co/gametable, sneat-co/competios
**Verifies:** discord-venue-broadcasts#ac:pairings-name-the-physical-table
**Depends-On:** 9
**Status:** planning

One message per round into the competitions channel, every pairing line naming
the physical table GameTable allocated, plus a per-player round-start DM. This
is the sharpest pitch for a TCG store: Wizards' own EventLink keeps pairings in
the Companion app and Best Coast Pairings has no Discord integration at all.

Competios owns entrants, fixtures, results and standings; GameTable stores only
typed opaque references. Above a configurable participant threshold (proposed
16) the post mentions nobody and relies on DMs, because Discord's AutoMod
treats high mention counts as spam.

**Nothing here submits a result, and nothing turns an RSVP, an intent or a
session join into a competition entry** — Competios' own strategy forbids
claiming that handoff.

Depends on pilot tasks 10 and 11 landing.

### Task 19: Linked Roles metadata

**Id:** task-19
**Repository:** sneat-co/gametable
**Verifies:** discord-identity-linking#ac:no-role-is-ever-written
**Depends-On:** 17
**Status:** planning

Register the application role-connection metadata schema — at most five
entries: `sessions_attended`, `member_since`, `is_venue_staff`,
`competitions_entered`, `verified_member` — and update a linked member's values
as their history accrues. The venue's own admins create whatever role they
like, gated on it.

GameTable assigns no role, removes no role, and never holds *Manage Roles*.

Last deliberately: the metadata is meaningless until a venue has real
attendance history, and shipping it empty makes it look broken. Resolve first
whether the per-user-per-application scope needs venue scoping, which would
cost one of only five keys.

## Open Questions

1. Are Decisions 0001–0004 ratified? Every phase after task-1 assumes they are,
   and three of them are irreversible-ish in practice: the adapter shape, the
   application brand, and the LFG ownership split.
2. Does `docs/strategy/build-reuse-integrate.md` row 13 get split into
   13a/13b/13c? As written it sizes a Discord application as
   "Expose / Reframe, Effort S", and it is the one document a planner reads to
   size this work.
3. Does the guild↔tenant binding belong to GameTable or to `sneat-bots`?
   Task-6 builds it in GameTable because GameTable ships first. Deciding later
   means migrating live records.
4. Can a ToGethered intent aggregate exist for a one-off session that is not a
   spot-day? Task-14 is blocked on the ToGethered owner's answer, and the wrong
   workaround — a GameTable-local attendance list — would violate pilot founder
   decision 3.
5. Is The Trading Post (1,000+ Discord members, tournament-heavy) the right
   venue for the phase-5 demo? It is a materially better Discord prospect than
   the pilot venue, and pursuing it changes second-venue sequencing.
6. Unvalidated: the AutoMod-safe mention threshold for round pairings (task-18,
   proposed 16), and whether Cloud Run cold start can meet Discord's
   three-second acknowledgement without unconditional deferral (task-5).

---
*This document follows the https://specscore.org/plan-specification*
