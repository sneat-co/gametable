---
format: https://specscore.org/decision-specification
status: Draft
---

# Decision: Backend version bumping is on: every merge to main cuts a backend/vX.Y.Z tag

**Status:** Draft
**Date:** 2026-09-02
**Owner:** alex
**Tags:** ci,release,backend,versioning
**Source Idea:** gametable
**Supersedes:** —
**Superseded By:** —

## Context

`.github/workflows/gametable-ci.yml` was added with `disable-version-bumping:
true` and an explicit note that turning it on "is a deliberate decision about
when versioning starts, not a side effect of adding CI". That was the right call
for the PR that introduced CI. It has since become the thing standing between
merged backend code and production.

**What the repository actually looks like today.** The newest `backend/v*` tag is
`backend/v0.3.0`, cut by hand and pointing at PR #45 (`persist venue bot
connections and favourites on dalgo`). Six backend-touching merges have landed on
`main` since:

| Merge | What it added |
|---|---|
| #48 | Venue tables held in Bookius, the capacity authority |
| #49 | Bookius is the booking store; the local engine retired |
| #50 | Table and floor plan editor — `GET`/`PUT .../floor_plan` |
| #51 | Hardened the table booking adapter |
| #52 | Verify a booking type before adopting it as a table |
| #53 | Refuse unreadable floor plans; seat off the corners |

`git tag --contains` for the floor plan commit returns nothing: those routes are
in **no tag at all**.

**Why that is fatal rather than untidy.** `backend/` is a Go module consumed by
pinned version, not by branch. `sneat-go/go.mod` pins
`github.com/sneat-co/gametable/backend v0.3.0`; `sneat-bots/go.mod` pins
`v0.1.0`. A consumer can only pin something that has been tagged, so with the
flag off there is no version of this module in existence that contains the floor
plan routes. Production therefore answers `GET
/v0/gametable/spaces/{spaceId}/floor_plan` with nothing, the client renders its
honest unreachable state, and no amount of further merging to `main` can change
that. `spec/plans/floor-plan-editor.md` task-5 is blocked on exactly this and
says so: *"Nothing here is waiting on code."*

**What the flag does, precisely.** In `strongo/cicd/.github/workflows/
workflow.yml` the flag gates one job, `go_bump`, which is itself gated on
`github.ref == 'refs/heads/main'`. The job computes a SemVer bump from the
conventional commits since the last matching tag and ends with `git tag` +
`git push origin refs/tags/…`. The GoReleaser job beneath it is commented out
upstream. There is no deployment step anywhere in that path.

## Decision

**1. `disable-version-bumping` is `false`.** Every push to `main` that selects
the backend stack and passes the Go gates cuts a `backend/vX.Y.Z` tag.

**2. Tagging is not deploying, and the human checkpoint stays.** Cutting a tag
publishes a version; it changes nothing that is running. Reaching production
still requires a consumer (`sneat-go`, `sneat-bots`) to bump its pin and be
deployed, and that remains a deliberate human step. What changes is that there is
now something for a consumer to pin *to*.

**3. The first merge of this change cuts the catch-up tag.** This PR touches
`.github/workflows/**`, which the `backend` paths filter selects, so merging it
runs the backend stack on `main` with bumping enabled and tags the six stranded
merges as one release. That is intended, not incidental.

**4. Major bumps stay blocked.** `allow_major_version_bump` is left at its
default, so a breaking commit under v0 is capped to a minor bump rather than
silently cutting `backend/v1.0.0`.

## Rationale

The argument for leaving bumping off was that starting versioning is a decision.
It is — and this is that decision, taken on evidence rather than by default. The
evidence is that the off state has stopped being neutral: it is no longer
"versioning has not started yet", it is "six merged fixes, including a whole
feature's routes, are unreachable and will stay unreachable."

Automatic tagging is the right shape for this repository because the alternative
has already been tried and has already failed. `backend/v0.3.0` was cut by hand;
the merges after it were not, and nobody noticed until a feature's acceptance
criterion could not be observed. A tag that only exists when somebody remembers
to cut one is a checkpoint in name and an omission in practice.

The change is also cheap to be wrong about. It is one boolean, reversible by
flipping it back, and its blast radius is the tag namespace — no deploy, no
consumer, no production surface moves until a human bumps a pin. That asymmetry
(large cost while off, small cost if wrong when on) is what settles it.

## Declined Alternatives

### Keep bumping off and cut tags by hand when a release is wanted

No new automation, and full control over what a version contains. It lost because
it is the status quo, and the status quo produced six untagged merges and a
blocked acceptance criterion. A process whose failure mode is silent — nothing
errors, the tag simply never appears — is not a checkpoint.

### Tag only from a manual `workflow_dispatch`

Keeps a human in the loop per release without relying on memory. It lost on the
same ground as above at a smaller scale: it still requires somebody to know a tag
is owed. The checkpoint that actually matters is the consumer pin bump, and that
one is unavoidable already, so a second discretionary gate in front of it buys
nothing and costs the same forgetting.

### Turn bumping on inside the editor-UX PR

One fewer PR. It lost because a release-mechanics change and a feature change
have different reviewers, different blast radii and different revert stories.
Mixing them means the flag flip cannot be reverted without reverting the feature.

## Consequences at Decision Time

Merging this cuts one catch-up tag covering #48–#53. Given the shared workflow's
`features_always_bump_minor` and the `feat:`/`fix:` commits in that range, the
expected tag is
`backend/v0.4.0`, the first published version containing the floor plan routes.

`sneat-go` (pinned `v0.3.0`) and `sneat-bots` (pinned `v0.1.0`) can then bump.
Neither bump is part of this decision, and neither repository is touched here.

Every future backend merge cuts a tag, so `chore:`/`ci:`/`docs:`/`refactor:`
commit prefixes now carry weight: the shared workflow's `commit_parsers` skip
them, so a merge described that way produces no bump. Conventional-commit
subjects on backend merges are load-bearing from now on.

The `backend` paths filter includes `.github/workflows/**`, so any workflow edit
also selects the backend stack and can cut a tag on merge. Web-only and spec-only
changes do not select it and remain tag-free.

## Observed Consequences

None observed yet.

## Affected Features

- [table-space-management](../features/table-space-management/README.md)
- [floor-plan-editor](../features/table-space-management/floor-plan-editor/README.md)

---
*This document follows the https://specscore.org/decision-specification*
