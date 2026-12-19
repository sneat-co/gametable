---
format: https://specscore.org/decisions-index-specification
---

# Decisions

## Decisions

| # | Decision | Status | Date | Tags | Affected |
|---|----------|--------|------|------|----------|
| [0001](0001-discord-http-interactions-adapter.md) | Discord ships as an HTTP-interactions bots-fw adapter, with no gateway connection | Draft | 2026-08-19 | discord,architecture,bots-go-framework | [discord-venue-integration](../features/discord-venue-integration/README.md), [discord-venue-commands](../features/discord-venue-integration/discord-venue-commands/README.md), [discord-venue-broadcasts](../features/discord-venue-integration/discord-venue-broadcasts/README.md) |
| [0002](0002-one-gametable-discord-application.md) | One GameTable-branded Discord application is the venue's single Sneat bot | Draft | 2026-08-19 | discord,product,architecture | [discord-venue-integration](../features/discord-venue-integration/README.md), [discord-identity-linking](../features/discord-venue-integration/discord-identity-linking/README.md) |
| [0003](0003-lfg-intent-stays-in-togethered.md) | Looking-For-Players intent stays in ToGethered; GameTable owns the game, the table and the hold | Draft | 2026-08-19 | discord,domain-ownership,togethered | [looking-for-players-sessions](../features/looking-for-players-sessions/README.md), [table-space-management](../features/table-space-management/README.md) |
| [0004](0004-no-discord-role-synchronisation.md) | No bidirectional Discord role synchronisation; GameTable publishes Linked Roles metadata only | Draft | 2026-08-19 | discord,security,scope | [discord-identity-linking](../features/discord-venue-integration/discord-identity-linking/README.md), [discord-venue-integration](../features/discord-venue-integration/README.md) |
| [0005](0005-venue-rsvp-and-booking-ownership.md) | Eventius records who is coming; Bookius holds the table; ToGethered only decides where | Draft | 2026-09-01 | architecture,rsvp,bookings,ecosystem | [gaming-events-and-nights](../features/gaming-events-and-nights/README.md), [table-space-management](../features/table-space-management/README.md), [operator-console](../features/operator-console/README.md) |
| [0006](0006-backend-version-bumping-is-on.md) | Backend version bumping is on: every merge to main cuts a backend/vX.Y.Z tag | Draft | 2026-09-02 | ci,release,backend,versioning | [table-space-management](../features/table-space-management/README.md), [floor-plan-editor](../features/table-space-management/floor-plan-editor/README.md) |
| [0007](0007-no-public-floor-plan-read-endpoint.md) | The floor plan read route stays authenticated; a public read surface is a separate build | Draft | 2026-09-02 | floor-plan,api,auth,public-surface,scope | [floor-plan-editor](../features/table-space-management/floor-plan-editor/README.md), [player-public-experience](../features/player-public-experience/README.md) |
| [0008](0008-no-public-slug-to-space-id-resolution.md) | A public venue slug does not resolve to a Space id; the resolver is an operator-only path | Draft | 2026-09-02 | floor-plan,routing,identifiers,public-surface,scope | [floor-plan-editor](../features/table-space-management/floor-plan-editor/README.md), [player-public-experience](../features/player-public-experience/README.md), [gaming-venue-profile](../features/gaming-venue-profile/README.md) |

## Open Questions

None at this time.

---
*This document follows the https://specscore.org/decisions-index-specification*
