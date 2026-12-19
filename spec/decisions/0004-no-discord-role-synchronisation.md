---
format: https://specscore.org/decision-specification
status: Draft
---

# Decision: No bidirectional Discord role synchronisation; GameTable publishes Linked Roles metadata only

**Status:** Draft
**Date:** 2026-08-19
**Owner:** alex
**Tags:** discord,security,scope
**Source Idea:** discord-integration
**Supersedes:** —
**Superseded By:** —

## Context

Tabletop Discord servers use roles heavily and in a settled pattern: game-interest ping roles, an earned "Regular" or "Veteran" role that unlocks channels, and staff roles. It is natural to ask whether GameTable state should drive those roles — a member who has attended ten sessions becomes `@Regular` — and whether Discord roles should drive GameTable state, so that `@Staff` in Discord means operator in GameTable.

Two things constrain the answer. Reaction-role bots such as Carl-bot exist precisely so that staff never assign these roles by hand, and they are free, mature and well liked — self-service interest pings are a solved problem we would be competing with for no gain. And Discord provides a mechanism built for exactly the "external system knows something about this member" case: **Linked Roles**, where an application registers a role-connection metadata schema of at most five entries and updates a member's values after they link, leaving the guild's own admins to gate whatever role they like on it.

## Decision

GameTable never assigns, removes, or manages a Discord role, and never derives GameTable state from a Discord role. The application does not request the *Manage Roles* permission.

Where GameTable exposes community status to Discord, it does so by publishing **application role-connection metadata** and letting the venue's own administrators create roles gated on it. The proposed schema, constrained to Discord's five-entry cap, is `sessions_attended` (integer ≥), `member_since` (datetime ≤), `is_venue_staff` (boolean), `competitions_entered` (integer ≥) and `verified_member` (boolean).

Operator authority derives from the venue Sneat Space's role model. Discord's `default_member_permissions` requiring `Manage Guild` on the admin command is a convenience that hides it from ordinary members; it is never the authorisation check.

Linked Roles are post-MVP: the metadata means nothing until a venue has real attendance history, and shipping it empty makes it look broken.

## Rationale

Reading roles inward would make GameTable's data model a function of whatever a venue's Discord admins do at midnight. Roles get renamed, merged, duplicated and handed out as jokes; deriving venue authority from them means a rename is a privilege escalation.

Writing roles outward is worse. It requires *Manage Roles*, a high-trust permission a cautious owner will refuse; it must be reconciled continuously against a system we do not control; and every reconciliation bug is publicly visible to the whole community as someone losing a badge they earned. The blast radius of a bug is a community's social hierarchy.

Linked Roles gives the outcome venues actually want — regulars get recognised automatically — with none of that. We publish a fact about a member who chose to link. The venue decides what it means. We hold no dangerous permission and own no reconciliation loop.

The separation of authorisation from community status is what makes the whole thing safe. Discord guild ownership transfers casually and is often held by whoever created the server years ago; in the university-society case that person graduated. Venue authority is a business fact and belongs with the business record.

## Declined Alternatives

### Bidirectional role synchronisation

Discord roles map to GameTable roles and back, kept in sync. It is what the brief asks about and what an integration checklist would expect. Declined on permission risk, unbounded reconciliation cost, and a failure mode that is publicly humiliating for individual members.

### One-way GameTable to Discord role assignment

Only write, never read: GameTable grants `@Regular` and never interprets Discord roles. Simpler, and half the failure modes. Still declined, because it still needs *Manage Roles* and still owns a reconciliation loop against a system we do not control — and Linked Roles delivers the same outcome with neither.

### Reading Discord roles for authorisation only

Treat `Manage Guild` or a named staff role as sufficient to configure GameTable. Very convenient during setup. Declined because it makes Discord permission the authority over a venue's business configuration, and those two things drift apart the moment a server changes hands.

### Building our own interest-ping roles

GameTable assigns a `@Warhammer` role to members who mark Warhammer as an interest. Declined outright: Carl-bot does this well, free, and every server already knows how to use it. Competing here would spend our permission budget on a solved problem.

## Consequences at Decision Time

- The application permission set stays small and explainable to a cautious venue owner: view channel, send messages, embed links, plus events and threads where enabled.
- Venues wanting `@Regular` automation must wait for Linked Roles and must configure the gating role themselves — a real setup step we do not control and cannot do for them.
- Five metadata keys is a hard platform cap, so the proposed schema is close to final and adding a sixth means removing one.
- Role-connection metadata is per-user-per-application rather than per-guild, so a player active at two GameTable venues gets one `sessions_attended` figure across both unless it is scoped — and scoping costs one of the five keys. This is recorded as an open question rather than resolved.
- Venue staff identification in Discord depends on the member having linked, since `is_venue_staff` is only meaningful for a linked person.

## Observed Consequences

None observed yet.

## Affected Features

- [discord-identity-linking](../features/discord-venue-integration/discord-identity-linking/README.md)
- [discord-venue-integration](../features/discord-venue-integration/README.md)

---
*This document follows the https://specscore.org/decision-specification*
