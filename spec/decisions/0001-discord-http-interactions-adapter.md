---
format: https://specscore.org/decision-specification
status: Draft
---

# Decision: Discord ships as an HTTP-interactions bots-fw adapter, with no gateway connection

**Status:** Draft
**Date:** 2026-08-19
**Owner:** alex
**Tags:** discord,architecture,bots-go-framework
**Source Idea:** discord-integration
**Supersedes:** —
**Superseded By:** —

## Context

Backstage decision 0003 approved Discord as parallel investment and named its own review trigger: *"Discord adapter design review against the bots-fw adapter standard."* That review found no Discord code anywhere in `bots-go-framework` — `grep -rli discord` across all seventeen repositories returns zero matches, and `botsfwconst.Platform` is a closed four-value enum. Discord is greenfield.

A Discord application can be built two ways. The **gateway** way holds a persistent websocket and receives the full event stream. The **HTTP interactions** way registers an Interactions Endpoint URL, receives only interactions, and verifies each request's Ed25519 signature; Discord's documentation states plainly that the webhook method *"does not require a connected client."*

Sneat's bot hosts are request-scoped Cloud Run processes. Every existing adapter — Telegram, WhatsApp — is a webhook adapter. A gateway connection would be the first persistent outbound websocket in the fleet, and would need connection management, resumption and sharding that nothing in `bots-fw` models.

Separately, gateway access to message content, guild members or presence requires **privileged intents**, which trigger Discord's verification review at 75+ guilds and require telling venue owners that GameTable reads their members' messages.

## Decision

`bots-fw-discord` is a new `bots-go-framework` adapter implementing the existing `WebhookHandler` seam, serving Discord **HTTP interactions only**. It holds no gateway connection, requests no privileged intents, and verifies every inbound request's Ed25519 signature over the raw body inside `GetBotContextAndInputs` before any parsing or tenant resolution. Outbound work uses the Discord REST API.

The adapter follows the bots-fw adapter *standard* — progressive degradation, the `WebhookHandler` contract, the `botkb` keyboard model — but not the WhatsApp adapter's *shape*. WhatsApp degrades rich messages downward; Discord is strictly richer than Telegram and requires new upward primitives in `bots-fw` (ephemeral visibility, deferred responses with an acknowledgement deadline, modals, typed command registration) which are added upstream rather than worked around in the consumer.

## Rationale

Everything the designed feature set needs arrives as an interaction. Slash commands, buttons, select menus and modal submissions are all interactions. Scheduled Events, channel posts and role-connection metadata are all REST calls. Nothing in the MVP or in waves 1–3 of the roadmap needs an event we can only get from the gateway.

The gains are concrete: the adapter deploys exactly like every other Sneat webhook; there is no connection budget, no sharding, no resumption logic; and there are no privileged intents, so the verification story at 75+ guilds is simple and the privacy conversation with a venue owner is "we never read your members' messages".

The losses are real and each has an acceptable mitigation. We do not learn immediately that the bot was kicked or a channel deleted — we detect it on the next failed post (Discord error codes 50001/50013/10004) and mark the binding detached. We cannot observe reactions — we use buttons, which are interactions and a better UX regardless. We cannot read message content — that was independently rejected, because it is the only thing standing between us and the `MESSAGE_CONTENT` intent.

The one thing that would force a gateway is a presence-driven or live-channel-membership feature. None is proposed, and if one is ever wanted, this decision is the artifact to revisit rather than a constraint to quietly break.

## Declined Alternatives

### Gateway-connected adapter

Hold a websocket, receive the full event stream, react to messages, reactions, presence and guild changes in real time. Declined because it needs infrastructure `bots-fw` does not model and Cloud Run does not suit, requires privileged intents for anything genuinely useful, and buys capabilities the designed feature set does not use.

### A standalone Discord service outside bots-go-framework

Discord interactions are request/response HTTP with a hard deadline, structurally closer to a plain handler than to a chat bot, so a bespoke service would be simpler in isolation. Declined because it would abandon the things `bots-fw` genuinely provides and GameTable genuinely needs: the platform-user-to-app-user identity mechanism, the bot registry, the store abstraction, the callback routing model, and the established `sneat-go` host wiring — and would guarantee that GameTable's Discord and Telegram surfaces drift apart.

### Outbound webhooks only, no application at all

The venue pastes a Discord incoming-webhook URL into GameTable; GameTable posts to it. No OAuth, no verification, no tenancy model, no adapter. Declined as an end state because it is one-directional and cannot answer a question — but retained as the shape of MVP-1, which is why MVP-1 is separable and shippable first.

## Consequences at Decision Time

- A new `bots-fw-discord` module, estimated at 3,000–4,000 implementation lines with a comparable test ratio, benchmarked against `bots-fw-whatsapp` v0.9.1 (2,989 implementation, 3,613 test).
- Seven additions to `bots-fw`, including the first interaction-shaped webhook input and the first ephemeral-visibility concept. These are upstream framework changes, not GameTable-local ones.
- The first Ed25519 verification anywhere in the framework: `grep -rli ed25519` currently returns zero matches.
- Bot-kick and channel-deletion detection becomes lazy rather than immediate, so the binding lifecycle must tolerate discovering a detachment late.
- Reaction-based UX is permanently off the table for Discord, which is a constraint on future design and, in the authors' view, an improvement.
- Revisiting this decision later means adding a gateway alongside the webhook path rather than replacing it, so the cost of being wrong is additive rather than a rewrite.

## Observed Consequences

None observed yet.

## Affected Features

- [discord-venue-integration](../features/discord-venue-integration/README.md)
- [discord-venue-commands](../features/discord-venue-integration/discord-venue-commands/README.md)
- [discord-venue-broadcasts](../features/discord-venue-integration/discord-venue-broadcasts/README.md)

---
*This document follows the https://specscore.org/decision-specification*
