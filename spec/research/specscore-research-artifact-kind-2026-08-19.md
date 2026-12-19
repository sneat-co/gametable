# Proposal: a SpecScore Research artifact kind

**Date:** 2026-08-19

**Scope:** an expansion proposal for the `specscore` CLI and lint ruleset,
written because authoring the
[Discord integration research](discord-integration-2026-08-19.md) required a
first-class, dated, evidence-bearing document that SpecScore has no artifact
kind for. Raised per the standing instruction to fix a gap upstream in our own
tools rather than invent an ad-hoc format in the consumer.

**Status:** proposal. Nothing here has been implemented, and no ad-hoc format
was introduced — the research document follows the informal convention already
used in `competios/spec/research/`.

---

## 1. The gap

SpecScore v0.34.4 registers artifact kinds for idea, feature, plan, task,
decision, issue, lesson, graph, entity, property, proposal (a change-request
Idea) and sidekick seed. Each has a `new` scaffold, frontmatter with a
`format:` URL, lint rules, and — where it matters — an index and a
status-transition verb.

`spec/research/` has none of that. It is covered by exactly one rule,
`readme-exists` (core), which requires a `README.md` in every spec directory.
The documents inside are unmanaged Markdown.

That is tolerable for a one-off note and wrong for what research actually is in
practice. Both `competios` and now `gametable` use research documents as the
**evidence layer beneath Features, Decisions and Plans**: the Discord research
is cited by two Ideas, four Features, four Decisions and a nineteen-task Plan,
and it is the artifact a founder would read before ratifying any of them.

Concretely, five things are missing:

1. **No scaffold.** Every author reinvents the header. `competios/spec/research/`
   already contains two incompatible styles — `# Research: <title>` with
   `**Date:**`/`**Scope:**`, and a bare `# <Topic> — design` with prose
   metadata. Drift after eight documents.
2. **No `format:` frontmatter,** so the artifact-frontmatter convention that
   every other kind carries does not apply, and `specscore migrate` cannot
   backfill it.
3. **No index.** `readme-exists` requires the README; nothing requires it to
   list the reports, so `spec/research/README.md` silently rots. Every other
   collection has an index-completeness rule.
4. **No reverse references.** `specscore feature refs` and `specscore code`
   can trace Feature and Plan relationships. A Feature citing research is an
   ordinary Markdown link that nothing validates and no query surfaces, so
   "which Features rest on this evidence?" is unanswerable, and a renamed
   research file breaks links silently.
5. **No staleness signal.** Research is *dated evidence*. The Discord document
   contains claims marked *unverified* and a re-check trigger. Nothing in the
   tooling can express "this evidence has a shelf life" or surface research
   older than its Features.

## 2. Why the existing kinds do not fit

| Kind | Why not |
|---|---|
| **Idea** | An Idea is a pre-spec proposal with a How-Might-We framing, a Recommended Direction and a lifecycle running to Implemented. Research proposes nothing and has no lifecycle: it records what was true on a date. Forcing it through `idea` would put evidence into an approval workflow and require inventing an HMW sentence for a survey. |
| **Decision** | A Decision records one choice, is immutable once Accepted, and requires Declined Alternatives. Research produces *inputs* to several decisions and must stay editable as evidence is re-verified. `D-immutability-once-accepted` is the opposite of what evidence needs. |
| **Plan** | A Plan decomposes one source into ordered tasks. Research has no tasks. |
| **Issue** | An Issue is a defect or a problem report with severity and a resolution. Research is neither. |
| **Lesson** | A Lesson records a process gap and climbs an enforcement ladder. Research records external facts about a market or a platform; nothing about it is enforceable. |
| **Entity / Property** | Structural domain modelling, not prose evidence. |
| **Proposal** | A change-request Idea targeting a Feature. Research targets no artifact and requests no change. |
| **Sidekick seed** | A scaled-down Idea captured without derailing a task. Wrong shape and wrong size. |

The closest existing kind is Decision, and it fails on exactly the axis that
matters: a Decision is immutable and singular; research is revisable and
plural.

## 3. Proposed kind: `research`

### Location and naming

`spec/research/<topic-slug>-YYYY-MM-DD.md`, indexed by
`spec/research/README.md`. This matches what both repositories already do, so
adoption is a `specscore migrate` backfill rather than a move.

### Frontmatter

```yaml
---
format: https://specscore.org/research-specification
---
```

**Deliberately status-less**, like the index kinds. `status-mirror` already
forbids `status:` on status-less types, so this is an existing shape rather
than a new one. Research does not transition; it is superseded by newer
research, which the `supersedes` header field expresses.

### Header fields

| Field | Required | Notes |
|---|---|---|
| `**Date:**` | yes | The date the evidence was gathered, not last edited. |
| `**Scope:**` | yes | What question this answers. |
| `**Owner:**` | yes | Defaults to `$USER`. |
| `**Evidence base:**` | yes | What was read, at which revision, and what was not re-verified. Already used voluntarily in `competios`; it is the field that separates research from opinion. |
| `**Informs:**` | no | Artifact references (`feature:<slug>`, `plan:<slug>`, `decision:<id>`, `idea:<slug>`). The reverse-reference hook. |
| `**Companion:**` | no | Other research this sits beside. |
| `**Supersedes:** / `**Superseded By:**` | no | Bidirectional, as decisions already are. |
| `**Re-verify by:**` | no | A date after which the evidence should be re-checked. Optional and, in the authors' view, the most valuable field in the list. |

### Body sections

Only two mandatory: `## Summary` and `## Findings`. Research documents vary
enormously in shape — a market survey and a host-binding port map have almost
nothing structurally in common — and over-constraining the body is the fastest
way to make authors avoid the kind. Optional and recommended:
`## Recommendations`, `## Assumptions and Unverified Claims`, `## Sources`.

The `## Assumptions and Unverified Claims` section carries the discipline the
backstage research convention already states: record facts, assumptions and
recommendations *separately*.

### Proposed lint rules

| Rule | Severity | Requires |
|---|---|---|
| `R-frontmatter-required` | error | `format:` present and matching the research spec URL |
| `R-header-fields` | error | Date, Scope, Owner, Evidence base present and ordered |
| `R-filename-format` | error | `<kebab-slug>-YYYY-MM-DD.md`, with the filename date matching `**Date:**` |
| `R-required-sections` | error | `## Summary` and `## Findings` present |
| `R-informs-target-exists` | error | Every `**Informs:**` reference resolves |
| `R-index-completeness` | error | `spec/research/README.md` lists every report; `--fix` inserts missing rows |
| `R-index-row-sync` | error | Index rows mirror title, date and owner; `--fix` regenerates |
| `R-supersedes-bidirectional` | error | As `D-supersedes-bidirectional` |
| `R-stale-evidence` | **warning** | `**Re-verify by:**` is in the past. A warning, never an error — stale evidence is a fact to surface, not a build break. |
| `R-status-absent` | error | No `status:` in frontmatter and no `**Status:**` line |

### Proposed CLI surface

```
specscore research new <slug> [--title --owner --scope --informs --re-verify-by]
specscore research list [--informs <ref>] [--stale] [--since <date>]
specscore research info <slug>
specscore research refs <slug>        # which artifacts declare Informs: this
```

No `change-status` verb, because there is no status. Supersession is the only
transition and is expressed by authoring the successor.

`specscore feature info` gains a *Research* line listing research that declares
`**Informs:** feature:<slug>`, which is what makes the reverse reference worth
having at all.

## 4. Migration

Low cost, because the convention already exists informally.

1. `specscore migrate` gains a research pass: add the `format:` frontmatter,
   normalise the header block, and leave bodies untouched.
2. Existing documents without an `**Evidence base:**` line get the sentinel
   `— (added retrospectively)` rather than a fabricated one.
3. `spec/research/README.md` is regenerated by `specscore spec lint --fix`.
4. Documents that are not research — `competios`'s `landing-design-…` reads as
   a design record, not evidence — are either reshaped or moved, which is
   itself a useful forcing function.

Two repositories are affected today: `competios` (8 reports) and `gametable`
(2). Small enough to be worth doing before the convention hardens further.

## 5. What this proposal deliberately does not ask for

- **A status lifecycle for research.** Adding one would put evidence into an
  approval queue, which is the failure mode this kind exists to avoid.
- **A grade.** Research is not scored; the artifacts it informs are.
- **Mandatory citation formatting.** Sources vary from a URL to a repository
  revision to a conversation, and a rigid rule would produce fake citations.
- **A `research.completed` event.** Only worth adding if a downstream skill
  ever consumes it.

## 6. Recommendation

Implement the kind. The rules that carry the value are, in order:
`R-index-completeness` (indexes rot silently today),
`R-informs-target-exists` with `specscore research refs` (the traceability that
does not exist), and `R-stale-evidence` (evidence has a shelf life and nothing
currently says so).

If only one thing ships, ship the scaffold plus the index rules — the header
drift across `competios/spec/research/` is already visible after eight
documents, and it is cheaper to fix now than after fifty.

---

*This document is research. It records facts, assumptions and recommendations
separately; it does not change any Feature's status and does not substitute for
an owner decision.*
