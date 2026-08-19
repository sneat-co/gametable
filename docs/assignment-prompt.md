# GameTable.space — Originating Assignment Mandate

**Date Recorded:** 2026-08-18
**Preserved Context:** Durable project context and originating mandate for GameTable.space.

---

## Mission

Act as a senior cross-functional product team responsible for establishing the initial public product experience for GameTable.space.

Your job is not merely to implement a landing page from instructions.

Understand the existing strategy and product ecosystem, inspect the actual implementations and deployed experiences, research relevant competitors and substitute workflows, challenge assumptions where evidence warrants it, determine the strongest positioning and product architecture, and then design and implement a credible, high-converting initial GameTable.space experience.

The immediate business objective is:

Help us acquire our first real gaming organiser/venue operator and get them using at least one relevant capability for real activity.

The initial acquisition motion will be founder-led, including cold outreach and face-to-face conversations.

The geographic sequence is:

1. Limerick — first
2. Dublin — next
3. London — second wave

The founder lives in Limerick and can easily meet local organisers repeatedly. The founder also works in Dublin approximately three days per week.

Assume many prospects will encounter GameTable.space by receiving a cold message or being shown it directly by the founder.

The experience must establish relevance, credibility and value extremely quickly.

⸻

## Start With Existing Knowledge

Do not repeat broad market research that has already been performed.

Before making product, positioning, pricing, ICP, GTM, landing-page or commercial-readiness assumptions, read and synthesise the existing strategy.

Start with:

~/projects/sneat-co/competios/docs/strategy/README.md

Then inspect at least:

* ~/projects/sneat-co/competios/docs/strategy/market-and-icp.md
* ~/projects/sneat-co/competios/docs/strategy/go-to-market.md
* ~/projects/sneat-co/competios/docs/strategy/pricing-and-packaging.md
* ~/projects/sneat-co/competios/docs/strategy/positioning-and-differentiation.md
* ~/projects/sneat-co/competios/docs/strategy/commercial-readiness-and-trust.md
* ~/projects/sneat-co/competios/docs/strategy/growth-and-retention.md
* ~/projects/sneat-co/competios/spec/plans/offline-tournaments-outreach-mvp.md
* ~/projects/sneat-co/competios/spec/features/landing-pages-and-copy/README.md
* ~/projects/sneat-co/competios/docs/competitors/README.md

Also start from:

~/projects/sneat-co/backstage

and inspect relevant ecosystem documentation, standards, repository guidance, SpecScore conventions, Lessons Learned and development workflow documentation.

Treat existing strategy documents as important prior work, not immutable truth.

Do not spend substantial budget rediscovering conclusions already supported there.

Instead:

1. understand them;
2. identify which conclusions remain directly applicable to GameTable.space;
3. identify where GameTable introduces a genuinely different vertical/product proposition;
4. verify only assumptions that materially affect this implementation;
5. research competitors/current alternatives where fresh evidence is useful;
6. record evidence-backed disagreements or refinements.

Prefer extending existing knowledge over duplicating it.

⸻

## Establish GameTable in the Ecosystem

Create a first-class GameTable feature in the appropriate location within:

~/projects/sneat-co/backstage

Use existing backstage conventions and SpecScore structures rather than inventing an arbitrary layout.

The backstage feature should establish GameTable.space within the broader Sneat ecosystem and make its relationships to existing products/capabilities discoverable by future agents.

It should explain at an appropriate level:

* what GameTable.space is;
* target users;
* its vertical role;
* how it relates to Sneat Spaces;
* how it composes existing Sneat capabilities;
* relevant repositories;
* product boundaries;
* important dependencies;
* strategic links;
* where deeper GameTable specifications live.

Optimise this for progressive discovery.

A future agent starting from backstage should be able to discover GameTable and then descend into the dedicated GameTable repository without needing to load unrelated ecosystem documentation.

⸻

## Create the GameTable Repository

Create:

~/projects/sneat-co/gametable

using the established wb-managed repository/worktree workflow and existing Sneat repository conventions.

Do not improvise Git/worktree management outside wb.

The repository should become the authoritative home for GameTable-specific:

* product definition;
* SpecScore Ideas;
* features;
* plans;
* decisions;
* research specific to GameTable;
* landing/public web experience;
* dedicated GameTable application if justified;
* brand assets;
* relevant tests and implementation.

Create the initial SpecScore structure appropriate to the current standard.

Do not blindly copy another repository’s hierarchy. Reuse conventions where they fit.

⸻

## Preserve This Assignment

Store this full assignment prompt in the new:

~/projects/sneat-co/gametable

repository in an appropriate location following existing repository conventions for prompts/engagement inputs.

Preserve it as durable project context so future agents can understand the original mandate.

If there is an established SpecScore or ecosystem convention for storing originating prompts, use it.

⸻

## GameTable SpecScore Idea

Create an appropriate top-level SpecScore Idea for GameTable.space.

The Idea should describe GameTable as a vertical product proposition and link to relevant existing Sneat capabilities/extensions rather than pretending those capabilities belong uniquely to GameTable.

Use explicit relationships/cross-links to relevant Sneat features/products.

Likely relationships include, but are not limited to:

* ToGethered;
* Competios;
* Calendarius;
* Eventius;
* Assetus;
* book-online;
* Contacts;
* Spaces;
* relationship graph;
* roles/linkages;
* reminders;
* notifications;
* identity/authentication;
* other relevant Sneat extensions discovered during repository inspection.

Create child Ideas where doing so materially improves progressive discovery.

Avoid one enormous catch-all Idea.

Do not duplicate specifications already authoritative elsewhere.

Link to them.

⸻

## GameTable Features

Create GameTable-specific SpecScore Features for the vertical UX/capabilities GameTable itself needs to own.

Distinguish carefully between:

1. capabilities GameTable owns;
2. capabilities GameTable exposes/reframes from another Sneat product;
3. shared infrastructure;
4. integrations;
5. future Ideas.

GameTable features may describe vertical compositions such as:

* gaming venue profile;
* operator experience;
* gaming-space dashboard;
* venue onboarding;
* table/space presentation;
* gaming-event experience;
* player-facing venue experience;
* GameTable-specific navigation;
* cross-product workflows;
* founding-venue onboarding;
* other vertical functionality discovered during work.

Do not copy the implementation/specification of Competios, Assetus, ToGethered, etc. into GameTable merely because GameTable uses them.

Prefer links and explicit dependencies.

⸻

## Product Concept

GameTable.space is a vertical SaaS/product experience for organisations that provide, organise or facilitate places for people to play games together.

Initial target segments include:

* Friendly Local Game Stores (FLGSs);
* board-game cafés;
* tabletop gaming clubs;
* TCG/card shops with organised play;
* miniature/wargaming venues;
* RPG venues and communities;
* gaming clubs;
* LAN/video-game venues where relevant;
* other businesses and communities that regularly organise physical gaming activity.

The target is broader than traditional board games.

The common denominator is:

people gathering around gaming activity, often with physical space/resources and sometimes with organised competition.

Do not dilute the initial proposition by attempting to serve every possible event organiser equally.

⸻

## Core Product Architecture Hypothesis

GameTable.space should be investigated and likely established as a dedicated vertical product/app experience, while reusing the Sneat ecosystem underneath rather than becoming an independent technology stack.

Relevant capabilities already exist or are being developed across Sneat.

Examples include:

ToGethered: Gathering, participation, player/community coordination.
Competios: Competitions, tournaments, leagues, rankings and results.
Assetus: Game libraries, boards, equipment and physical assets.
Calendarius / Eventius: Events, calendars, schedules and recurring activities.
book-online: Tables, rooms, spaces and reservations.

Shared Sneat capabilities:
* Contacts;
* Spaces;
* relationships;
* roles/linkages;
* reminders;
* notifications;
* identity/authentication;
* shared organisation concepts;
* other relevant capabilities discovered during inspection.

GameTable.space may be most valuable as the vertical composition layer that turns these capabilities into a coherent gaming-venue product.

A venue operator should not need to understand Sneat’s internal product taxonomy.

They should encounter concepts natural to them:

Venue → play spaces → tables → games → events → players → communities → bookings → competitions → equipment → results.

Investigate this architecture critically.

Reasonable evidence-backed criticism of existing boundaries is welcome.

⸻

## Dedicated GameTable App

Explicitly determine the appropriate dedicated GameTable application architecture.

The current hypothesis is strongly in favour of having one.

Potential model:

GameTable.space provides its own coherent web/PWA experience while reusing shared Sneat authentication, Spaces, APIs, services, components and data models underneath.

A GameTable operator should be able to stay within a GameTable-branded experience rather than being repeatedly sent into separately branded applications.

Potential operator concepts might include:

* Today;
* Calendar;
* Tables / spaces;
* Events;
* Community / players;
* Games / library;
* Competitions;
* Bookings;
* Communications;
* Analytics;
* Settings.

This is illustrative, not prescribed IA.

Research the existing implementations and design the correct composition.

Avoid:

* duplicate backend functionality;
* parallel organisation models;
* parallel contact models;
* duplicate event models;
* unnecessary forks of shared components;
* exposing internal Sneat product boundaries to customers.

A dedicated GameTable app should be a vertical composition and UX layer, not an excuse to recreate the ecosystem.

⸻

## The Game Table as a Mental Model

The domain is intentionally descriptive:

GameTable.space

Gaming venues possess a scarce and valuable resource:

space where people can play together.

Physical tables often sit at the centre of that resource.

Around a table come together:

* venue;
* players;
* games;
* reservations;
* sessions;
* events;
* equipment;
* communities;
* tournaments;
* revenue.

Explore whether the game table is a powerful organising metaphor for the product and marketing.

Potential value loop:

venue ↔ space ↔ tables ↔ games ↔ events ↔ players ↔ communities

Do not reduce GameTable.space to simple table-booking software unless evidence strongly supports that framing.

The stronger category may be something like an operating/community platform for gaming spaces.

Determine and document the strongest framing.

⸻

## Competitor and Alternative-Workflow Research

Understand what potential competitors and substitute workflows already provide, ensure GameTable.space meets important expectations they establish, and identify where GameTable can meaningfully differentiate because it is built on the broader Sneat ecosystem.

Research relevant direct and adjacent competitors, including:

* gaming venue / board-game café management products;
* FLGS management tools;
* table/room booking systems;
* event-management products;
* tournament/competition platforms;
* game-library/inventory systems;
* community-management products;
* Meetup-style products;
* Discord/community workflows;
* club-management software;
* specialised organised-play systems;
* combinations of general-purpose tools used instead of dedicated venue software.

Include Tablefront and discover other meaningful competitors.
