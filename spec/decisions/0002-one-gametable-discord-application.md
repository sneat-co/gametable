---
format: https://specscore.org/decision-specification
status: Draft
---

# Decision: One GameTable-branded Discord application is the venue's single Sneat bot

**Status:** Draft
**Date:** 2026-08-19
**Owner:** alex
**Tags:** discord,product,architecture
**Source Idea:** discord-integration
**Supersedes:** —
**Superseded By:** —

## Context

The existing Telegram venue bot is provisioned per venue: the owner pastes their own bot token into GameTable, it is stored encrypted, and `sneat-go` builds one `botsfw.BotSettings` per connected venue at startup. The tenancy boundary *is* the bot process, so no tenancy model was ever needed.

Discord does not work that way. One Discord application serves every guild it is installed into. That forces two questions at once, and they are usually conflated:

1. **Whose brand appears in the venue's member list** — GameTable's, Sneat's, or one bot per Sneat product (GameTable, ToGethered, Competios)?
2. **Where does the `guild_id → spaceID` binding live** — in GameTable, or in the `sneat-bots` platform that every future Sneat product would share?

The pilot plan's first founder decision is relevant to the first question: *"GameTable stays the branded front door; ToGethered and Competios provide the RSVP and competition engines beneath it."* Discord's own constraints are relevant to both: verification review is per application at 75+ guilds, and every additional application in a venue's server is another install, another set of permissions, and another name in the member list.

## Decision

There is **one GameTable-branded Discord application**, and it is the venue's single Sneat bot in that guild. ToGethered's intent capabilities and Competios' competition capabilities surface *through* it rather than through applications of their own.

A guild is bound to exactly one venue Space and a venue Space to at most one guild. The binding is created only from an authenticated operator session on `gametable.space`, carrying a signed single-use `state`; installing from Discord's application directory without it creates no binding. Every interaction resolves its venue from `guild_id` and never from a user-supplied option.

The `bots-fw-discord` adapter is kept product-neutral, so ToGethered or Competios could mint their own applications later without a second adapter — but doing so is a decision to be taken deliberately, not a default.

The binding record is owned by GameTable for now, under the venue Space. It is acknowledged as platform-shaped, and question 2 above is left explicitly open.

## Rationale

A bot in a 1,000-member Discord server is seen daily by exactly the audience GameTable wants and costs nothing per impression. That makes the application name a marketing asset, and the founder's own framing already puts GameTable in front. A venue owner who bought GameTable and finds a bot called "Sneat" in their server has been given a worse product for an internal reason.

More decisively, asking a venue to install three bots to get one product is a setup flow that does not survive contact with a busy shop owner. One install, one permission grant, one name.

Binding from the operator console rather than from the Discord directory is what makes tenancy safe. A directory install is an anonymous act by whoever happens to hold `Manage Guild`; the signed `state` proves that a person with authority over the *venue* asked for this specific guild. Resolving the venue from `guild_id` alone — never from user input — is the single control that prevents one venue's table occupancy appearing in another venue's server, which is the highest-severity failure mode in the whole integration.

Owning the binding in GameTable is chosen for now because GameTable ships first and would otherwise be blocked on a platform decision nobody is ready to take. That is a deliberate, recorded piece of debt, not an oversight.

## Declined Alternatives

### One Sneat-platform Discord application

A single application carrying every Sneat product's capabilities, with the venue's active modules deciding what appears. Cleanest for the platform: one verification, one binding model, one install for a venue using several products. Declined because it contradicts the founder's branded-front-door decision, buries the product the venue actually bought, and makes every product's Discord surface wait on a shared release train.

### One application per Sneat product

GameTable, ToGethered and Competios each ship their own bot. Cleanest ownership boundaries, and each product controls its own release. Declined because a venue would install three bots, grant three permission sets, and see three names for one product experience — and because each application carries its own verification at 75+ guilds.

### Guild binding claimed from inside Discord

An admin runs `/gametable connect` in the guild and picks their venue from a list. Fewer steps. Declined because it makes Discord guild permission the authority over venue tenancy, and Discord guild ownership transfers casually and is regularly held by whoever created the server years ago — a graduated committee member, in the university-society case.

## Consequences at Decision Time

- GameTable acquires a genuinely new tenancy concept — the guild binding — with no Telegram analogue and no existing home in the codebase.
- The per-venue self-service bot-token model does not generalise to Discord. Discord secrets (bot token, client secret, public key) are one set, in Secret Manager, not per venue.
- ToGethered and Competios capabilities reaching Discord do so through GameTable's application, which makes GameTable a dependency of their Discord stories and is a coordination cost to be paid consciously.
- Verification review at 75+ guilds applies to one application. A public privacy policy is needed before the first venue installs, not before the seventy-fifth.
- If the binding is later moved to `sneat-bots`, it is a migration of live records. The cost of that migration is the price of shipping now.
- A chain with two shops, or a convention with one year-round community server, cannot yet be expressed — one-to-one is a real product limit accepted for MVP.

## Observed Consequences

None observed yet.

## Affected Features

- [discord-venue-integration](../features/discord-venue-integration/README.md)
- [discord-identity-linking](../features/discord-venue-integration/discord-identity-linking/README.md)

---
*This document follows the https://specscore.org/decision-specification*
