---
format: https://specscore.org/feature-specification
status: Draft
---

# Feature: Discord Venue Broadcasts

> [SpecsCore.**Studio**](https://specscore.studio): | [Explore](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/discord-venue-integration/discord-venue-broadcasts?op=explore) | [Edit](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/discord-venue-integration/discord-venue-broadcasts?op=edit) | [Ask question](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/discord-venue-integration/discord-venue-broadcasts?op=ask) | [Request change](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/discord-venue-integration/discord-venue-broadcasts?op=request-change) |
**Status:** Draft
**Source Ideas:** discord-integration
**Supersedes:** —

## Summary

Outbound posting from GameTable into a venue's Discord: native Discord Scheduled Events minted from Calendarius happenings, a weekly what's-on digest, night-of reminders, and tournament round pairings carrying the physical table number.

Everything here is one-directional. No member has to do anything, nobody needs an account, and no interaction endpoint is required — which is why this Feature alone is a shippable, sellable milestone (MVP-1 in [the research](../../../research/discord-integration-2026-08-19.md#23-mvp-scope)).

## Problem

The organiser's most repetitive weekly chore is telling their community what is on. They do it by hand, in their own server, every week, and it is the visible measure of whether they look organised. Discord's native Scheduled Events would help, but recurrence only shipped recently and the venues surveyed still re-post manually or run the whole thing through a plain chat channel.

There is a second problem underneath it. A venue with six weekly nights has *six* things to publish and a tournament schedule on top; the cost of publishing is what makes them publish less than they should, and an unpublished night is an empty table.

And on the tournament side there is a gap nobody has closed: Wizards' own EventLink integrates with Discord only far enough to create a server and share an event code — pairings live in the Companion app. Best Coast Pairings has no Discord integration found at all. The community sits in Discord waiting to be told where to sit.

## Behavior

### REQ: scheduled-events-minted-from-calendarius

GameTable MUST project a venue's Calendarius happenings into native Discord Scheduled Events rather than building a calendar of its own.

- Events are created with `entity_type: EXTERNAL`, `entity_metadata.location` set to the venue's street address, an explicit `scheduled_end_time`, and `channel_id` null. A physical venue's night is not a voice event.
- Discord's `recurrence_rule` is used where the happening's recurrence fits it. Where it does not — Discord permits only a single day-of-month for monthly recurrence and a single weekday for every-other-week — GameTable MUST mint individual occurrences instead of distorting the schedule to fit.
- The projection horizon MUST be bounded and configurable, defaulting to **8 weeks**, refreshed weekly. Discord caps a guild at 100 events in `SCHEDULED` or `ACTIVE` status; six weekly nights across eight weeks is 48, and a venue with twelve weekly activities would exceed the cap at that horizon.
- The event description MUST carry the ToGethered night link, so the Discord event and any pasted link lead to the same aggregate.
- A happening cancelled in GameTable MUST set the Discord event to `CANCELED` and MUST NOT delete it. Members who signalled interest are entitled to see that it was cancelled rather than that it vanished.
- GameTable owns these events as a projection and MAY overwrite them. It MUST NOT modify or delete guild events it did not create.

### REQ: interested-is-a-signal-never-attendance

GameTable MAY read a Discord event's interested-user list and MUST NOT present it as attendance.

- Where both numbers exist, the operator console MUST show them side by side and label them distinctly, e.g. *"Discord interest: 18 · Confirmed: 11"*.
- The interested count MUST NOT feed capacity, seat allocation, table counts, or any figure the operator would act on as a headcount. Discord's Interested list has no cap, no confirmation and no relationship to a seat.

### REQ: exactly-two-scheduled-posts

The venue MUST have exactly two recurring scheduled posts, both individually switchable, and no others.

1. **Weekly digest** — one message at a venue-configured local time, default Sunday 19:00, listing the coming week's nights with time, activity, and seats remaining where capacity is known, plus one link. Default: on.
2. **Night-of reminder** — one message a configurable interval before start, default 3 hours, only for nights that have a capacity or any sign-ups. Default: on.

Any further automated post is out of scope for this Feature. Each additional scheduled message measurably increases the chance the bot is muted, which is operationally identical to being removed.

### REQ: round-pairings-carry-the-table-number

When a competition round starts, GameTable MUST post one message per round into the `competitions` channel, and every pairing line MUST carry the physical table number GameTable allocated.

- The post is a projection of Competios public projections with GameTable's table allocation layered on. GameTable MUST store only typed opaque references to Competios entities and MUST NOT derive or copy Competios identifiers.
- Players are mentioned at most once each. Above a configurable participant threshold (proposed 16) the post MUST mention nobody and rely on per-player DMs and `/me`, because Discord's AutoMod treats high mention counts as spam.
- The post carries a standings link. It MUST NOT carry score-entry controls: results are entered by the organiser in Competios.
- Nothing in this Feature converts a Discord RSVP, a ToGethered intent or a session join into a competition entry.

### REQ: session-changes-edit-never-repost

Every change to a published artifact MUST edit the original message rather than post a new one.

- Session state changes, digest corrections and pairing corrections all edit in place.
- The single exception is the drop-out notice ("a seat opened"), which is one new message that mentions nobody.
- `@everyone` and `@here` MUST never be used, and MUST NOT be configurable.

### REQ: broadcast-failures-are-named-not-retried

A post that fails for a configuration reason MUST become a named operator-console condition, not a retry loop.

- HTTP 403 and Discord error codes 50001 (missing access) and 50013 (missing permissions) are **durable** configuration failures: disable posting to that channel, fall back to the venue channel where one is configured, and raise the condition. Do not retry on a timer.
- Rate-limited responses honour `retry_after` and `X-RateLimit-*`. Retries MUST be bounded: 10,000 invalid requests within 10 minutes triggers a temporary Cloudflare ban on the calling IP, which for a shared host means one venue's misconfiguration can silence the fleet.
- A scheduled post whose window has passed MUST be skipped rather than posted late. A Sunday digest posted on Monday is noise.
- Every broadcast MUST be idempotent under retry, keyed on (venue, purpose, occurrence).

## Acceptance Criteria

### AC: weekly-nights-appear-as-native-discord-events

Scenario: A venue's real recurring schedule is projected into its guild
Given The Gathering's six recurring Calendarius happenings (Board Games Mon, Kill Team Wed, Yu-Gi-Oh Thu, MTG Thu and Sun, 40k/AoS Sat, Pokémon Sat) and a bound guild
When the Scheduled Events sync runs
Then the guild contains external Discord Scheduled Events covering the next 8 weeks, each carrying the venue's street address as its location and the ToGethered night link in its description, and the total count of SCHEDULED events created by GameTable does not exceed the configured horizon.

### AC: cancelled-happening-cancels-not-deletes

Scenario: The operator cancels one week's game night
Given a projected Discord Scheduled Event for Monday's Board Games night
When the operator cancels that occurrence in GameTable
Then the Discord event's status becomes `CANCELED` and the event still exists in the guild.

### AC: digest-posts-once-unattended

Scenario: The weekly digest goes out without anyone touching it
Given a venue with the digest enabled and a configured venue channel
When the configured local time arrives
Then exactly one message is posted listing the coming week's nights, and re-running the scheduler within the same window posts nothing further.

### AC: interested-count-never-presented-as-attendance

Scenario: 18 people mark Interested on a 24-seat night with 11 confirmed
Given a Discord Scheduled Event with 18 interested users and a GameTable occurrence with 11 confirmed attendees
When the operator opens the console for that night
Then both numbers are shown with distinct labels, and no capacity, seat-allocation or table-count figure anywhere in the product is derived from the interested count.

### AC: pairings-name-the-physical-table

Scenario: Round 2 of a store championship starts
Given a Competios competition running at the venue with fixtures allocated to physical tables by GameTable
When round 2 begins
Then one message is posted to the competitions channel in which every pairing line names the physical table number, each participant is mentioned at most once, and the message contains no control that submits a result.

### AC: revoked-permission-stops-posting-and-raises-a-condition

Scenario: The bot loses permission to post in the competitions channel
Given a venue with `competitions` mapped to `#tournaments`
When Discord returns 50013 for a pairing post
Then posting to `#tournaments` is disabled, the pairing is posted to the venue channel if one is configured, an operator-console condition names the channel and the missing permission, and no timed retry against `#tournaments` occurs.

## Open Questions

1. What is the correct mention threshold above which a pairing post mentions nobody? 16 is proposed and unvalidated against Discord's AutoMod defaults.
2. Should the weekly digest include LFG sessions looking for players, or only venue-published nights? Including them raises fill rates and lengthens a post that must stay inside one embed.
3. Should a venue be able to author a one-off announcement from the operator console into the `announcements` purpose? It is the obvious next broadcast and is deliberately not in this Feature's scope.

---
*This document follows the https://specscore.org/feature-specification*
