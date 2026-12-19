---
format: https://specscore.org/feature-specification
status: Draft
---

# Feature: Discord Identity Linking

> [SpecsCore.**Studio**](https://specscore.studio): | [Explore](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/discord-venue-integration/discord-identity-linking?op=explore) | [Edit](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/discord-venue-integration/discord-identity-linking?op=edit) | [Ask question](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/discord-venue-integration/discord-identity-linking?op=ask) | [Request change](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/discord-venue-integration/discord-identity-linking?op=request-change) |
**Status:** Draft
**Source Ideas:** discord-integration
**Supersedes:** —

## Summary

Linking a Discord account to the same Sneat person the player uses on Web and Telegram, including what an unlinked Discord user may do, OAuth2 linking at the point of commitment, and Discord Linked Roles metadata.

## Problem

A player who books a table on `gametable.space`, RSVPs from a Telegram bot, and joins a session in Discord must be one person, or the venue's relationship graph — the thing GameTable claims survives spreadsheets, committee turnover and a change of ownership — is three unrelated fragments.

At the same time, demanding an account before anyone can ask what is on would kill the integration on contact. Discord's whole appeal is that the member is already there, already identified, and already reachable.

The founder's standing rule resolves the tension in principle — forms fill without auth, sign-in is required at submit, anonymous auth is rejected, and an account exists to *connect players*, so it is required for multiplayer only — but Discord is a case the rule has not been applied to. A Discord user is **not anonymous**: Discord has authenticated them and handed us a stable ID and a display name. So the question is not whether they can act without an account; it is at which act their identity must become a person who exists across all three surfaces.

## Behavior

### REQ: three-identity-tiers

The integration MUST recognise exactly three tiers, and the boundary between the second and third MUST be *does this action create an obligation for someone else*.

| Tier | Who | May | May not |
|---|---|---|---|
| **Guest** | Any guild member, nothing recorded | `/tonight`, `/games`, `/table` (read); view any session, event or bracket; mark Interested on a Discord event | Anything that consumes a venue resource or that another person depends on |
| **Known** | Discord identity recorded as a bots-fw platform user; no Sneat link | Join and leave an LFG session; participate in its thread | Cause a table hold or confirmation; enter a competition; receive DMs; appear on the operator's roster as an identified person |
| **Linked** | Discord identity attached to a Sneat user | Everything: holds, bookings, competition registration, DMs, continuity across Web and Telegram | — |

- Browsing MUST require nothing. A venue's public information is public.
- Joining a session is a soft signal and MUST be available at the Known tier, so that the join is never lost behind an auth wall.
- Holding or confirming a table, entering a competition, and receiving DMs MUST require the Linked tier.

### REQ: linking-is-triggered-by-the-action-never-by-a-wall

The link prompt MUST appear at the moment the member's action becomes a commitment, and the action already taken MUST be preserved.

- A member who joins a 3/4 session is joined immediately and told so. When the session fills and GameTable is about to confirm a table, each unlinked participant receives an ephemeral prompt to link — and their join is already recorded and is not lost while they link.
- This is the same behaviour ToGethered already implements on the web (draft anonymously, sign in at submit, draft preserved across the redirect). It is one product behaviour on a second surface, not a new policy.
- A member who declines to link MUST keep their join and MUST be shown, once and without nagging, what they are not getting.

### REQ: oauth2-with-minimum-scope

Linking MUST use Discord OAuth2 with the minimum scope the tier needs.

- `identify` only for account linking. `role_connections.write` is added only when Linked Roles ship.
- `email` MUST NOT be requested. GameTable does not need a Discord-sourced email and requesting one invites identity matching by email, which this Feature forbids.
- The authorisation round-trip MUST carry a signed, single-use, short-lived `state` binding the browser session to the Discord user and the originating guild; a returned `state` that does not verify MUST be rejected.

### REQ: one-person-many-platform-identities

Linking MUST promote the existing platform-user record rather than create a parallel person.

- A Sneat user is the identity; a Discord user ID and a Telegram user ID are credentials attached to it. This is the framework's existing platform-user-to-app-user mechanism and MUST be reused rather than reimplemented.
- If the member is already authenticated on `gametable.space` when the round-trip begins, the Discord credential attaches to that existing user. If not, they sign in — creating an account only if they have never had one.
- A Discord ID already attached to a different Sneat user MUST be refused with an explanation, never silently re-attached.
- Unlinking MUST be possible from `/me` and MUST retain historical attendance against the person, not delete it.

### REQ: never-match-identities-by-heuristic

GameTable MUST NOT match a Discord user to an existing Sneat user by display name, nickname, email guess, or any similarity heuristic. Identity is established by the member completing the OAuth2 round-trip and by nothing else. Venue communities are full of name collisions, and a heuristic merge is a data-protection incident with a person's name on it.

### REQ: linked-roles-metadata-not-role-assignment

Where GameTable exposes community status to Discord, it MUST do so by publishing application role-connection metadata, and MUST NOT assign, remove or manage any Discord role.

- The application registers a role-connection metadata schema of at most five entries and updates a member's values after they link.
- The venue's own Discord administrators create whatever role they wish, gated on that metadata. GameTable never requests *Manage Roles*.
- Proposed schema, and five is a hard platform cap so this list is a real design decision: `sessions_attended` (integer ≥), `member_since` (datetime ≤), `is_venue_staff` (boolean), `competitions_entered` (integer ≥), `verified_member` (boolean).
- This is post-MVP: the metadata is meaningless until a venue has attendance history.

### REQ: authorisation-never-derives-from-discord

Operator authority MUST derive from the venue Sneat Space's role model. A Discord guild permission or role MUST NOT grant any GameTable capability beyond what an ordinary member has. Discord guild ownership transfers casually and is often held by whoever created the server years ago; venue authority is a business fact and lives with the business record.

### REQ: dm-reachability-is-a-linked-capability-and-a-durable-state

- DMs MUST be sent only to Linked members, and only about commitments they personally made.
- A member who has blocked the bot or disabled DMs MUST be recorded as unreachable and MUST NOT be retried. Discord returns a distinct error for this, and it is a durable state rather than a transient failure.
- `/me` MUST expose notification preferences (session, booking, competition), all defaulting to on because all three are consequences of the member's own actions.

## Acceptance Criteria

### AC: browsing-requires-nothing

Scenario: A member with no account looks up the venue
Given a guild member who has never linked an account
When they run `/tonight` and `/games`
Then both answer fully, no link prompt appears, and no account is created.

### AC: join-is-preserved-across-linking

Scenario: An unlinked member joins a session that later fills
Given a session at 3 of 4 players and an unlinked member Sean
When Sean taps Join, and a fourth player joins an hour later
Then Sean is recorded as a participant at the moment he tapped Join, and the link prompt he receives when the table is confirmed does not require him to re-join, and abandoning the prompt leaves his participation intact.

### AC: hold-requires-linking

Scenario: An unlinked member tries to hold a table
Given an unlinked guild member
When they tap Hold on a `/table` result
Then no hold is created, they are prompted to link, and completing the link creates the hold they asked for without them repeating the selection.

### AC: one-person-across-three-surfaces

Scenario: A player who already uses the web portal links their Discord
Given a Sneat user with an existing GameTable booking made on the web, signed in on `gametable.space`
When that person completes the Discord link round-trip
Then `/me` in Discord lists the booking made on the web, and exactly one person record exists carrying both a Discord credential and the original account.

### AC: discord-id-cannot-be-claimed-twice

Scenario: A Discord account already linked elsewhere
Given Discord user `D` linked to Sneat user `A`
When someone completes a link round-trip for Discord user `D` while signed in as Sneat user `B`
Then the link is refused with an explanation, and `A`'s link is unchanged.

### AC: no-role-is-ever-written

Scenario: A member reaches ten attended sessions
Given a venue using Linked Roles metadata with a `@Regular` role gated on `sessions_attended >= 10`
When the member's tenth attendance is recorded
Then GameTable updates only that member's role-connection metadata, performs no role add or remove against the guild, and the application holds no *Manage Roles* permission.

## Open Questions

1. Are role-connection metadata values per-user-per-application rather than per-guild? If so, a player active at two GameTable venues gets one `sessions_attended` figure across both unless we scope it — and scoping costs one of only five available keys.
2. Should the Known tier exist at all, or should joining a session require linking? Requiring it is simpler and loses joins; the recommendation is to keep the tier and measure the link-through rate at commitment.
3. What is the retention policy for a Known-tier Discord identity that never links — is an unlinked platform user purged, and after how long?
4. Should venue staff be able to see a Known-tier participant's Discord display name on the roster, given they have not consented to a GameTable account? Proposed yes, since it is public in the guild, but it deserves an explicit ruling.

---
*This document follows the https://specscore.org/feature-specification*
