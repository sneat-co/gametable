---
format: https://specscore.org/decision-specification
status: Draft
---

# Decision: A public venue slug does not resolve to a Space id; the resolver is an operator-only path

**Status:** Draft
**Date:** 2026-09-02
**Owner:** alex
**Tags:** floor-plan,routing,identifiers,public-surface,scope
**Source Idea:** table-and-space-management
**Supersedes:** —
**Superseded By:** —

## Context

Every public GameTable URL is keyed by a **slug**: `/v/{venueSlug}`,
`/venue/{slug}/events`, the night links pasted into WhatsApp. Every backend
record is keyed by a **Space id**. Nothing public bridges the two.

`web/src/venue-space.ts` is the only bridge that exists, and reading its two
branches shows why it cannot serve a public page:

| Branch | How it resolves | What it needs |
|---|---|---|
| cache | `getCachedRealSpace(slug)` — the id a registration on THIS browser returned | a prior registration in this browser's `localStorage` |
| title match | exact title match among `list_manageable` results | a signed-in operator who administers the space |

Both are operator paths. A visitor arriving at `/v/the-gathering` from a Facebook
post has neither: no local registration record, no session, nothing to match a
title against. The module's own header is explicit that the third option is not
available —

> There is deliberately no third fallback. `space-${slug}` is never returned.

— because `venue-registry.ts` mints `space-${slug}` ids for its browser-local
records, and those are fabrications. Sending one to an API can only 404, or, if
some other venue ever happened to own that id, silently address the wrong venue.

So a public floor plan needs two separate things built, not one. Decision 0007
covers the read endpoint. This one covers the identifier: even with a perfectly
public, perfectly safe read route, an anonymous portal page still could not name
which space to read.

## Decision

**1. `resolveVenueSpaceId` stays an operator-only resolver.** No anonymous
fallback is added to it, and it keeps its refusal to synthesise
`space-${slug}`.

**2. No public slug→Space-id lookup is built in this wave.** Public surfaces
continue to render from what they can already reach without one.

**3. When a public lookup is wanted, it is designed as a directory, not as a
side effect.** The shape it would need: a slug that is a stored, unique,
**claimed** property of the Space record — not a client-side derivation of the
title — with the uniqueness enforced where the claim is made, and a public
resolve route that answers only for venues that have opted their page into being
public. Slug reuse and renames have to be answered at that point too, because a
public URL that silently starts pointing at a different venue is worse than one
that 404s.

**4. The two gaps are recorded separately on purpose.** Building the endpoint
without the directory produces a route no public page can call; building the
directory without the endpoint produces an id nothing anonymous may read. Either
one alone looks like progress and ships nothing.

## Rationale

The distinction that matters here is between an identifier a client can *guess*
and one the platform has *issued*. Today's slug is the former: it comes from the
venue registry in a browser, it is not stored on the Space, and nothing enforces
that two venues cannot want the same one. Wiring a public lookup on top of that
would make a guessable client-side string into a routing key for real records —
and the first collision would not be an error, it would be one venue's page
showing another venue's room.

Making the slug a claimed property of the Space is the honest fix, and it is not
a floor-plan task. It touches registration, uniqueness enforcement, renames, and
whatever else already keys off the registry. Doing it under the heading "render
the plan on the portal" would bury a platform-shaped change inside a rendering
change.

Keeping the resolver operator-only in the meantime costs the portal a picture and
costs nothing else. That is a good trade against publishing a lookup nobody has
decided the semantics of.

## Declined Alternatives

### Let the portal derive `space-${slug}` and call the API with it

Requires no new backend at all. It loses for the reason `venue-space.ts` was
written: those ids are fabrications that no backend has heard of. The good case
is a 404 on every venue; the bad case is a collision that shows a stranger the
wrong shop.

### Add an anonymous branch to `resolveVenueSpaceId`

Keeps one resolver instead of two. It loses because the function's contract is
"a REAL id or an honest refusal", and an anonymous branch would have to resolve
against something that does not exist yet. It would also put a public code path
inside a module whose every current branch assumes a signed-in operator, where
the next change to it cannot see the public caller.

### Publish a slug→id map as a static asset at deploy time

No backend work, and it is genuinely fast. It loses on staleness and consent: a
venue registered after the last deploy is invisible, a venue that leaves stays
listed, and the whole directory becomes public whether or not each venue wanted
a public page.

## Consequences at Decision Time

The public portal keeps its current floor-plan tab. The dashboard render, which
has a signed-in operator, is unaffected — it uses the existing resolver exactly
as the editor does.

The public-surface work is now two named prerequisites rather than one vague
one: a public read endpoint with a publish flag and a visitor projection
(decision 0007), and a claimed, unique, stored venue slug with a public resolve
route (this decision). Neither is scheduled.

The same identifier gap blocks any other anonymous read GameTable might want —
a public timetable, a public table availability view — so this record is likely
to be cited by more than the floor plan.

## Observed Consequences

None observed yet.

## Affected Features

- [floor-plan-editor](../features/table-space-management/floor-plan-editor/README.md)
- [player-public-experience](../features/player-public-experience/README.md)
- [gaming-venue-profile](../features/gaming-venue-profile/README.md)

---
*This document follows the https://specscore.org/decision-specification*
