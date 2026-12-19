---
format: https://specscore.org/feature-specification
status: Draft
---

# Feature: Discord Venue Commands

> [SpecsCore.**Studio**](https://specscore.studio): | [Explore](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/discord-venue-integration/discord-venue-commands?op=explore) | [Edit](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/discord-venue-integration/discord-venue-commands?op=edit) | [Ask question](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/discord-venue-integration/discord-venue-commands?op=ask) | [Request change](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/discord-venue-integration/discord-venue-commands?op=request-change) |
**Status:** Draft
**Source Ideas:** discord-integration
**Supersedes:** —

## Summary

The inbound slash-command surface answering questions no generic Discord bot can answer: what is on at this venue now, which physical tables are free, and what the venue's real game library can seat tonight.

Five player commands and one admin command — deliberately not the nine the Telegram venue bot carries. `/lfg` is registered here but its behaviour is specified by [Looking For Players Sessions](../../looking-for-players-sessions/README.md).

## Problem

Every question in this Feature is a question a member currently asks by typing at a human — in the channel, in a DM to the owner, or across the counter. *Is there a 6×4 free on Saturday? Do you have Ark Nova? What's on tonight? What can four of us play in ninety minutes?*

Generic Discord bots cannot answer any of them, and not because they are badly built. Sesh, Apollo, Raid-Helper and SpellBot all schedule things; none of them knows the venue owns a shelf, a floor, or an opening hour. A search across FLGS bots, store-management bots, table-reservation bots and TCG tooling found **no Discord bot anywhere that is aware of a physical venue's tables, opening hours or game library**.

The second problem is noise. A community channel where every member's table lookup is public becomes a channel people mute, and a muted channel is where the venue's announcements go to die.

## Behavior

### REQ: five-player-commands-and-one-admin

The application MUST register exactly these top-level commands, and MUST NOT reproduce the Telegram bot's nine.

| Command | Answers | Options |
|---|---|---|
| `/tonight` | What's on at the venue | `when` — autocomplete offering *now, today, tomorrow*, the venue's next named nights, and explicit dates. Default *today*. |
| `/games` | What can we play | `players` (int), `minutes` (int), `search` (autocomplete over this venue's library), `available-now` (bool, default true) |
| `/table` | Is there space | `when` (autocomplete), `people` (int), `kind` (choice: any / 6×4 wargaming / RPG round / booth) |
| `/lfg` | I want to play X and need people | see [Looking For Players Sessions](../../looking-for-players-sessions/README.md) |
| `/me` | What am I signed up for, and my notification preferences | — |
| `/gametable` *(admin)* | Configure — subcommands `connect`, `channels`, `broadcasts`, `status`, `disconnect` | — |

- `/today`, `/tomorrow`, `/week`, `/calendar` and `/events` MUST NOT be registered. They are one question with a date filter, and the `when` autocomplete answers it better because it can offer the venue's *actual* next nights by name.
- `/start` and `/help` MUST NOT be registered. Discord's command picker is the help surface.
- Only `/gametable` uses subcommands. Discord permits one level of nesting; no player command needs it.
- Inline message triggers (the `[[card name]]` pattern) MUST NOT be implemented, because they require the `MESSAGE_CONTENT` privileged intent and therefore reading every message in the venue's guild.

### REQ: ephemeral-by-default-with-explicit-share

Every command response MUST be ephemeral by default and MUST offer an explicit *Share to channel* control.

- Ephemeral responses generate no channel history and no notifications for anyone else.
- *Share to channel* posts the same content publicly, attributed to the invoking member.
- The only non-ephemeral first response in this Feature is the public post that `/lfg` produces after the member chooses to post it.

### REQ: answers-are-grounded-in-real-venue-state

Every answer MUST be derived from the venue's real records and MUST state its grounding facts rather than implying them.

- `/tonight` reads Calendarius occurrences for the resolved venue, and MUST show venue opening hours alongside, because "what's on" and "are you open" are the same question to the asker.
- `/table` reads real table assets with their shape, dimensions, seat count and equipment, and real availability from the capacity authority. A wargaming answer MUST distinguish a 6×4 from a 4-seater; that distinction is the entire value for a wargaming club.
- `/games` reads the venue's real library, filters by player count and play duration, and by default shows only titles with an available copy.
- Where a fact cannot be established, the answer MUST say so plainly rather than omit it. "We don't have opening hours for Sunday" is usable; silence is not.

### REQ: mobile-first-rendering

Rendering MUST assume a phone.

- Results MUST be rendered as a vertical list, one item per line, with the discriminating fact first. Tables MUST NOT be rendered: Discord does not scroll chat content horizontally and has no table component.
- A message MUST carry at most two action rows, or one select menu. Discord's hard limits — 5 buttons per action row, 40 components per message, 25 options per string select — are the ceiling, not the target.
- Any choice with more than five and fewer than twenty-six options MUST use a select menu rather than buttons.
- The member MUST never be asked to type an identifier. Games and tables are chosen by autocomplete.

### REQ: acknowledge-inside-three-seconds

Every interaction MUST be acknowledged within Discord's three-second window.

- Any handler that cannot complete within that budget MUST defer and complete by editing the deferred response.
- Follow-up edits MUST occur inside the 15-minute interaction-token lifetime; work that could exceed it MUST NOT be modelled as a follow-up edit.
- A modal, where used, MUST be the first response to its interaction — Discord does not permit a modal after a defer — so any flow reaching a modal MUST do so from a button whose handler performs no slow work first.

### REQ: results-carry-the-next-action

A read that cannot lead anywhere is a missed conversion.

- Every `/games` result MUST carry **Start a session** (handing straight to an `/lfg` draft with the game pre-filled) and **Upcoming** (sessions already scheduled for that game).
- Every `/table` result MUST carry **Hold**, subject to identity tier.
- Every `/tonight` occurrence MUST carry the ToGethered night link.

### REQ: unbound-and-unauthorised-answers-are-quiet

- In a guild with no venue binding, every command MUST answer with one ephemeral message naming the operator-console URL, and MUST perform no domain read.
- `/gametable` MUST set `default_member_permissions` requiring `Manage Guild` so Discord hides it from ordinary members, and MUST additionally verify the invoking member resolves to a Sneat identity holding an operator role on the bound Space. The Discord permission is necessary, never sufficient.
- Read commands MUST be available to any guild member with no Sneat account and no Space role.

### REQ: commands-registered-per-guild

Commands MUST be registered per guild rather than globally.

- Guild command updates apply immediately; global commands propagate on a rolling cache and can take up to an hour.
- Per-guild registration means an unbound guild sees no GameTable commands at all.
- Registration MUST be diff-based rather than re-registering on every boot: Discord permits 200 application-command creates per guild per day.

## Acceptance Criteria

### AC: five-commands-registered-not-nine

Scenario: The application registers its command surface in a bound guild
Given a guild bound to a venue Space
When command registration completes
Then exactly `/tonight`, `/games`, `/table`, `/lfg`, `/me` and `/gametable` are registered, and none of `/today`, `/tomorrow`, `/week`, `/calendar`, `/events`, `/tables`, `/book`, `/my`, `/start` or `/help` exists.

### AC: lookup-is-invisible-to-the-channel

Scenario: A member checks table availability in a busy channel
Given a member in `#general` of a bound guild
When they run `/table when:Saturday people:2 kind:6x4`
Then the answer is visible only to them, no message appears in the channel, no other member is notified, and the answer carries a *Share to channel* control.

### AC: wargaming-query-distinguishes-table-kind

Scenario: A wargamer checks for a 6×4 before travelling
Given a venue whose table assets include two `wargame_6x4` tables and six 4-seaters, with both 6×4 tables reserved on Saturday afternoon
When a member runs `/table when:Saturday 14:00 kind:6x4`
Then the answer states that no 6×4 table is free at that time and offers the venue's next times at which one is, and it does not offer a 4-seater as a substitute.

### AC: library-query-respects-players-and-duration

Scenario: Four people with ninety minutes ask what to play
Given a venue library containing titles both inside and outside a 4-player, 90-minute envelope, with some copies currently in use
When a member runs `/games players:4 minutes:90`
Then every result seats four, fits inside ninety minutes, and has an available copy, and every result carries **Start a session** and **Upcoming** controls.

### AC: no-answer-renders-as-a-table

Scenario: A member runs a command that returns many results on a phone
Given a query matching twelve games
When the response renders
Then it is a vertical list of at most one line per result inside a single embed, carries at most two action rows or one select menu, and contains no column-aligned or multi-column layout.

### AC: slow-query-defers-rather-than-failing

Scenario: An availability query takes longer than three seconds
Given a `/table` query whose backing reads exceed the interaction acknowledgement budget
When the member submits it
Then the interaction is acknowledged with a deferred response inside three seconds, and the answer arrives as an edit to that response.

### AC: unbound-guild-performs-no-domain-read

Scenario: A command runs in a guild with no venue binding
Given a guild with no GameTable binding
When a member runs `/tonight`
Then one ephemeral message names the operator-console URL, and no venue, table, library or occurrence read is performed.

## Open Questions

1. `/lfg` versus `/play` for the session command. `/lfg` is recommended because it is the term the communities actually use, and Discord has no command aliases, so one name must win. It reads jargon-heavy for a board-game café audience.
2. Should `/table` be able to hold a table for a member who is not linked, on the strength of their Discord identity alone? [Discord Identity Linking](../discord-identity-linking/README.md) currently says no; a hold is a commitment.
3. Should the venue be able to rename the command set (e.g. `/gathering` rather than `/tonight`)? Venue-branded commands are attractive and multiply the registration surface.
4. Should `/games` expose complexity as a filter as well as a badge? It is the third most common café question after players and duration.

---
*This document follows the https://specscore.org/feature-specification*
