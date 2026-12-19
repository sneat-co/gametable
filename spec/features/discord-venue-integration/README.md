---
format: https://specscore.org/feature-specification
status: Draft
---

# Feature: Discord Venue Integration

> [SpecsCore.**Studio**](https://specscore.studio): | [Explore](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/discord-venue-integration?op=explore) | [Edit](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/discord-venue-integration?op=edit) | [Ask question](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/discord-venue-integration?op=ask) | [Request change](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/discord-venue-integration?op=request-change) |
**Status:** Draft
**Source Ideas:** discord-integration
**Supersedes:** —

## Summary

Binding a venue Sneat Space to a Discord guild: installation, channel configuration, staff permissions, multi-tenant isolation, and the lifecycle of a bot that can be removed, re-added, or lose channel access.

This is the parent Feature of the Discord surface, and it owns the *binding* and nothing else. What the bot says and does lives in its three children. Design evidence and the full architecture rationale are in [Research: GameTable on Discord — 2026-08-19](../../research/discord-integration-2026-08-19.md).

## Contents

| Child | Description |
|---|---|
| [discord-venue-broadcasts](discord-venue-broadcasts/README.md) | Outbound posting from GameTable into a venue's Discord: native Discord Scheduled Events minted from Calendarius happenings, a weekly what's-on digest, night-of reminders, and tournament round pairings carrying the physical table number. |
| [discord-venue-commands](discord-venue-commands/README.md) | The inbound slash-command surface answering questions no generic Discord bot can answer: what is on at this venue now, which physical tables are free, and what the venue's real game library can seat tonight. |
| [discord-identity-linking](discord-identity-linking/README.md) | Linking a Discord account to the same Sneat person the player uses on Web and Telegram, including what an unlinked Discord user may do, OAuth2 linking at the point of commitment, and Discord Linked Roles metadata. |

## Problem

A venue's community already lives in a Discord guild. The Gathering, The Trading Post (1,000+ members) and UL Games Society all run on Discord and Facebook; none of them is going to move. GameTable's existing answer is paste-a-link, which works but leaves the venue's real operational data — which tables exist, which are free, what is on the shelf — outside the room where the community actually talks.

Before any of that data can reach a Discord channel, one boring thing has to be right and currently is not modelled at all: **which Sneat Space does this guild belong to, who in it may configure the bot, and what happens when someone kicks the bot or deletes the channel it posts to.** Getting this wrong does not produce a missing feature; it produces one venue's private table occupancy appearing in another venue's server.

The existing Telegram venue bot never had to solve this. A Telegram venue bot is one token per venue, pasted in by the venue owner, so the tenancy boundary *is* the bot process. On Discord one application serves every guild, so tenancy has to be modelled explicitly.

## Behavior

### REQ: guild-to-space-binding

A Discord guild MUST be bound to exactly one GameTable venue Space, and a venue Space MAY be bound to at most one guild.

- The binding record is owned by GameTable and stored under the venue Space, not in a Discord-keyed global collection. It carries `guildID`, `spaceID`, the Sneat user who authorised it, the timestamp, and the guild name captured at bind time for the operator console to display.
- The binding is created by an operator who is **already an authenticated owner or administrator of the venue Space**. The flow starts inside `gametable.space`, not inside Discord: the operator clicks *Connect Discord*, is sent through the Discord OAuth2 authorisation carrying a signed, single-use, short-lived `state` value naming the Space, and returns to the operator console.
- Installing the application from Discord's own directory without that signed `state` MUST NOT create a binding. In an unbound guild the bot answers every command with one ephemeral message naming the operator-console URL, and nothing else.
- A guild already bound to a different Space MUST be refused, naming the venue that currently holds it, rather than silently rebound.

### REQ: least-privilege-install

The application MUST request the minimum Discord permission set the configured capabilities need, and MUST degrade rather than fail when a permission is missing.

- Baseline scopes: `applications.commands` and `bot`. Baseline bot permissions: *View Channel*, *Send Messages*, *Embed Links*, in configured channels only.
- Further permissions are requested only when the venue enables the capability that needs them — *Manage Events* for Discord Scheduled Events, *Create Public Threads* and *Send Messages in Threads* for session threads. *Mention Everyone* is never requested.
- The `MESSAGE_CONTENT` privileged intent MUST NOT be requested. GameTable never reads member message text.
- When a post fails because a permission was revoked, the failure MUST surface on the operator console as a named, actionable condition ("GameTable can no longer post in #announcements") and MUST NOT be retried indefinitely.

### REQ: channel-mapping-with-one-default

Venue Discord configuration MUST default to **one channel**, and let the operator split later.

- On binding, the operator picks a single *venue channel*. Every broadcast goes there until they say otherwise.
- The model is a map from *purpose* to channel, where every purpose falls back to the venue channel when unset. Purposes: `schedule`, `sessions`, `competitions`, `announcements`.
- Channel selection MUST use a Discord channel select restricted to channels the bot can actually post in.
- A configured channel that has been deleted MUST fall back to the venue channel and raise the operator-console condition; it MUST NOT silently drop the post.

### REQ: staff-authority-derives-from-space-not-discord

Authority to configure GameTable MUST derive from the venue Sneat Space's own role model, never from Discord roles or Discord permissions.

- Discord's `Manage Guild` permission is a *necessary* condition for running an admin command in the guild, enforced through Discord's own default-member-permissions mechanism, but never a *sufficient* one: the acting user must additionally resolve, through [Discord Identity Linking](discord-identity-linking/README.md), to a Sneat identity holding an operator role on the bound Space.
- Read-only commands are available to any guild member holding no Space role at all.

### REQ: tenant-isolated-command-resolution

Every interaction MUST resolve its venue from the `guild_id` on the interaction payload, and MUST NOT accept a venue identifier supplied by the user.

- Commands invoked outside a guild resolve to the invoking user's own linked venues, and MUST require an explicit venue choice when the user is linked to more than one.
- Returned data MUST be filtered to the resolved Space in the domain layer, not in the presentation layer.

### REQ: reversible-lifecycle

Removal MUST be clean and re-installation MUST be idempotent.

- *Disconnect Discord* on the operator console revokes the binding, deletes the bot's registered guild commands and stops all broadcasts. It does not delete historical posts: GameTable does not own the venue's channel history.
- Being kicked from a guild MUST mark the binding `detached` rather than deleting it, so a re-install restores configuration instead of asking the operator to redo it. A detached binding older than the retention window is purged.
- Re-installing into the same guild with a valid `state` for the same Space MUST reattach the existing binding, not create a second one.

### REQ: interaction-verification-and-idempotency

The inbound interactions endpoint MUST verify Discord's Ed25519 request signature over the raw request body before any parsing, and MUST reject unverified requests with HTTP 401.

- Interactions are acknowledged inside Discord's three-second window; work that cannot finish in that window is deferred and completed by a follow-up edit.
- Every component interaction carries an idempotency key derived from the interaction `id`. A replayed interaction MUST NOT produce a second booking, a second session join or a second competition entry.
- Component `custom_id` values MUST fit Discord's 100-character limit by construction and MUST be validated where they are constructed, not where they are sent.

## Acceptance Criteria

### AC: binding-requires-space-authority

Scenario: Someone installs the app without going through the operator console
Given a Discord guild with no GameTable binding
When a guild administrator installs the GameTable application directly from Discord's application directory
Then no binding record is created, and every GameTable command in that guild answers with an ephemeral message directing the installer to connect the guild from `gametable.space`.

### AC: guild-cannot-be-bound-to-two-venues

Scenario: A second venue tries to claim a guild that is already bound
Given guild `G` is bound to Space `space-the-gathering`
When an operator of Space `space-trading-post` completes the Discord install flow targeting guild `G`
Then the binding is refused, the operator is told which venue currently holds the guild, and `space-the-gathering`'s binding is unchanged.

### AC: command-resolves-venue-from-guild-only

Scenario: A member tries to read another venue's tables
Given guild `G` is bound to Space `space-the-gathering`
When a member of `G` invokes a venue command with a crafted option value naming `space-trading-post`
Then the response contains only `space-the-gathering` data, because the venue was resolved from the interaction's `guild_id` and the supplied value was never read as a tenant selector.

### AC: unsigned-interaction-is-rejected

Scenario: A forged interaction reaches the endpoint
Given the Discord interactions endpoint is live
When a POST arrives whose `X-Signature-Ed25519` header does not verify against the raw body and the application public key
Then the endpoint responds 401, no handler runs, and no domain read or write is performed.

### AC: revoked-channel-permission-surfaces-not-crashes

Scenario: Staff remove the bot's access to the announcements channel
Given a venue whose `schedule` purpose maps to `#announcements`
When the bot's *Send Messages* permission in `#announcements` is revoked and the weekly digest falls due
Then the digest is not posted, the operator console shows a named condition identifying the channel and the missing permission, and no further retries are attempted for that channel until the operator resolves it.

### AC: reinstall-restores-configuration

Scenario: The bot is kicked and later re-added
Given a bound guild with `sessions` mapped to `#lfg` and `schedule` mapped to `#announcements`
When the bot is removed from the guild and, three days later, an operator re-runs *Connect Discord* for the same Space and guild
Then the existing binding is reattached with both channel mappings intact, and exactly one binding record exists for that guild.

## Open Questions

1. Should the venue-to-guild relationship stay strictly one-to-one? A chain with two shops, or a convention with a year-round community server, may want one guild fronting several venue Spaces. One-to-one is proposed for MVP because it makes `guild_id` a sufficient tenant key; many-to-one forces a venue selector into every interaction.
2. What is the retention window for a `detached` binding before it is purged?
3. Does the guild binding belong in GameTable at all, or is it a `sneat-bots` platform concern shared by every Sneat product that ever installs into a guild? See [Decision 0002](../../decisions/0002-one-gametable-discord-application.md); the answer changes where this record lives, not what it contains.

---
*This document follows the https://specscore.org/feature-specification*
