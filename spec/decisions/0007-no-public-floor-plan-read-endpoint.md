---
format: https://specscore.org/decision-specification
status: Draft
---

# Decision: The floor plan read route stays authenticated; a public read surface is a separate build

**Status:** Draft
**Date:** 2026-09-02
**Owner:** alex
**Tags:** floor-plan,api,auth,public-surface,scope
**Source Idea:** table-and-space-management
**Supersedes:** —
**Superseded By:** —

## Context

The floor plan editor draws the venue's stored layout, and the same renderer
could draw it anywhere. The obvious next surfaces are the operator dashboard's
Tables tab and the public venue portal at `/v/{venueSlug}`, whose floor-plan tab
currently shows a card grid rather than the room.

The dashboard is straightforward: an operator is signed in. The portal is not.
`gametableext/floor_plan_routes.go` registers the read route with
`verify.NoContentAuthRequired`, and the comment above it explains why that is
load-bearing rather than decorative:

> `dal4spaceus` authorizes a NON-EMPTY userID against the space's member list,
> but it does not reject an EMPTY one — so `verify.AuthenticationRequired(true)`
> here is load-bearing, not decoration. Without it an anonymous caller would
> sail past the membership check.

So there is no version of "let the portal read it" that is a small change.
Relaxing `AuthenticationRequired` on the existing route would not merely make the
plan public — it would make it readable for **every** space id by **every**
anonymous caller, because the membership check that would otherwise stop them
does not fire on an empty user. The path `spaceId` is an untrusted lookup key by
design; authorization lives in the space worker, and dropping the authentication
in front of it removes the only thing that makes that worker's decision mean
something.

A second, quieter problem sits behind the first: even with a public route there
is no way to get from a portal URL to a space id anonymously. That is its own
decision — see 0008.

## Decision

**1. `GET /v0/gametable/spaces/{spaceId}/floor_plan` stays authenticated.** Its
`verify.NoContentAuthRequired` is not relaxed, narrowed, or given an anonymous
bypass, for this or any other surface.

**2. The public venue portal does not render the stored plan.** Its floor-plan
tab keeps the content it has. It renders no demo or PRNG layout dressed as the
venue's real one.

**3. A public read surface is a separate build with its own decision.** When one
is wanted it is a NEW endpoint with its own contract — not a loosened version of
this one. It would need, at minimum: an explicit per-venue publish flag (a venue
that has drawn its room has not thereby agreed to publish it), a projection that
carries only what a visitor needs (outlines, labels, seat positions — not
`updatedBy`, not internal statuses like `maintenance`), and an answer on rate
limiting and enumeration, since a public route keyed by space id is a route that
can be walked.

**4. The operator dashboard uses the authenticated route as it stands.** Reading
the venue's own plan into the Tables tab is exactly what the existing route is
for, and it needs nothing new.

## Rationale

The rule this follows is the one the routes were written under: authorization
belongs to the space worker, and the space worker's check is only sound because
something in front of it guarantees a non-empty user. Relaxing the guard to serve
a rendering nicety inverts that — it would trade a real access-control property
for a picture, and the blast radius is not "the floor plan is public" but "the
floor plan of every space is public to everyone".

Deferring also costs almost nothing today. The portal's floor-plan tab is not
empty; it shows the venue's tables. The gap between that and a drawn room is real
but small, and it is not worth buying with an auth change that has to be argued
about anyway — because a public floor plan raises a question this repository has
not asked a venue: *do you want the inside of your shop published?* That is a
product decision with a consent surface, not a rendering task.

Recording it as a decision rather than a TODO matters because the tempting fix
is a one-line change to a `verify` option. A line of code that small needs a
document that says why it is not one line.

## Declined Alternatives

### Relax the existing route to allow anonymous reads

One line, and the portal renders immediately. It loses because
`AuthenticationRequired(true)` is the only thing making the downstream
membership check meaningful for an empty user; removing it publishes every
space's plan to every caller, not just the ones with a portal page.

### Serve the plan through the existing public summary endpoint

`GET .../summary` **was** reachable and fed public surfaces; it no longer is.
It lost on the grounds recorded in `REQ: single-writer-layout`: the endpoint
answered with The Gathering's hardcoded pilot tables for **any** space id, so
routing a real layout through it would have put one venue's furniture on
another venue's page — the precise failure the editor was written to avoid.
The W4′ venue-bot-route security fix then deleted the route entirely
(`backend/v0.5.0`) rather than authenticate a lie, so this alternative is
doubly closed: there is now no endpoint here to route a plan through even if
the objection above were answered.

### Render the portal's floor plan from browser-local table data

The data is already there and the renderer already exists. It loses because the
portal is the surface a stranger arrives at: browser-local demo furniture drawn
as "the floor plan of The Gathering" is the one place in this product where a
label would not save it. A visitor has no way to know whose browser they are
looking at.

### Wait and do it as part of the editor work

Cheaper to sequence. It loses because the editor work deploys the moment it
merges and a backend contract does not — bundling a route change into a web PR
would put a decision about anonymous access behind a UX review.

## Consequences at Decision Time

The public portal's floor-plan tab is unchanged by the wave that added dragging
and the dashboard render. Anyone reading the plan for the portal will find this
record rather than an unexplained gap.

The dashboard render ships against the authenticated route and inherits its
membership check for free: an operator sees the plan of a venue they administer,
and nobody else's.

The follow-up build is scoped but not scheduled: a new endpoint, a publish flag,
a visitor projection, and a rate-limiting answer. Decision 0008 covers the
identifier half of the same gap.

## Observed Consequences

None observed yet.

## Affected Features

- [floor-plan-editor](../features/table-space-management/floor-plan-editor/README.md)
- [player-public-experience](../features/player-public-experience/README.md)

---
*This document follows the https://specscore.org/decision-specification*
