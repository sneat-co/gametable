# GameTable vs. Sneat extension conventions — 2026-08-19

> **Status note, added 2026-08-21 when this audit was salvaged from the
> unmerged PR #4.**
>
> The audit below is preserved **as written on 2026-08-19**; its
> "Gap-closed-here" rows refer to that branch, which was never merged. What
> actually landed since, and what is still open:
>
> | Row | Then | Now |
> |---|---|---|
> | 1, 2, 4, 5, 7, 8 | closed by PR #4 | closed instead by **PR #23** — a different, wider `gametable-ci.yml` that also covers the Angular admin app and a `backend/go.mod` guard |
> | 3 | `architecture` job | landed as **`backend-guard`** in PR #23 |
> | 9 (renovate) | `.github/renovate.json` added beside the root one | **PR #30.** Note PR #4's version would have broken Renovate: it left `renovate.json` at the repo root, and Renovate errors on two config files. #30 moves it |
> | 11 (`sneat-extension` topic) | added on the branch | already applied to the repo |
> | 12 (branch protection) | blocked on a `ci` check existing | **unblocked** — PR #30 added the aggregate `ci` gate. Still founder-gated to wire up |
> | 20 (lint) | 4 findings, red | **fixed on main** by `6f179b8` in PR #23 |
>
> Still open and unchanged: **row 15** (a real contract-only violation), and
> **rows 16, 17, 18** (the Nx/Angular and Astro-landings migration, and i18n).
>
> One thing the reader should know that this audit predates: the landing and
> pricing surfaces were rebuilt on 2026-08-20/21 **in the existing hand-rolled
> Vite stack**, because the row-16/17 migration has not started. That work is
> design, copy, and component-level and ports forward, but it is another body
> of code the migration will have to carry.

Scope: infrastructure and conventions only (CI/CD, coverage, dependency
automation, repo metadata). No changes to `web/src/`, `backend/*.go`, or
`spec/`. Compares GameTable against the canonical scaffold
(`sneat-ext-template`), the closest structural peer (`calendarius` — same
private-dependency shape: `sneat-core-modules`, `sneat-go-core`,
`ext-calendarius`, `ext-contactus`), and the most recently hardened repo
(`competios`).

Legend: **Conforms** / **Gap-closed-here** (this branch) / **Gap-remaining**
(owner named).

| # | Convention | Fleet reference | GameTable before | Status | Notes |
|---|---|---|---|---|---|
| 1 | CI exists at all | every repo | none — no `.github/` | **Gap-closed-here** | `.github/workflows/gametable-ci.yml` added |
| 2 | Go backend CI (lint/vet/build/test, path-filtered) | `strongo/cicd/.github/workflows/workflow.yml@main`, e.g. calendarius `ci.yml`, togethered `backend-ci.yml` | none | **Gap-closed-here** | `backend` job, gated on `backend/**` changes |
| 3 | Backend architecture-boundary guard (reject bot-framework/sibling-implementation imports) | calendarius, togethered, competios all have one | none | **Gap-closed-here** | `architecture` job. Had to allow `calendarius/backend` as a known exception — see row 15 |
| 4 | Web CI (typecheck/test/build, path-filtered) | sneat-ext-template `frontend-ci.yml` (Nx), competios `verify` job (pnpm+Worker) | none | **Gap-closed-here** | `web` job: `tsc --noEmit` → `npm test` (vitest) → `npm run build`. Plain npm, not Nx — see row 16 |
| 5 | Cloudflare deploy workflow, org-level auth | every repo with a Cloudflare surface uses `sneat-co/cicd/.../cf-deploy.yml` | manual `npm run deploy` only, no workflow | **Gap-closed-here, with a caveat** | `deploy-web` job codifies the existing manual `build + wrangler deploy`. Does **not** call the shared `cf-deploy.yml` — that reusable workflow's `setup-pnpm-node` action unconditionally runs `pnpm install --frozen-lockfile`, which hard-fails without a `pnpm-lock.yaml`; `web/` is plain npm today. Comment left in the workflow with the exact 2-line swap to `uses: sneat-co/cicd/.../cf-deploy.yml@<pin>` once `web/` moves to pnpm (expected as part of the Nx/Angular migration, row 16) |
| 6 | Reusable-workflow ref pinning | mixed: `strongo/cicd` is referenced `@main` fleet-wide (0 exceptions found) despite having real tags (`v1.13.2` latest); `sneat-co/cicd` has **no tags at all** — competios pins it to an exact commit SHA (`cf-deploy.yml@11e88b4…`), everyone else uses `@main` | n/a | **Conforms (to actual fleet practice)** | My brief said "pin an exact tag." No such tag exists for either reusable workflow in practice-by-the-fleet: `strongo/cicd` has tags but is never pinned to one anywhere I found; `sneat-co/cicd` has none. I did not add a `cf-deploy.yml` call at all (row 5), so this only affects `strongo/cicd/workflow.yml`, left at `@main` to match the other 100% of the fleet. Flagging the discrepancy with the brief rather than silently picking a side — see report body |
| 7 | Private-dependency CI auth | `SNEAT_CI_READWRITE_TOKEN` org secret, `GOPRIVATE=github.com/sneat-co` (`sneat-ci-pat-standardization`) | n/a | **Gap-closed-here** | Wired identically to calendarius/togethered. Verified `SNEAT_CI_READWRITE_TOKEN`, `CLOUDFLARE_API_TOKEN` org secrets and `CLOUDFLARE_ACCOUNT_ID` org variable already reach this private repo (`gh api repos/sneat-co/gametable/actions/organization-secrets`) — no per-repo secret to add |
| 8 | Coverage floor | `sneat-repo-coverage-floors`: several repos gate on a measured floor | none | **Gap-closed-here** | Measured 2026-08-19: **40.2%** total (`facade4gametable` 76.4%; `dal4gametable`, `models4gametable`, `botapp` 0% — untested). Floor set to **40** (`min_test_coverage_percent: 40`) — just under measurement, first floor this repo has had, not lowered from anything, not aspirational |
| 9 | Renovate / dependency automation | `config:recommended` + `github>sneat-co/cicd` (calendarius, gameboard — the two closest peers) vs. `github>sneat-co/sneat-renovate-nx` + `cicd` (togethered, sneat-ext-template — full Nx/Angular repos) vs. `github>sneat-co/sneat-renovate-go` + `cicd` (pure-Go repos: sneat-go-core, sneat-core-modules) | none | **Gap-closed-here** | `.github/renovate.json` = `config:recommended` + `github>sneat-co/cicd`, matching calendarius/gameboard exactly — GameTable is Go backend + non-Nx web, the same shape as those two, not the Nx shape. Revisit to `sneat-renovate-nx` once the Angular migration lands |
| 10 | `backend/` package layout (`facade4<id>`, `dal4<id>`, `models4<id>`, `ports4<id>`) | sneat-mod-template, every `<id>/backend` | already correct | **Conforms** | No change needed — this was already right, per the original brief |
| 11 | GitHub topic `sneat-extension` | every implementation repo (verified: gameboard has it; `ext-*` repos carry `sneat-extension-definition` + `sneat-extension-contract`) | none set | **Gap-closed-here** | Added via `gh repo edit --add-topic sneat-extension` (repo metadata, not a code/security setting — didn't route this through the founder gate that branch protection/rulesets require) |
| 12 | Branch protection / required status checks on `main` | not audited fleet-wide here | unknown | **Gap-remaining — owner: founder** | Repo/ruleset settings are founder-gated per `classifier-blocks-security-settings`; out of scope for this branch. Once `gametable-ci.yml`'s `ci` job has run at least once, it's the natural required check to wire up |
| 13 | `ext-gametable` public contract repo | naming standard pairs every `<id>` with `ext-<id>`; but sneat-go imports `listus/backend/listusext` and `gameboard/backend/gameboard` (implementation repos) directly, and `ext-*` repos in practice exist only once a *different* extension needs to import the types (`ext-competios/backend/contract4competios` × 11 importers, `ext-contactus` models × 9, `ext-bookius/dto4bookius` × 7) | doesn't exist | **Deliberate deferral — named trigger, not a gap** | Per 2026-08-19 founder ruling: create `ext-gametable` when a second extension needs to import GameTable types. Nothing does today. Not creating the repo (founder-gated GitHub-repo creation, and now moot per the ruling) |
| 14 | `gametableext` location | target shape per 2026-08-19 note: `gametable/backend/gametableext/`, matching `listus/backend/listusext` (host-side integration glue lives beside its extension, not in `sneat-go`) | not found when I first checked (zero hits grepping `sneat-go` for `gametableext`) | **Conforms (landed mid-branch)** | `gt-release-chain`'s PR #3 ("move gametableext extension wiring in from sneat-go") merged to `origin/main` while this branch was in flight — `backend/gametableext/{module.go,module_test.go}` exists on `main` now. Confirmed via `git log origin/main` + `git ls-tree`. See row 20 for a new CI finding this surfaced |
| 15 | Extension contract-only imports (`Extensions import only *-contract libs`) | CLAUDE.md hard rule; enforced by the `architecture` CI job everywhere it exists | `backend/facade4gametable` (etc.) imports `github.com/sneat-co/calendarius/backend/{dbo4calendarius,dto4calendarius,facade4calendarius}` directly — an **implementation** import, not `ext-calendarius/backend` | **Gap-remaining — owner: backend team (not this branch — `backend/*.go` is out of scope here)** | The new `architecture` CI job (row 3) had to explicitly allow `calendarius/backend` to avoid immediately failing on existing code. This is a real violation of the contract-only rule, just not one I can fix without touching `backend/*.go` |
| 16 | Nx + Angular + Ionic frontend workspace | `sneat-ext-template`, `togethered`, `competios` are all Nx 21 + Angular 21 + Ionic 8 + Vitest + Playwright | `web/` is hand-rolled Vite + vanilla TS, no Nx, no Angular, no Ionic components, no eslint | **Gap-remaining — owner: founder-approved, not started; not this branch's scope** | **Approved 2026-08-19, "ASAP."** Cost estimate below. `gametable-ci.yml`'s `web`/`deploy-web` jobs are written so only their internals (not triggers/gating) need replacing once this lands |
| 17 | Astro landing package | `landings/` present in every repo with a marketing surface (togethered, gameboard, calendarius, competios) | no `landings/` dir; `web/index.html` is both the app shell and the landing | **Gap-remaining — owner: founder-approved (bundled with row 16), not started** | Settled: landings will be Astro, SSR confirmed for public-facing pages. Component library for public dynamic pages (Ionic vs PrimeNG vs Astro vs Astro+Vue) is an **open founder question** — not assumed here |
| 18 | i18n | most public-facing Sneat sites carry a translations layer (`sneat-translations`, or repo-local `i18n/`) | none found in `web/` | **Gap-remaining — owner: unassigned** | Not part of the approved migration scope as briefed to me; flagging as open rather than assuming it rides along with Nx/Angular |
| 19 | `docs/` conventions | ad hoc across the fleet, no hard standard | `docs/assignment-prompt.md`, `docs/strategy/*` | **Conforms** | Nothing to unify here; no fleet-wide `docs/` shape exists to match |
| 20 | `golangci-lint` clean on `backend/` | fleet's `strongo/cicd` `Backend (Go) / Lint` sub-job | never run before (no CI existed) | **Gap-remaining — owner: whoever owns `backend/*.go`, likely `gt-release-chain`** | First lint run (PR #4 CI) found 4 real, pre-existing findings, none introduced by this branch: unchecked `resp.Body.Close()` error return at `facade4gametable/telegram_integration.go:220`, `:253`, and the newly-landed `gametableext/module_test.go:32` (`errcheck`); unused type `tgStandardResponse` at `telegram_integration.go:53` (`unused`). All four look like one-line fixes (`defer func() { _ = resp.Body.Close() }()` and deleting the dead type), but `backend/*.go` is explicitly out of scope for this branch — not fixing them here. This PR's `Backend (Go) / Lint` check will stay red until they're fixed; I'm not weakening or skipping the lint gate to get around it |

## Headline counts

- 20 rows checked.
- **Conforms:** 4 (rows 10, 14, 19, and row 6 conforms-to-actual-practice).
- **Gap-closed-here:** 9 (rows 1, 2, 3, 4, 5, 7, 8, 9, 11).
- **Gap-remaining, owner named:** 6 (rows 12 founder, 15 backend team, 16 founder-approved/not-started, 17 founder-approved/not-started + open sub-question, 18 unassigned, 20 backend/*.go owner).
- **Deliberate deferral (not a gap):** 1 (row 13, `ext-gametable`).

## CI status on this PR

`architecture`, `Backend (Go) / Build & test`, and `web` (typecheck/vitest/build)
are all green. `Backend (Go) / Lint` is red for the pre-existing reason in row
20 — out of this branch's scope (`backend/*.go`) to fix. Leaving this PR open
rather than merging red; see the PR description/comment for the exact items
and owner.

## `ext-gametable`

Recorded per the founder's 2026-08-19 ruling (condition: "unless we need it to
plug into sneat-go" — checked, and nothing does). Create it when a second
extension needs to import GameTable types, following the `listus`/`gameboard`
precedent of importing straight from the implementation repo until that
happens. No repo created.

## Nx + Angular migration — cost estimate

Approved and sequenced by the founder from these numbers, so given as ranges,
not a single confident figure. Based on `sneat-ext-template`'s scaffold and
`togethered`/`competios`'s actual Nx+Angular+Astro builds as reference points;
not independently re-estimated from scratch for each sub-part.

| Piece | What it covers | Estimate |
|---|---|---|
| (a) Nx workspace + Angular app skeleton | `nx init`, Angular 21 + Ionic 8 app generation, wiring `apps/`/`libs/` per `sneat-ext-template`, eslint config, Vitest migration off the current bare-vitest setup, CI job swap (`web` job → `nx-ci.yml`-shaped) | **0.5–1.5 days** — mechanical, well-trodden (this is the 4th+ repo to do it) |
| (b) SSR on the existing Cloudflare Worker | Angular SSR (`@angular/ssr`) wired into `worker.js`'s existing `run_worker_first` assets binding, matching the root-mount pattern (`sneat-root-mount-routing`) | **1–3 days** — SSR-on-Workers has known gotchas (streaming, cold start, asset binding interplay); range is wide because it's the first time *this* worker (with its own auth/analytics code in `worker.js`) has carried SSR, unlike a from-scratch template |
| (c) Astro landings package | New `landings/` dir, `assemble-app.mjs`-style merge into one `dist/` (per togethered), plus the **open** component-library decision (row 17) — cost is genuinely unknown until Ionic vs PrimeNG vs Astro+Vue is picked, since that changes what "landing" vs "app" even means for public dynamic pages | **1–2 days for a static Astro shell; +1–4 days once the component-library question resolves, depending on the answer** — do not treat the low end as the real number |
| (d) Porting existing views (`web/src/*`) | Rewriting hand-rolled TS/DOM view code (`main.ts`, `router.ts`, `data.ts`, `venue-registry.ts`, `auth.ts`, `analytics.ts`) plus `style.css`, into Angular components/services, plus the component-library swap | **3–8 days** — measured `wc -l` on 2026-08-19: `web/src/*.ts` + `*.css` is **4,473 lines** (3,775 excluding `data.test.ts`), not the ~8.4k figure I was handed — correcting it here since the estimate should be built on verified numbers. `data.ts` (669) and `venue-registry.ts` (692) read as largely data/logic and likely port to Angular services with modest changes; `style.css` (1,795 lines) and the DOM-manipulation in `main.ts`/`router.ts`/`auth.ts` are where template/binding rework actually happens. Range stays wide because I did not read file contents (out of scope for this pass — infra-only), only sizes |

**Summed range: ~5.5 low-end days to ~18.5 high-end days — call it roughly
1–4 weeks of focused work.** The low end assumes (c)'s component-library
question resolves toward the template already proven in
`togethered`/`competios` (Astro+Ionic) and (d)'s port goes smoothly; the high
end assumes it resolves toward something none of the fleet has built yet
(PrimeNG or Astro+Vue) and SSR (b) hits the Workers-specific gotchas the range
allows for. The width is real, not padding — don't compress it to a single
number for sequencing without picking the component library first.

This estimate is from directory-and-convention inspection, not a line-by-line
audit of `web/src/` — another lane owns that code and is actively changing it,
so a fresh estimate right before starting the migration will be more accurate
than this one.
