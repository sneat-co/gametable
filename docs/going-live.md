# Going live: GameTable.space

What has to be true before a real venue can hand us money and get a working
product. The Stripe half of this is not GameTable-specific and lives in
[`sneat-co/paymentus` → `docs/going-live.md`](https://github.com/sneat-co/paymentus/blob/main/docs/going-live.md) —
read that for bootstrapping the catalogue, the webhook endpoint, and the
signing secrets. **This document covers only what is ours.**

---

## The journey we are actually shipping

A venue owner's path, and the surface that owns each step:

| Step | Where | Owner |
|---|---|---|
| Reads the pitch, picks a plan | `/`, `/pricing` | `landing-page.ts`, `pricing-page.ts` |
| Creates the venue | `/register` | `venue-register.ts` → `POST /v0/spaces/create_space` |
| Pays, or defers | `/register/subscribe?venue=<slug>` | `subscribe-page.ts` → `/v0/checkout/session` |
| Returns from Stripe | `/register/return` | `subscribe-page.ts` → `/v0/checkout/session-status` |
| Runs their venue | `/manage/venue/<slug>` | `operator-console.ts` |
| Shares with players | `/venue/<slug>` | `venue-portal.ts` |

Deferring is a first-class outcome, not a failure path. A venue that chooses
"set up first, pay later" gets a `deferred` status, a standing banner in the
console, and a confirmation in front of **setup** edits — adding a table,
saving a table's details, adding a game. Live table operations are exempt on
purpose: nobody should be interrupted seating a walk-in mid-service.

---

## Our contract with the paymentus catalogue

These strings must match `subscriptions/catalog.go` exactly. A typo is a
`400 unknown_site_or_plan` at the checkout, with nothing else to see.

| | |
|---|---|
| Storefront id | `gametable` |
| Plans | `gametable-business` ($15/mo), `gametable-business-annual` ($99/yr) |
| Stripe lookup keys | `gametable_business_monthly_v1`, `gametable_business_annual_v1` |
| Stripe product | `GameTable.space` — its own product line, so a venue's invoice does not read "Sneat work suite" |
| Allowed origins | `https://gametable.space`, `http://localhost:5175` |
| Return URL | `https://gametable.space/register/return` |

They are asserted from our side in `web/src/subscription.test.ts`, so a drift
fails a test rather than a customer's checkout.

**We send `spaceId` on `/session`.** An entitlement is keyed by the buyer's
email, which does not say *which* of their venues was paid for. Without it,
someone running two venues would have one upgraded at random and the other
still nagged. `subscribe-page.ts` reads it off the venue record.

---

## Deploying the web surface

Cloudflare, from `main`, automatically: the `Deploy web (Cloudflare)` job in
`.github/workflows/gametable-ci.yml` runs when `web/` or the admin app
changed, and only when their verify jobs did not fail. There is nothing to run
by hand. Locally, `npm --prefix web run deploy` does the same via `wrangler`.

---

## Blockers before a real venue signs up

**`/register` renders wrong.** It carries ~25 hardcoded dark inline styles
(`#fff`, `#111726`, `rgba(15, 23, 42, …)`) from before the per-surface theming,
and its route now resolves to the **light** theme. White text on near-white
paper. This is the page a paying venue fills in, so it is the one blocker that
must clear before pointing anyone at it.

**The live Stripe catalogue does not exist yet.** Test mode is bootstrapped
(product `GameTable.space`, both prices, webhook endpoint). Live has never been
run, so `/session` in live mode answers `503 catalog_not_bootstrapped`. One
workflow run — see the paymentus runbook.

**The provisioner has never actually run.** It acts on live purchases only, by
design: a space's plan has no test/live namespacing, so honouring a test-mode
purchase would let anyone self-upgrade with a Stripe test card. Its logic is
unit-tested; the first live purchase is the first real exercise of it.

**Nice to have, not blocking.** `/venue/<slug>` still uses ~41 emoji as icons
where the rest of the site now uses the inline-SVG set. It is dark-themed, so
it does not have `/register`'s contrast problem — it just looks older than the
pages around it.

---

## Promises we have made that the product must keep

Written down because they are cheap to break by accident:

- **"Nothing for your community to install."** Players must be able to open a
  venue page, browse the schedule, check the shelf, and follow a bracket
  without signing in. Sign-in happens at RSVP submit, with the draft preserved.
- **"$15/month, no cut of your door money, no per-player fee."** Every price
  on the site derives from `web/src/pricing.ts`. Do not retype a price into a
  paragraph — that is how the pricing card came to claim annual saved "two
  months" when it saves $81.
- **"Money back within 30 days, 90 on annual."** Stated on `/pricing`, the
  landing page, and the billing step.
- **"I'll set up your first game night with you — personally, for the next 25
  venues."** A countable public commitment. When those 25 are used, the copy
  changes; it does not quietly stay up.
- **The demo venues are labelled demo.** `DEMO_PREVIEW_SLUGS` in
  `venue-portal.ts` drives both the portal's disclaimer and the directory's
  badge, so they cannot drift apart. The seeded venues also carry no `plan`,
  so they are never shown a billing banner.

---

## First real venue: what to watch

1. **The venue provisioned.** A space exists and `/manage/venue/<slug>` opens.
2. **Checkout completed.** Stripe's endpoint delivery log shows `200` for
   `checkout.session.completed`.
3. **The entitlement has a `SpaceID`.** Empty means we did not send `spaceId`
   — the purchase is valid, but the plan will never be applied and the venue
   will keep being asked to subscribe.
4. **The banner is gone.** `venueOwesPayment` returns false once the
   subscription reads `active`. If the venue paid and the banner is still
   there, the break is between entitlement and plan, not in checkout.
5. **They can actually run a game night.** The point of all of it.
