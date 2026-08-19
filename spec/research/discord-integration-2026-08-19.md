# Research: GameTable on Discord

**Date:** 2026-08-19

**Scope:** the product design and technical architecture of a Discord
integration for GameTable.space — market and community evidence, the
Discord-native UX, the command surface, Looking-For-Players, identity, roles,
channels, notifications, the generic bot architecture, the backend changes
required, the MVP, and the implementation plan. Answers the design review
that [backstage decision
0003](https://github.com/sneat-co/backstage/blob/main/consulting/engagements/2026-08-organiser-gtm/decisions/0003-discord-facebook-parallel-channel-investment.md)
named as its review trigger: *"Discord adapter design review against the
bots-fw adapter standard."*

**Companion artifacts:** Idea [discord-integration](../ideas/discord-integration.md);
Idea [looking-for-players](../ideas/looking-for-players.md);
Features [discord-venue-integration](../features/discord-venue-integration/README.md)
and [looking-for-players-sessions](../features/looking-for-players-sessions/README.md);
Decisions [0001](../decisions/0001-discord-http-interactions-adapter.md),
[0002](../decisions/0002-one-gametable-discord-application.md),
[0003](../decisions/0003-lfg-intent-stays-in-togethered.md),
[0004](../decisions/0004-no-discord-role-synchronisation.md);
Plan [discord-integration](../plans/discord-integration.md).

**Evidence base:** `gametable` at `gt-discord-spec` off `origin/main`;
`sneat-bots`, `sneat-go`, `togethered`, `assetus`, `competios`, `bookius`,
`backstage` and all seventeen `bots-go-framework` repositories read on their
checked-out branches (not re-fetched — flagged where that matters); Discord
developer documentation and ~20 web sources cited inline. Items that could not
be verified are marked *unverified*.

**This document does not change any Feature's status and is not a founder
decision.** The four Decisions it produced are `Draft` and await ratification.

---

## 1. Executive summary

**The recommendation in one paragraph.** Build a Discord integration, but not
the one the brief sketches. The brief starts from the nine Telegram commands
and asks how to render them in Discord. That is the wrong starting point,
because the Telegram surface is a menu and Discord's community does not want a
menu — it wants the two or three answers that no other bot in the world can
give it. Ship **one GameTable-branded Discord application**, running purely on
HTTP interactions with no gateway connection, as a new `bots-fw-discord`
adapter behind the existing `botapp.VenueBotService` seam. Give it **five
player commands and one admin command**, not nine. Make its hero capability
the one thing generic Discord bots structurally cannot do: **turn a social
headcount into a held physical table.**

**Why now, and why bounded.** Founder decision 0003 already approved Discord
as parallel investment, feasibility-bounded, explicitly *off the pilot
critical path*, with the build order **WhatsApp → Discord → Facebook page
cross-posting**. Nothing here contradicts that. The two-week
[The Gathering pilot](../plans/the-gathering-pilot.md) contains no Discord
task and should not gain one; this work starts after the pilot's exit gate
(task-13), and its own first task can overlap Meta's WhatsApp template-review
latency without violating the build order, because that order is about product
sequencing rather than literal serialisation.

**The central architectural finding.** *There is no Discord adapter anywhere
in `bots-go-framework`.* `grep -rli discord` across all seventeen repositories
returns zero matches; `botsfwconst.Platform` is a closed four-value enum
(`telegram`, `viber`, `fbm`, `whatsapp`) with no Discord member; `bots-fw-fbm`
and `bots-fw-viber` are empty scaffolds with no `go.mod` and a single "Initial
commit". `bots-fw-whatsapp` v0.9.1 is the only completed non-Telegram adapter
and cost 2,989 implementation lines plus 3,613 test lines. Discord is
greenfield, and it is *not* WhatsApp-shaped: it needs Ed25519 request-signature
verification (there is no `ed25519` anywhere in the framework today), slash-
command registration, a three-second acknowledgement deadline, deferred
responses, ephemeral visibility and modals — four of which have no analogue in
either shipped adapter.

**The central product finding.** Across searches for FLGS bots, store-
management bots, table-reservation bots, hobby-shop SaaS, wargaming TO tools
and TCG store tools, **no existing Discord bot is aware of a physical venue's
tables, opening hours, or game library.** This is not a search artifact: the
real venues that lean hardest on Discord bridge the gap with manual staff
work. Philly Game Shop's customers RSVP with Discord's native green check, but
cancelling requires separately messaging `@kevinj` or `@pgsstaff` — *the RSVP
does not release the seat*
([phillygameshop.com](https://www.phillygameshop.com/how-to-sign-up-for-events)).
BGE's Tabletop runs same-day table availability through a plain
`#play-space-meet-up` channel where "space is not confirmed until the actual
day"
([bgetabletop.com](https://bgetabletop.com/pages/events-space-tables-reservations-and-private-parties)).
That gap between the Discord signal and the physical seat is GameTable's
entire opportunity, and it is the only thing worth demoing.

**Where this document disagrees with the brief.**

| # | The brief assumes | This document concludes |
|---|---|---|
| 1 | Port the nine Telegram commands, redesigned. | Five player commands and one admin command. `/today`, `/tomorrow`, `/week`, `/calendar` and `/events` collapse into one `/tonight` with a `when` option; nine commands is terminal thinking that Discord's command picker makes actively worse. |
| 2 | LFG is a GameTable capability with a Discord surface. | LFG is **two** capabilities. The intent aggregate is ToGethered's (`IntentBase.Likelihood`/`Visibility`, live since 2026-08-15). The game, the venue, the table, the seat capacity and the hold are GameTable's. Building a second intent store would violate founder decision 3 of the pilot plan. [Decision 0003](../decisions/0003-lfg-intent-stays-in-togethered.md) |
| 3 | Build interactive booking in Discord, mirroring `/book`'s four-step wizard. | Booking a table is a *commitment* with money-adjacent consequences and a capacity authority in Bookius. In Discord, hold it, don't book it — the four-step wizard is exactly the pattern that fails on a phone inside a chat client. |
| 4 | GameTable should reserve the table when enough players join. | Reserve nothing automatically. **Hold** the table, with an expiry, and require the organiser to confirm. Auto-reservation on a threshold is how a venue ends up with phantom bookings from a Discord post nobody meant seriously. |
| 5 | Discord roles could integrate bidirectionally with GameTable concepts. | Never synchronise roles. Publish **Linked Roles metadata** (max 5 keys) and let the venue's own Discord admins gate roles on it. [Decision 0004](../decisions/0004-no-discord-role-synchronisation.md) |
| 6 | The adapter follows the WhatsApp adapter pattern. | It follows the adapter *standard* (progressive degradation, `WebhookHandler` seam) but not the WhatsApp *shape*. WhatsApp degrades rich messages downward; Discord is strictly richer than Telegram and needs new upward primitives in `botmsg` — ephemerality, deferral, modals — that do not exist. |

**Where this document agrees with, and sharpens, adopted strategy.**
`docs/strategy/build-reuse-integrate.md` row 13 reads *"WhatsApp / Discord
Dispatch | **Expose / Reframe** | `togethered` / `sneat-bots` | Generate
mobile-optimized share cards and links formatted for chat channels. Effort:
S."* That row is correct about share cards and wrong as a description of this
work, because it conflates three different things with three different costs.
§20 proposes splitting it into 13a (share cards, Expose/Reframe, S — done),
13b (outbound channel posting, Small Adaptation, S) and 13c (the conversational
Discord application, **Build Missing**, M). Row 13 as written would let someone
schedule a Discord bot as an S-sized reframe of an existing capability. It is
not.

---

## 2. Existing-system findings

### 2.1 The Telegram venue bot — what is actually built

`sneat-bots/extensions/gametable/` is 1,808 lines across twelve files. It is a
pure delivery layer: every command constructor takes
`botapp.VenueBotService` and the extension contains no domain logic.

| File | Lines |
|---|---|
| `cmds4gametable/start_help_commands.go` | 333 |
| `cmds4gametable/book_command.go` | 305 |
| `cmds4gametable/gametable_bot_test.go` | 274 |
| `cmds4gametable/calendar_commands.go` | 238 |
| `cmds4gametable/tables_command.go` | 226 |
| `cmds4gametable/my_command.go` | 125 |
| `cmds4gametable/events_command.go` | 94 |
| `cmds4gametable/games_command.go` | 71 |
| `cmds4gametable/1_register_commands.go` | 55 |
| `gametablebot/profile.go` + `profile_test.go` | 59 |
| `const4gametable/const.go` | 28 |

Commands: `/start` (with an RSVP deep link `/start rsvp_<token>`), `/help`,
`/tables`, `/book`, `/today`, `/tomorrow`, `/week`, `/calendar`, `/events`,
`/games`, `/my`, plus a callback router matching any callback whose data
starts with `gt_` or `cmd_`.

Three findings matter for Discord:

1. **All wizard state lives in the callback data.** The booking flow threads
   `gt_bdate_<date>` → `gt_bg_<date>_<partySize>` →
   `gt_bp_<tableID>_<date>_<slotIdx>_<partySize>` → `gt_bc_...`, re-parsed at
   every step with `strings.Split` and length checks. There is no chat-state
   machine and no session store. This is a genuinely good pattern — it is
   stateless and survives restarts — and it ports to Discord's `custom_id`
   directly.
2. **Nothing enforces Telegram's 64-byte `callback_data` cap.** No length
   guard, no hashing, no short-ID scheme. With UUID-shaped table IDs the
   booking chain can silently overflow. This is a live pre-existing bug, not
   something Discord introduces — Discord's `custom_id` limit is 100
   characters, which is more headroom but the same trap. §22 specifies a
   short-ID scheme that fixes both.
3. **Edit-in-place is already platform-neutral.** The extension sets
   `m.IsEdit = true` once in `newCallbackRouterCommand`; the framework's
   `botmsg.TextMessageFromBot.IsEdit` is translated by the Telegram adapter
   into `tgbotapi.NewEditMessageText`. A Discord adapter translates the same
   flag into "edit the interaction response". The founder's "update the same
   message rather than producing message spam" requirement is therefore
   already a framework capability, not a Discord feature.

The one Telegram-SDK leak into the command layer is direct construction of
`tgbotapi.InlineKeyboardMarkup` / `InlineKeyboardButton` rather than the
framework's own `botkb` keyboard types. That leak must be closed before a
second platform consumes these commands — see §21.

**Test coverage gap worth naming:** `gametable_bot_test.go` covers command
registration and renderer functions called directly. **No test exercises the
callback router.** There is no callback-data parsing test, no RSVP or
favourite-toggle test, no `/start` deep-link test, no malformed-input test.
Any Discord work that shares this routing layer inherits an untested seam.

### 2.2 The platform-neutral seam

`gametable/backend/botapp/service.go` defines `VenueBotService`. The pilot plan
calls it "a narrow 16-method interface"; a direct count of the source gives
**15 methods** (verified by reading `service.go`, not by trusting either
figure). The discrepancy should be corrected in the plan text — it does not
change the freeze, but a frozen interface should be described accurately.

```go
GetVenueSummary(ctx, spaceID) (*VenueSpaceSpec, error)
ListTables(ctx, spaceID) ([]TableAssetSpec, error)
GetTable(ctx, spaceID, tableID) (*TableAssetSpec, error)
GetTableAvailability(ctx, spaceID, tableID, date) (*TableAvailabilityView, error)
FindAvailableTables(ctx, spaceID, userID, date, partySize, startTime, endTime) ([]TableAssetSpec, error)
CreateReservation(ctx, spaceID, req CreateBookingRequest) (*TableBookingRecord, error)
GetBooking(ctx, spaceID, bookingID) (*TableBookingRecord, error)
GetBookingByInviteToken(ctx, token) (*TableBookingRecord, error)
CancelReservation(ctx, spaceID, bookingID, actorUserID) error
RSVPToReservation(ctx, spaceID, bookingID, userID, displayName, status) (*TableBookingRecord, error)
GetCustomerReservations(ctx, spaceID, userID) ([]TableBookingRecord, error)
GetCustomerFavourites(ctx, spaceID, userID) ([]string, error)
ToggleFavouriteTable(ctx, spaceID, userID, tableID) (bool, error)
ListHappenings(ctx, spaceID) ([]GamingHappeningSpec, error)
ListGames(ctx, spaceID) ([]GameAssetSpec, error)
```

Its only implementer is `FacadeVenueBotService`, and its only consumer is the
Telegram extension. Two of its methods — `GetBooking` and
`GetBookingByInviteToken` — are unimplemented stubs returning `nil, nil`.

**The seam is real and Discord should consume it.** But it cannot carry the
MVP unchanged; §21 lists the eight additions required and why each one is a
GameTable domain gap rather than a Discord concern.

### 2.3 What the DTOs can and cannot answer

`models4gametable.GameAssetSpec` carries `MinPlayers`, `MaxPlayers`,
`Complexity`, `Copies`, `AvailableCopies`, `BggURL`. **It has no play-duration
field.** The single most compelling game-library question a board-game café
gets — *"we have four people and ninety minutes, what can we play?"* — cannot
be answered by the current model. That is a one-field domain gap standing
between us and one of the five demo scenarios in §26.

`GamingHappeningSpec` carries `IsRecurring`, `WeekdayCode`, `StartTime`,
`EndTime`, `SingleDate` — a recurrence *description*, not expanded
occurrences. Every consumer therefore re-implements weekday expansion. That is
acceptable for one Telegram bot and unacceptable for a second platform plus a
scheduler that must mint Discord Scheduled Events on a calendar.

### 2.4 The framework

`bots-fw` v0.9.14 is more platform-neutral than its history suggests.
`Chat.GetID()` and `MustBotChatID()` return `string`, not `int64`;
`DeleteMessage` takes a string ID; the int64 assumption lives inside the
Telegram adapter. Callback routing parses `input.GetData()` **as a
`*url.URL`** — command code in the path, parameters in the query string —
which is genuinely generic and maps onto a Discord `custom_id` cleanly.

Two real Telegram leaks sit in `botmsg`: `MessageFromBot.EditMessageIntID int`
("for Telegram to edit an arbitrary message") and
`TypeSendRichMessage`/`TypeEditRichMessage` ("sends a native Telegram rich
message"). The `botkb` keyboard model is nominally generic but every
`KeyboardType` constant is documented "Used by: Telegram", and
`SwitchInlineQueryButton` has no Discord analogue at all.

`bots-fw-whatsapp` v0.9.1 is the cost proxy: 32 files, 6,602 lines (2,989
implementation, 3,613 test), no stubs or TODOs. Its dominant cost is
`whatsapp/degrade.go` (246 lines) — flattening button grids, dropping URL
buttons into body text, a four-rung degradation ladder that loses callback
routing at the bottom rung. It also carries WhatsApp-only concerns with no
Discord equivalent: a 24-hour session window (`window.go`, 141 lines) and
template-message planning (~500 lines).

**Signature verification: `grep -rli ed25519` across the framework returns
zero matches.** WhatsApp does HMAC-SHA256 over the raw body against
`X-Hub-Signature-256` with a constant-time compare (`webhook_verify.go`, 131
lines); Telegram compares a shared-secret string against
`X-Telegram-Bot-Api-Secret-Token`. Discord's Ed25519 scheme is wholly new
code, and the natural seam is `WebhookHandler.GetBotContextAndInputs`, exactly
where the other two adapters verify today.

### 2.5 Host wiring and how a venue bot is provisioned today

`sneat-go` registers `gametableext.Extension()` as one entry in
`extraModules` — pure composition, consistent with the wire-and-configure-only
policy. Venue Telegram bots are **self-service and per-space**: the venue owner
POSTs their own bot token to `.../telegram_bot/connect`, it is stored
encrypted, and `getGameTableVenueBotSettings` builds one `botsfw.BotSettings`
per venue at startup, panic-recovered so a broken venue config cannot take
down platform bots.

**Discord breaks this model, and that is the deepest architectural
consequence in this document.** A Telegram venue bot is one token per venue, so
the tenancy boundary *is* the bot process. A Discord application is one
application serving every guild, so tenancy must become an explicit
`guild_id → spaceID` binding, and the per-venue bot-settings loop has nothing
to iterate. See [Decision 0002](../decisions/0002-one-gametable-discord-application.md).

### 2.6 Adjacent owners

- **`togethered`** — live, merged 2026-08-15. `Facade.SetIntent` writes an
  `IntentDbo` carrying `IntentBase{Likelihood: no|unlikely|maybe|likely|yes,
  Visibility: circle|spot-followers|public}` against a spot-day. Its own
  Feature requires the public URL to work *"across Telegram, WhatsApp, Discord,
  and a direct browser visit"* and already implements anonymous-draft →
  sign-in-at-submit. **It has no concept of a specific game, a physical table,
  a seat count, or a minimum-players threshold.** That is precisely the gap
  GameTable fills, and precisely the boundary
  [Decision 0003](../decisions/0003-lfg-intent-stays-in-togethered.md) draws.
- **`assetus`** — live. `category: 'games'` exists (added 2026-08-13) but there
  is no board-game-specific model: no BGG fields, no play duration. Backend is
  deployed and API-usable; there is no UI form for games, which is what
  pilot task-9 makes GameTable supply.
- **`competios`** — live and active. No Discord code anywhere; one plan lists
  Discord as unbuilt future scope. Its `docs/strategy/ecosystem-and-cross-sell.md`
  carries a guardrail this document must respect and does: *"Must not be
  claimed yet: RSVP data automatically becomes entrants."* Nothing in §13
  turns an RSVP into a tournament entry.
- **`bookius`** — the capacity authority after pilot task-7/8. Discord holds
  and confirms through Bookius; it never keeps its own booking store.

### 2.7 Honest state of demand

The organiser-GTM market research is blunt: *"no segment has product-market
fit today; one segment has a credible founder-led wedge."* The Discord
evidence is **structural, not stated** — Trading Post (1,000+ members), UL
Games Society and The Gathering all live on Discord, and the research's
conclusion is *"Don't ask anyone to move; be the RSVP layer that deep-links in
and out."* No prospect has been recorded asking for a Discord bot. This
document proposes building one anyway, on founder decision 0003's authority
and on the structural argument in §6 — but §25 says plainly what would
falsify that bet.

---

## 3. Discord/tabletop community research

### 3.1 What venues actually do

**Discord's native Scheduled Events are already the de-facto FLGS sign-up
system, and they leak.** Philly Game Shop instructs customers to find events
via the calendar icon and *"click the green check box"* to register — and, to
cancel, to *also* message `@kevinj` or `@pgsstaff` directly, because the RSVP
alone does not release the seat. Customers who cannot navigate Discord are
told to phone the shop
([source](https://www.phillygameshop.com/how-to-sign-up-for-events)). That one
paragraph is the best evidence in this document: a real store, using the best
free tool available, still ends up doing seat reconciliation by hand in DMs.

**Same-day table availability is run as a chat channel.** BGE's Tabletop uses
`#play-space-meet-up`, where players post that they are coming in that day and
*"space is not confirmed until the actual day"*
([source](https://bgetabletop.com/pages/events-space-tables-reservations-and-private-parties)).
There is no capacity system; the channel *is* the waitlist.

**"Game tables" appear as channels, not as objects.** Board Game Barrister
describes its server as *"organized into various chat channels and game
tables"* and publishes nothing about how those map to physical tables or who
turned up
([source](https://www.boardgamebarrister.com/events/join-our-discord-server/)).

**Server layout convention** is consistent enough to design against: a welcome
group (`#rules-and-info`, `#announcements`), a chat group (`#general`,
`#looking-for-group`), voice, then game-specific channels — with community
guidance repeatedly warning that *three active channels beat ten dead ones*
([vibebot.gg](https://www.vibebot.gg/server-templates),
[twoaveragegamers.com](https://www.twoaveragegamers.com/how-to-create-a-friendly-gaming-discord-server/)).
This directly justifies the one-channel default in §16.

### 3.2 LFG as it is actually practised

D&D communities standardise on paired channels — `#players-looking-for-groups`
and `#gms-looking-for-players` — and posts carry system, experience level,
timezone and tool comfort
([D&D Beyond forums](https://www.dndbeyond.com/forums/d-d-beyond-general/looking-for-players-groups/189365-d-d-community-discord-server-looking-for-new-d)).

The established interaction grammar comes from **SpellBot** for Magic:
`/lfg` posts a sign-up message, users react ➕/➖ to join or leave, and when the
group fills the bot **edits the original message** to add the game link. A
companion site lets users browse queuing games across servers and be pinged
when one forms that matches their interest
([github.com/lexicalunit/spellbot](https://github.com/lexicalunit/spellbot),
[spellbot.io](https://spellbot.io/)). GameTable should adopt this grammar
almost unchanged — post, join, auto-update-in-place on fill — and change only
what fills: SpellBot fills into a virtual table, GameTable fills into a
physical one.

**The pain is not finding players; it is keeping them.** Roll20's forums
report the recurring problem plainly: posting LFG is trivial, but players
ghost after character creation or after session one, so organisers
re-recruit permanently
([source](https://app.roll20.net/forum/post/7984551/finding-groups-to-join-is-this-common)).
Anything GameTable builds must therefore treat *confirmation* and *drop-out
replacement* as first-class, not as edge cases — see §9.

### 3.3 What Discord Scheduled Events cannot do

This list is the specification for what GameTable adds on top, so each item is
sourced:

| Limitation | Consequence for a venue |
|---|---|
| **No capacity cap on the Interested list** — long-requested, unimplemented ([support.discord.com](https://support.discord.com/hc/en-us/community/posts/21726617836823-Limit-for-Event-Interest-For-RSVP-purposes)) | 40 people "Interested" in a 24-seat Friday Night Magic, and no one knows until the door. |
| **No role-restricted RSVP** ([support.discord.com](https://support.discord.com/hc/en-us/community/posts/25518572443671-General-Event-Improvements)) | Members-only or league-only nights cannot be gated. |
| **Recurrence exists but is constrained** — `recurrence_rule` supports daily/weekly/monthly/yearly, but monthly allows a single day-of-month and every-other-week only works for a single weekday ([Discord docs](https://discord.com/developers/docs/resources/guild-scheduled-event)) | The Gathering's six weekly nights fit; a "first Saturday of the month" tournament does not. |
| **Max 100 SCHEDULED/ACTIVE events per guild** ([Discord docs](https://discord.com/developers/docs/resources/guild-scheduled-event)) | Six weekly nights expanded eight weeks ahead is 48 — fine. Expanding a year ahead is not. §11 bounds the horizon accordingly. |
| **Interested ≠ attending** | The gap Philly Game Shop closes by hand. |

Third-party bots already monetise exactly these gaps: Groupflows advertises up
to 22 RSVP "roles" per event with per-role sign-up caps
([groupflows.com/discord](https://www.groupflows.com/discord)) — evidence that
capped, typed sign-up is a real unmet need, and evidence that GameTable is
*not* differentiated by capping alone.

Discord itself shipped an experimental **LFG Channels** feature in 2026 — a
forum-style channel where players post and browse live game invites, each post
spawning a thread. It is scoped to "select supported games" in "eligible
servers", i.e. video-game matchmaking, not tabletop. *Unverified:* the support
article returned HTTP 403 and this rests on secondary summaries. It should be
re-checked before the build starts, because if Discord generalises it, the
`/lfg` post format in §9 should follow its conventions rather than fight them.

### 3.4 Roles, reactions, voice

Interest-ping roles per game or system, an earned "Regular"/"Veteran" role,
and staff roles are the standard three-tier pattern
([followchain.org](https://www.followchain.org/good-role-names-discord/),
[domino.run](https://domino.run/blog/roles-for-discord-server)). Reaction-role
bots such as Carl-bot exist *specifically* so staff never assign these by hand
([carl.gg](https://carl.gg/)) — which is the strongest possible argument that
GameTable should not build role assignment. It is solved, free, and beloved.

Voice channels are weakly relevant to a venue-anchored community: the evidence
is thin and indirect, describing voice as pre/post-session hangout and remote
play ([redcirclegames.co.uk](https://redcirclegames.co.uk/posts/2024/01/10/discord-for-tabletop-gaming.html)).
Treat as a weak signal, and build nothing for voice.

### 3.5 Ping fatigue is a platform-acknowledged problem

Discord ships AutoMod mention-spam limiting for it, and community guidance
suggests capping unique mentions around five or six per message
([valt.gg](https://valt.gg/blog/discord-automod-setup-guide/),
[phantombot.gg](https://docs.phantombot.gg/moderation/automod/mentions)). Any
notification design that mentions every participant of every session in a
public channel will get the bot muted, which is the same as being uninstalled.
§17 is built around this.

---

## 4. Competitor and existing-bot research

Not a feature matrix — what each bot has *taught users to expect*, and where
it structurally stops.

**Sesh** ([sesh.fyi](https://sesh.fyi/)) taught users that scheduling can be
conversational: "schedule X for next Tuesday 8pm", timezone-aware, with
waitlists and Google Calendar sync. Its timezone handling is best-in-class.
It stops at typed capacity — it cannot express "two GMs and six players".

**Apollo** ([apollo.fyi](https://apollo.fyi/)) taught users that a sign-up can
have *named, capped roles* — "exactly 2 tanks, 6 DPS". This is the closest
existing pattern to "this table seats four, one of whom must be the person who
owns the game", and GameTable's LFG should borrow the shape directly. Apollo
stops at Discord objects: it has no venue, no resource, no physical space.

**Raid-Helper** ([raid-helper.dev](https://raid-helper.dev/documentation/intro))
established per-role caps and, importantly, **CSV export of the roster** —
organisers want the list out of Discord. Its emoji-reaction UX is now legacy,
and its manager-role permission model is coarse.

**SpellBot** ([github.com/lexicalunit/spellbot](https://github.com/lexicalunit/spellbot))
is the single most relevant precedent: `/lfg`, ➕/➖, auto-fill,
edit-the-post-on-fill, and a cross-server queue browser that pings you when a
game forms matching your interest. It is built for one online-game backend.
Its cross-server browsing is the feature GameTable should *not* copy at MVP
and *should* copy later, at venue scope: "tell me when someone starts a
session for a game I want to play" (§9, §24).

**Avrae** ([avrae.io](https://avrae.io/)) proved a tabletop bot can be
genuinely game-aware rather than administrative — character sheets, initiative,
D&D Beyond sync. It sets the expectation bar for domain depth. It is a
play-time tool with no scheduling and no venue.

**Scryfall's bot** ([scryfall.com/docs/discord-bot](https://scryfall.com/docs/discord-bot))
taught MTG communities that `[[card name]]` inline lookup is frictionless —
no slash command at all. Tempting, and rejected in §8: inline text triggers
require the `MESSAGE_CONTENT` privileged intent, which means reading every
message in the guild, verification review, and a privacy story we do not want
to have with a venue's community.

**Carl-bot** ([carl.gg](https://carl.gg/)) owns reaction-roles. Do not compete.

**Wizards EventLink** is the only case found of a real store-event system with
an official Discord relationship: WPN stores can spin up a Discord server "in
a single click", and event codes get shared through Discord — but pairings and
results live in the Companion app, not in Discord
([wpn.wizards.com](https://wpn.wizards.com/en/news/introducing-wizards-eventlink)).
**This is the gap §13 exploits:** the official tool refuses to put pairings
where the community is. GameTable can, and doing so does not compete with
sanctioning at all.

**Best Coast Pairings** — no evidence of any Discord integration was found
([web.bestcoastpairings.com](https://web.bestcoastpairings.com/index.php)).
Same gap, wargaming side.

**Challonge/Battlefy bots** are all third-party and unofficial
([e.g. Challonge-Bot](https://github.com/jamalcwoods/Challonge-Bot)) —
bracket-to-Discord posting is a known, wanted pattern that no platform owner
has taken responsibility for.

**Store and shop bots** (Store Bot, ShopBot, Xsolla) sell digital goods, VIP
roles and virtual currency. **None reference physical inventory, tables, or
opening hours.**

**The conclusion.** Every established behaviour GameTable needs already has a
teacher, and none of the teachers can see the venue. GameTable's job is
therefore not to invent an interaction grammar — it is to keep SpellBot's and
Apollo's grammar exactly, and connect the last inch to a physical table.

---

## 5. User and persona needs

Five personas from `docs/strategy/positioning-and-messaging.md`, re-read
through Discord.

**Persona A — FLGS / TCG retailer (The Gathering, The Trading Post).**
On Discord daily; the owner is the sole decision maker; 4–7 organised-play
nights a week. Their Discord question is always the same: *"how many are
coming, and how many tables do I put out?"* Today they guess. What they need
from a bot is a headcount they can trust and a pairing post that says which
table. What they will not tolerate is a bot that pings their members.
*Discord value: high. Willingness to install: high (it costs them nothing).*

**Persona B — board game café / bar (The Clockwork Door).**
Their community is more casual and more likely to be on Instagram than
Discord. Their killer question is *"we're four, we've got ninety minutes,
what should we play?"* — a staff question asked at the table, not in Discord.
*Discord value: medium; the same capability matters far more on the venue web
page and on a table QR code.* This persona is the reason §18 insists the game
query is a GameTable capability with a Discord surface, not a Discord feature.

**Persona C — wargaming club (Underworld Gaming).**
Discord-native, deeply. Their pain is *table clash*: arriving with a 2,000-point
army to find no 6×4 free. That is a table-availability question with a terrain
constraint, and it is the single most Discord-answerable question in the whole
product. *Discord value: very high.*

**Persona D — RPG/D&D community.**
The most LFG-native persona and the one with the worst ghosting problem.
Needs seat caps per DM table, confirmation, and replacement players. They also
already have a working Discord culture, so a bot must fit their channel layout,
not impose one. *Discord value: very high; expectations highest.*

**Persona E — university society (UL Games Society, 50–200 students).**
Pure Discord. Zero budget (Community tier, €0). Committee turnover every year
means institutional memory dies annually — the strongest argument for GameTable
holding the schedule rather than a graduating student's spreadsheet.
*Discord value: very high; revenue: zero; product feedback: excellent.*

**Two non-obvious needs cut across all five.**

1. **The organiser needs to look competent in public.** A weekly post that
   goes out on time, unprompted, correct, is worth more to them than any
   command, because their members see it and they did not have to do it.
2. **The player needs to not have to ask.** Every question in §8 is a question
   currently asked by typing at a human. Answering it in-channel, ephemerally,
   is a courtesy to the staff as much as to the player.

---

## 6. Product thesis

**Generic scheduling bots understand an event. GameTable understands a
table.**

The chain the brief names — Venue ↔ Tables ↔ Games ↔ People ↔ Events ↔
Competitions — is real, but only one link in it is defensible, and it is worth
being precise about which. Events are commodity (Sesh, Apollo, Discord
itself). People are Discord's. Competitions are Competios'. Games are
Assetus'. **The table is GameTable's, and it is the only object in the chain
that is scarce, physical, and contested.**

From that, one sentence:

> **GameTable's job on Discord is to bind a social artifact to a physical
> table.**

That sentence already has a precedent inside GameTable's own strategy. Row 11
of `build-reuse-integrate.md` is *"Match Table Allocation | **Build Missing** |
gametable Vertical Layer"* — assigning tournament pairings to physical table
numbers is already identified as GameTable's one owned competition job.
**Looking-For-Players is the same job for casual play.** A tournament fixture
is a competitive artifact that needs a table; an LFG session is a social
artifact that needs a table. GameTable allocates both. That symmetry is the
product, and it is why §9 puts LFG in the GameTable domain model while giving
the intent half back to ToGethered.

**What becomes possible only when the links are connected** — each of these is
impossible for every bot surveyed in §4:

| Connection | New workflow |
|---|---|
| Session × table capacity | A sign-up that closes itself at four because the table seats four, not because someone typed "4". |
| Session × library copy | "Ark Nova, Friday" checks that the venue's copy is not already promised to another table. |
| Session × opening hours | A 21:00 session is refused on a Sunday because the venue closes at 20:00 — before anyone commits. |
| Intent × table hold | "Six going" becomes "Table 4 + Table 5 held, 19:00–22:00" without the operator touching anything. |
| Fixture × table number | "Round 2: you vs Sean, **Table 7**" — in the community's own channel, at the moment the round starts. |
| Attendance × relationship graph | The venue keeps its regulars when the Discord server dies, the committee turns over, or the shop changes hands. |

**And the anti-thesis, stated so it constrains us.** GameTable must *not*
become the place where the community talks, decides, or organises. Every one
of the six rows above is a **fact GameTable knows and Discord does not**,
delivered into Discord. The moment we ask a member to do something in
GameTable that they could do in Discord, we have lost, because the strategy's
own second criterion says so: *"Does an incumbent own community attention?
Verdict: Never demand migration."*

---

## 7. Proposed Discord UX

### 7.1 Three surfaces, three visibility rules

| Surface | Visibility | Why |
|---|---|---|
| **Answers** (`/tonight`, `/games`, `/table`, `/me`) | **Ephemeral by default**, with an explicit *Share to channel* button | One person's lookup is not everyone's business. Ephemeral responses generate zero channel noise, which is the single biggest complaint in §3.5. The share button preserves the social case without defaulting to it. |
| **Sessions and broadcasts** (`/lfg` posts, the weekly digest, pairings) | **Public, in a configured channel** | These are the artifacts the community acts on together. A session post nobody can see is not a session. |
| **Commitments and confirmations** (booking held, you are in, your round starts) | **DM, and only to users who opted in by acting** | See §17. |

### 7.2 The interaction shapes

**Mobile is the design target, and it is a hard constraint.** Discord will not
horizontally scroll chat content, and there is no table component
([discord-api-docs#4098](https://github.com/discord/discord-api-docs/discussions/4098)).
Multi-column inline embed fields stack badly on phones. Hard limits: 5 buttons
per action row, 40 components per message, 25 options per string select,
`custom_id` 1–100 characters, embed description 4,096 characters, 6,000
characters total across all embeds in a message
([Discord components docs](https://docs.discord.com/developers/interactions/message-components)).

Design rules derived from that:

1. **Never render a table.** Every list is a vertical stack of lines, one item
   per line, with the discriminating fact first.
2. **At most two rows of buttons**, or one select menu, per message. Prefer a
   select when there are more than five choices and fewer than twenty-five.
3. **One screen, one decision.** The Telegram booking wizard's four steps
   become: a select for *when*, then a select for *what*, then one confirm
   button. Three interactions, each replacing the previous message content.
4. **Never make the user type an ID.** Use autocomplete for games and tables —
   Discord's autocomplete is a first-class option type and the correct answer
   to "browse a library of 800 games on a phone".

**Modals** are for exactly one thing: free text we cannot get any other way —
the session note, the "bringing my own copy" flag, the cancellation reason.
Critical mechanic: **a modal must be the first response to an interaction and
cannot be shown after a defer**
([discord-api-docs#5731](https://github.com/discord/discord-api-docs/issues/5731)).
So any flow that needs a modal must reach it via a button press whose handler
does no slow work before opening it. This is a real design constraint on
`/lfg`, and §9 respects it.

**Threads** are used for exactly one thing: a filled session gets a thread so
its participants can coordinate ("I'll bring the expansion", "running ten
minutes late") without that traffic hitting the LFG channel. Discord's forum
channels would also work and are arguably better for a busy LFG channel
([Forum Channels FAQ](https://support.discord.com/hc/en-us/articles/6208479917079-Forum-Channels-FAQ));
§16 makes it configurable and defaults to a plain channel because most venue
servers do not have a forum channel and we are not going to ask them to
restructure.

### 7.3 A worked interaction — the hero flow

```
Marie, in #general on Tuesday:
  /lfg game:Ark Nova  when:Friday 19:00  players:4

  → Bot answers EPHEMERALLY (only Marie sees this):
    ┌──────────────────────────────────────────────┐
    │ Ark Nova · Fri 22 Aug, 19:00–22:00           │
    │ The Gathering · seats 4 (you + 3)            │
    │ ✓ Venue open until 23:00                     │
    │ ✓ Venue copy available                       │
    │ ✓ Table 4 (4 seats) free at that time        │
    │                                               │
    │ [ Post to #lfg ]  [ Change ]  [ Cancel ]     │
    └──────────────────────────────────────────────┘
      ↑ every check is a fact no other bot can state

Marie taps "Post to #lfg":
  → PUBLIC message in #lfg, and Marie's ephemeral message is replaced
    by "Posted."
    ┌──────────────────────────────────────────────┐
    │ 🎲 Ark Nova · Friday 19:00 · The Gathering   │
    │ 1/4 players · Marie                          │
    │ Table 4 held until Thursday 19:00            │
    │                                               │
    │ [ Join ]  [ Interested ]  [ Details ]        │
    └──────────────────────────────────────────────┘

Three people tap Join over the next day. On the third:
  → The SAME message is edited in place (never re-posted):
    │ 🎲 Ark Nova · Friday 19:00 · The Gathering   │
    │ 4/4 — full · Marie, Sean, Aoife, Tom         │
    │ ✅ Table 4 confirmed, 19:00–22:00            │
    │ [ Leave ]  [ Details ]                       │
  → A thread opens on the message for the four of them.
  → Each of the four gets ONE DM: the table number and the address.
  → Nobody else is pinged. Ever.

Thursday 18:00, Tom taps Leave:
  → Message edits back to 3/4, Table 4 stays held.
  → ONE message in #lfg: "A seat opened on Friday's Ark Nova table."
    No @everyone, no role ping unless the venue configured one.
```

Six things in that flow are impossible for Sesh, Apollo, Raid-Helper or
SpellBot: the opening-hours check, the copy check, the table match, the hold,
the confirmation, and the table number in the DM.

---

## 8. Command model

### 8.1 The argument against porting the nine

The Telegram surface is `/tables /events /games /today /tomorrow /week
/calendar /book /my` plus `/start` and `/help`. Four of those — `/today`,
`/tomorrow`, `/week`, `/calendar` — are one question with a date filter, and a
fifth, `/events`, is the same question again. On Telegram a flat command list
is a menu the user reads. On Discord the command picker is a search box: nine
near-synonyms make it *harder* to find the right one, not easier. Discord
allows 100 slash commands per application
([docs](https://docs.discord.com/developers/interactions/application-commands)),
so the constraint is entirely about human attention.

### 8.2 The proposed surface: five plus one

| Command | Answers | Options |
|---|---|---|
| **`/tonight`** | "What's on at the venue?" | `when` (autocomplete: *now, today, tomorrow, Friday, this week, 22 Aug…*, default *today*) |
| **`/games`** | "What can we play?" | `players` (int), `minutes` (int), `search` (autocomplete over the venue's library), `available-now` (bool, default true) |
| **`/table`** | "Is there space?" | `when` (autocomplete), `people` (int), `kind` (choice: any / 6×4 wargaming / RPG round / booth) |
| **`/lfg`** | "I want to play X and need people." | `game` (autocomplete, required), `when` (autocomplete, required), `players` (int), `level` (choice: any / beginner-friendly / experienced) |
| **`/me`** | "What am I signed up for?" | — |
| **`/gametable`** *(admin)* | Configure. Subcommands: `connect`, `channels`, `broadcasts`, `status`, `disconnect` | — |

Six top-level commands. Only one uses subcommands, and it is the admin one,
where grouping genuinely helps and where Discord's one-level nesting limit is
no constraint.

**Rationale for each collapse:**

- `/today`, `/tomorrow`, `/week`, `/calendar`, `/events` → **`/tonight when:`**.
  The autocomplete does the work the four commands did, and does it better,
  because it can offer the venue's *actual* next nights by name ("Friday —
  MTG", "Saturday — 40k/AoS") rather than bare dates.
- `/tables` + `/book` → **`/table`**. Listing tables is not a user goal;
  finding space is. The list is what the answer contains.
- `/my` → **`/me`**, because `/me` is the near-universal Discord convention.
- `/start` and `/help` disappear entirely: Discord's command picker *is* the
  help, and onboarding is the operator's install flow, not a member's command.

### 8.3 `/lfg` versus `/play` — and why `/lfg` wins

`/play` reads friendlier and suits a board-game café. `/lfg` is the term the
communities actually use: D&D servers name their channels
`#players-looking-for-groups`, SpellBot's command *is* `/lfg`, and Discord's
own 2026 experiment is called *LFG Channels*. The brief says to follow
established behaviours, and this is the most established term in the space.
**Recommend `/lfg`.** Mitigate the café case in copy, not in the command name:
the command's description string reads *"Find players for a game at the
venue"*, which is what the picker shows.

*Trade-off recorded rather than hidden:* Persona B (café) will find `/lfg`
slightly jargon-heavy. Since Discord has no command aliases, one name must
win, and the jargon-native personas (C, D, E) are also the Discord-native
ones.

### 8.4 Rejected: inline `[[triggers]]`

Scryfall's `[[card name]]` pattern is the most frictionless UX in §4, and it
is rejected. It requires the `MESSAGE_CONTENT` privileged intent, which means
reading every message in a venue's guild, gateway verification review at 75+
guilds, and a privacy conversation with venue owners that starts "we read your
members' messages". `/games search:` with autocomplete gets 90% of the value
at 0% of that cost. Revisit only if a venue asks for it explicitly.

### 8.5 Registration mechanics

Register commands **per guild, not globally**. Guild commands update
instantly; global commands propagate on a rolling cache, commonly up to an
hour
([docs](https://docs.discord.com/developers/interactions/application-commands),
[discord-api-docs#2372](https://github.com/discord/discord-api-docs/issues/2372)).
Per-guild registration also means an unbound guild sees no GameTable commands
at all, which is a cleaner tenancy story than global commands that must
politely refuse. The limit — 200 command creates per guild per day — is
irrelevant at our scale but means command sync must be diff-based, not
re-register-everything-on-boot.

Set `default_member_permissions` on `/gametable` to require `Manage Guild`, so
Discord itself hides the admin command from ordinary members. Note that this
is a *convenience*, not the authorisation boundary — §15 explains why the real
check is against the venue Space's roles.

---

## 9. Looking-For-Players design

### 9.1 The ownership question, answered

The brief asks what belongs in the generic GameTable domain model rather than
in Discord. The sharper question, and the one this section answers, is what
belongs in **GameTable** rather than in **ToGethered**.

ToGethered already owns *"informal player intent and regular social
coordination"* (its own words, in
`competios/docs/strategy/ecosystem-and-cross-sell.md`), and ships
`IntentBase{Likelihood: no|unlikely|maybe|likely|yes, Visibility:
circle|spot-followers|public}` against a spot-day, live since 2026-08-15, with
anonymous-draft-then-sign-in-at-submit already built and Discord explicitly
named as a target channel in its Feature. Founder decision 3 of the pilot plan
is unambiguous: *"RSVP is ToGethered's shared game night link. GameTable does
not build a second RSVP."*

An LFG session is a set of people expressing intent to be somewhere. If
GameTable models joining an LFG session as its own attendance record, it has
built a second RSVP, and the decision is violated on day one.

**But ToGethered cannot hold an LFG session either.** It has no concept of a
specific game, a physical table, a seat count, or a minimum-players threshold.
"Four people said yes to Monday" and "Ark Nova needs exactly four and one of
them must bring the copy" are different objects.

**The split** ([Decision 0003](../decisions/0003-lfg-intent-stays-in-togethered.md)):

| Concern | Owner | Reason |
|---|---|---|
| Who wants in, how strongly, how visibly; the aggregate; the sign-in-at-submit path | **ToGethered** | Already built, already channel-neutral, already the founder's decision. |
| The game, the venue, the physical table, seat capacity, min/max players, experience level, the library-copy claim, the hold and its expiry | **GameTable** | Nothing else in the ecosystem models a physical table. |
| The post, the buttons, the thread, the DMs | **Discord adapter** | Presentation. |

A GameTable **PlaySession** therefore holds a typed opaque reference to a
ToGethered intent aggregate and never copies or derives its member list — the
same discipline pilot task-10 applies to Competios entities.

*Escalation.* This requires a small addition to ToGethered: the ability to open
an intent aggregate that is not a spot-day (a one-off session on a date), or a
GameTable-minted spot-day per session. §27 raises it as an open question for
the ToGethered owner rather than assuming it.

### 9.2 The session lifecycle

```
                    ┌──────────┐
   /lfg ──────────► │  DRAFT   │  ephemeral, only the creator sees it
                    └────┬─────┘  feasibility checked here, before anyone commits
                         │ Post
                    ┌────▼─────┐
                    │  OPEN    │  public post; table HELD, not booked
                    └────┬─────┘  joins/leaves edit the post in place
              min reached│
                    ┌────▼─────┐
                    │  FILLED  │  thread opens; table CONFIRMED; participants DM'd
                    └────┬─────┘  still joinable up to max, then waitlist
                         │
        ┌────────────────┼───────────────┬─────────────────┐
        │                │               │                 │
   ┌────▼────┐     ┌─────▼─────┐   ┌─────▼──────┐   ┌──────▼──────┐
   │ PLAYED  │     │ CANCELLED │   │  EXPIRED   │   │  DROPPED    │
   └─────────┘     └───────────┘   └────────────┘   │ BELOW MIN   │
                                                     └──────┬──────┘
                                                            │ → back to OPEN
                                                            │   one quiet notice
```

**Hold, do not book.** This is where the design departs from the brief, which
says *"When enough players join, GameTable may reserve or confirm the physical
table."* Auto-reserving on a threshold means a Discord post made half-seriously
on Tuesday puts a real table out of inventory on Friday. Instead:

- At **DRAFT**, GameTable checks feasibility and shows the result — this is the
  moment of differentiation and it costs nothing.
- At **OPEN**, GameTable places a **hold** with an expiry (default: 24 hours
  before start). A hold is visible to the operator, blocks double-allocation,
  and self-releases.
- At **FILLED**, the hold becomes a confirmed Bookius reservation
  automatically **if** the venue enabled auto-confirm; otherwise it appears in
  the operator console as one tap. Default: auto-confirm **on** for sessions
  at or under table capacity, **off** for anything needing more than one
  table. Venues are not surprised by their own tables disappearing.

### 9.3 The details the brief asks about

| Question | Answer | Why |
|---|---|---|
| **Min vs max players** | Both. `min` gates FILLED and the table confirmation; `max` = the table's real seat count unless the game's `MaxPlayers` is lower, in which case the game wins. | The physical constraint and the game constraint are different and both real. Apollo taught users that typed caps are normal. |
| **Sessions that already have a table** | First-class. An operator creating a session from the console picks the table; `/lfg` on a session that already has one skips the hold entirely. | Venue-run "we've set aside Table 6 for a learn-to-play" is a common shape. |
| **Waitlist** | Yes, and it is the cheapest high-value feature here. Joining a full session joins the waitlist; the first waitlister is auto-promoted on a drop-out and DM'd. | Directly answers the ghosting problem in §3.2 and the capacity gap in §3.3. |
| **Cancellation** | Creator can cancel; the post is edited to a struck-through cancelled state, never deleted; the hold releases; participants get one DM each. | Deleting the post destroys the channel's history and confuses people who arrive anyway. |
| **Replacement players** | The drop-out notice is posted once in the channel, and pings the venue's game-interest role for that game **only if the venue configured one**. | Ping fatigue (§3.5). The role, if it exists, is Carl-bot's, not ours. |
| **Experience level** | One `level` option: *any / beginner-friendly / experienced*. Rendered as a badge on the post. | Three values is enough to be useful and few enough that nobody games it. D&D LFG posts carry it as free text today. |
| **Beginner-friendly sessions** | Not a separate concept — it is `level: beginner-friendly`, plus the venue's ability to filter its digest to them. | A separate object would fragment the model for a copy change. |
| **Recurring groups** | **Deliberately deferred.** A recurring group is a *membership*, not a session, and it belongs with ToGethered's spot-follower model or a GameTable "regular table" concept. Post-MVP. | Building it inside the session object would make sessions carry membership semantics they should not have. |
| **Favourite games / interest notifications** | Post-MVP, and modelled as a **venue-scoped** interest list, deliberately unlike SpellBot's cross-server queue. "Tell me when someone starts an Ark Nova table at The Gathering." | Cross-venue matchmaking is a different product with a different privacy story. §24. |

### 9.4 What the LFG post must never do

- Never `@everyone` or `@here`. Not configurable. If a venue wants that, they
  can copy the link.
- Never mention participants in the public channel except in the single "a
  seat opened" notice, which mentions nobody.
- Never re-post. Every state change edits the original message. This is the
  founder's own Telegram requirement — *"the same message should be updated
  interactively rather than producing message spam"* — and it is exactly
  right, so it becomes a rule for both platforms.
- Never trust the button. Discord does not expire message components; a
  months-old "Join" button still fires
  ([discord-api-docs#7446](https://github.com/discord/discord-api-docs/discussions/7446)).
  Every handler revalidates session state server-side and answers a dead
  session with an ephemeral "this session has finished".

---

## 10. Table booking design

### 10.1 The position: Discord holds, the web confirms

The Telegram bot's `/book` is a four-step wizard: date → table → time slot →
party size → confirm. It is 305 lines and it is the single most fragile thing
in the extension, because every step re-parses accumulated state out of a
64-byte-capped callback string.

Reproducing it on Discord would be a mistake for three reasons. It is five
screens on a phone inside a chat client. It creates a real reservation from a
surface with no payment, no deposit and no cancellation policy attached. And
it duplicates a flow that the venue's own web page — pilot task-7/8 — is
being built to own properly, with Bookius as the capacity authority.

**Recommended Discord booking model:**

| Intent | Discord does | Where it finishes |
|---|---|---|
| *"Is there space Friday at 7 for six?"* | Answers, ephemerally, from real availability | Discord. Done. |
| *"Hold me a table."* | Places a **hold** with an expiry and a confirm button | Discord for the hold; the confirm either completes in Discord (simple case) or deep-links to the venue page (anything with a deposit, a fee, or a policy) |
| *"Book Table 6 for my club for eight weeks."* | Deep-links to the venue page | Web |
| *"Cancel my booking."* | `/me` → Cancel → confirm | Discord. Cancelling should always be at least as easy as booking. |

The simple case is genuinely simple and should complete in Discord:
`/table when:Friday 19:00 people:6` → a select of matching tables → one
*Hold* button → held, with a DM. That is three interactions, and it is the
whole flow for a board-game café.

### 10.2 Concurrency is the interesting part

Two people in the same Discord tapping *Hold* on the same table within the
same second is not hypothetical in a 1,000-member server on a Friday. Rules:

- The hold is created by **Bookius**, which is the capacity authority after
  pilot task-8. GameTable never adjudicates capacity locally, and Discord
  certainly never does.
- The loser of the race gets an ephemeral "that table just went — here are two
  others", with the alternatives already computed. Never a bare error.
- Every hold write carries an idempotency key derived from the Discord
  interaction `id`, so Discord's own retries cannot double-book.
- Availability shown in a message older than a few minutes is *stale by
  definition*. Every button revalidates before writing; the message is a
  suggestion, not a lock.

### 10.3 The Telegram model that should change

`TableBookingRecord` carries `RSVPs map[string]RSVPEntry` with a
`RSVPStatus` of `going|maybe|declined|invited`. **That is a second RSVP
implementation inside GameTable**, and it contradicts pilot founder decision 3
just as squarely as an LFG attendance store would. It predates the ToGethered
decision, and it is the honest reason §21 recommends the booking-invite path
be re-pointed at ToGethered intents after the interface freeze lifts. Until
then, Discord should not grow a booking-RSVP surface at all — the LFG session
is the social object, and the booking is the physical one.

---

## 11. Events and calendar design

### 11.1 Use Discord's own events; do not build a parallel calendar

This is the clearest "do not duplicate" call in the document. Discord
Scheduled Events give a venue: a calendar surface in the guild, native
notifications, an Interested list, and a mobile UI that Discord maintains. A
bot can create External events (with `entity_metadata.location`,
`scheduled_end_time`, `channel_id` null), modify them, and **read the
interested-user list** via `GET /guilds/{id}/scheduled-events/{id}/users`
([docs](https://docs.discord.com/developers/resources/guild-scheduled-event)).

**Recommendation: GameTable mints Discord Scheduled Events from Calendarius
happenings, one per occurrence, and treats them as a projection it owns and
may overwrite.**

Design details that matter:

- **Type: External**, with the venue's street address as `location`. It is a
  physical venue; a voice-channel event would be a lie. External events
  require an explicit end time — GameTable has one.
- **Recurrence: use Discord's `recurrence_rule` where it fits, expand
  manually where it does not.** Discord supports daily/weekly/monthly/yearly
  but allows only a single day-of-month for monthly and only a single weekday
  for every-other-week. The Gathering's six weekly nights fit natively. A
  "first Saturday of the month" tournament does not, and must be minted as
  individual events.
- **Horizon: mint eight weeks ahead, refresh weekly.** The guild cap is 100
  SCHEDULED/ACTIVE events. Six weekly nights × 8 weeks = 48, leaving headroom
  for tournaments and one-offs. The horizon must be a configurable number
  because a venue with twelve weekly activities would blow the cap at eight
  weeks.
- **The description carries the ToGethered night link**, so the Discord event
  and the pasted link lead to the same place and the aggregate stays single.
- **Cancellation propagates.** A happening cancelled in GameTable sets the
  Discord event to `CANCELED`, never deletes it — members who RSVP'd should
  see that it was cancelled, not that it vanished.

### 11.2 Interested is a signal, not a headcount

The interested-user list is readable and **should be read** — it is a genuine
demand signal the operator cannot otherwise see, and showing "18 interested on
Discord" on the operator console is free value. It must never be presented as
attendance, because Discord's Interested has no cap, no confirmation, and no
relationship to a seat (§3.3). The operator console should show the two
numbers side by side and label them differently: *"Discord interest: 18 ·
Confirmed: 11"*. That contrast is itself a selling point, because it is the
gap Philly Game Shop closes by hand.

### 11.3 The weekly digest

One scheduled post, once a week, at a venue-configured time (default Sunday
19:00 venue-local), listing the week's nights, each with time, what it is,
seats remaining where capacity is known, and one link. This is the single
highest-value/lowest-effort broadcast in the whole document: it is the thing
the organiser currently does by hand, it makes them look organised in public,
and it needs no identity, no interaction and no permissions beyond *Send
Messages*.

Rendered as a vertical list, never a table (§7.2), and kept inside the 4,096
character embed description.

---

## 12. Game inventory design

### 12.1 One command, three questions

`/games` answers what a phone can be asked at a table:

- **"What can four of us play in ninety minutes?"** → `players:4 minutes:90`
- **"Do you have Ark Nova?"** → `search:` with autocomplete over the venue's
  actual library
- **"What's actually on the shelf right now?"** → `available-now:true`
  (default), using `AvailableCopies`

The answer is a vertical list — title, player range, duration, complexity
badge, shelf location, and *available / all copies in use*. Ephemeral by
default, with *Share to channel*, because "what should we play" is often a
group conversation.

Each result carries two buttons: **Start a session** (hands straight to the
`/lfg` draft with the game pre-filled) and **Upcoming** (sessions already
scheduled for that game). The first is the conversion moment for the whole
product: browsing turns into a table being held, in two taps.

### 12.2 The blocking domain gap

**`GameAssetSpec` has no play-duration field.** `MinPlayers`, `MaxPlayers`,
`Complexity`, `Copies`, `AvailableCopies`, `BggURL` — no minutes. The
ninety-minute question, which is the best question in this section and a demo
scenario in §26, cannot be answered today. §21 makes it a required addition;
`build-reuse-integrate.md` row 6 already anticipates BGG enrichment as a
"Small Adaptation", and BGG's XML API2 supplies `playingtime`,
`minplaytime` and `maxplaytime`, so the field has a free source.

### 12.3 Reserving a copy

The brief asks whether a physical copy can be reserved. It can be modelled —
`AvailableCopies` already exists — but **do not put copy reservation in the
Discord MVP.** A copy claim without a check-out/check-in loop at the counter
produces a number that drifts from the shelf within a week, and a venue that
stops trusting the bot's inventory stops using the bot. What Discord *should*
do at MVP is the honest, useful, non-drifting version: at session creation,
check whether the venue's copy is already promised to another session at that
time, and say so. That is a soft claim on a session, not a hard claim on a
copy, and it degrades gracefully when someone brings their own.

Note also that the game library's value is highest on the venue web page and a
table QR code (Persona B in §5) — Discord is the third-best surface for it,
which is exactly why §18 classifies it as a GameTable capability with a
Discord surface.

---

## 13. Competios integration

### 13.1 The one thing worth building, and it is small

§4's most exploitable finding: Wizards' own EventLink integrates with Discord
only to *create a server and share a code* — pairings stay inside the
Companion app. Best Coast Pairings has no Discord integration found at all.
Every Challonge-to-Discord bracket bot is third-party and unofficial.

Meanwhile GameTable already owns, per `build-reuse-integrate.md` row 11, the
one piece nobody else has: **the physical table number for each fixture.**

> **Post each round's pairings into the venue's Discord, and put the table
> number on every one.**

```
🏆 Lorcana Store Championship — Round 2 of 4
Pairings are up. Find your table.

  Table 1   @Sean      vs  @Marie
  Table 2   @Aoife     vs  @Tom
  Table 3   @Niamh     vs  @Cillian
  Table 7   @Dara      vs  BYE

Round ends 20:45 · [ Standings ]  [ My match ]
```

One message per round, in one channel. Each player mentioned exactly once —
which is why the round size matters against AutoMod's mention limits (§3.5):
above roughly sixteen players the post should mention nobody and rely on
per-player DMs plus a `/me` lookup. That threshold must be configurable.

### 13.2 The boundary, kept

Competios owns entrants, format, pairings, results, standings and the public
record. GameTable stores typed opaque references and never derives or copies
Competios IDs — the discipline pilot task-10 establishes. Discord posts are a
*projection of Competios public projections*, rendered with GameTable's table
allocation layered on.

**Two guardrails from `competios/docs/strategy/ecosystem-and-cross-sell.md`
are respected explicitly:**

1. *"Must not be claimed yet: RSVP data automatically becomes entrants."*
   Nothing in this design turns a Discord LFG join, a ToGethered intent, or a
   Discord event RSVP into a competition entry. Registration is a deliberate
   act that goes through Competios.
2. Do not market the ecosystem as an integrated suite before the handoffs are
   demonstrated. §25's commercial framing therefore sells *the venue's
   Discord*, not *the Sneat suite*.

### 13.3 Scope in Discord

| In MVP+ (post-MVP, see §24) | Never in Discord |
|---|---|
| Round pairings with table numbers | Bracket generation |
| A standings link | Score entry by players |
| Per-player "your round starts, Table 7" DM | Adjudication or disputes |
| Check-in reminder pointing at the venue page | Tie-break configuration |

Score entry deserves its own sentence: it is the most requested and most
dangerous thing a tournament Discord bot can offer. Competios exists because
results integrity is hard; a Discord button that says "I won" is the exact
opposite of an auditable result. Results are entered by the organiser, in
Competios. Discord reports them.

---

## 14. Identity and account linking

### 14.1 Three tiers, and the rule that draws the lines

The founder's standing principle: forms fill without auth, sign-in is required
at submit, anonymous auth is rejected on principle — and, as refined
2026-08-03, *an account exists to connect players; it is required for
multiplayer only.*

A Discord user is **not anonymous** — Discord has already authenticated them
and given us a stable ID and a display name. So the question is not "can they
act without an account" but "at what point does their action need to be
attached to a person who exists across Web, Telegram and Discord".

| Tier | Who | Can do | Cannot do |
|---|---|---|---|
| **Guest** | Any guild member, no link | `/tonight`, `/games`, `/table` (read), view any session or bracket, tap *Interested* | Anything that consumes a resource or that another human depends on |
| **Known** | Discord identity recorded as a bots-fw platform user, no Sneat link yet | Join an LFG session, leave it, get a session thread | Hold or confirm a table, enter a competition, receive DMs, appear in the operator's roster as a real person |
| **Linked** | Discord ↔ Sneat identity linked via OAuth2 | Everything: holds, bookings, competition registration, DMs, cross-channel continuity | — |

**The line between Known and Linked is: does this create an obligation for
someone else?** Joining a session is a soft signal. Causing a venue to hold a
table, or occupying one of four seats that a stranger is counting on, is an
obligation. That is the "submit" in sign-in-at-submit.

### 14.2 The linking flow

Linking is triggered by the action, never by a wall:

```
Sean taps [ Join ] on a session that is now 3/4
  → ephemeral: "You're in — one more seat to fill."   (Known tier: done)

The session fills. GameTable is about to confirm Table 4.
  → ephemeral to each unlinked participant:
    "Confirming your seat at The Gathering. Link your account once
     and you'll never have to do this again."
     [ Link account ]  (opens OAuth2 in the browser)
  → Their JOIN IS NOT LOST while they link. It is already recorded.
```

That is sign-in-at-submit with the draft preserved, which is exactly the
pattern ToGethered already implements on the web
(`togethered-shared-game-night`), so the Discord flow is the same product
behaviour on a different surface — not a new policy.

Mechanics: OAuth2 with the `identify` scope only (plus
`role_connections.write` if and when Linked Roles ship, §15). A signed,
single-use, short-lived `state` binds the browser round-trip to the Discord
user and the guild. On return, GameTable **promotes** the existing bots-fw
platform-user record to a Sneat user rather than creating a parallel one —
this is the framework's existing platform-user-to-app-user mechanism, and
reusing it is what prevents the duplicate identities the brief warns about.

### 14.3 Not creating a third identity

The brief's real fear is a person existing three times: once on Web, once in
Telegram, once in Discord. Two mechanisms prevent it:

1. **One person record, many platform identities.** The Sneat user is the
   identity; Telegram and Discord IDs are credentials attached to it. bots-fw
   already models this; nothing new is required beyond a `PlatformDiscord`
   constant.
2. **Link from an authenticated web session where one exists.** If Sean is
   already signed in to `gametable.space` when he clicks *Link account*, the
   round-trip attaches rather than registers. If he is not, he signs in — and
   if he has never had an account, he gets one, once.

**Explicitly rejected:** matching a Discord user to an existing Sneat user by
display name, email guess, or "we noticed a Sean in your venue". Identity
merging by heuristic is a data-protection incident waiting for a name
collision, and venue communities are full of them.

---

## 15. Roles and permissions

### 15.1 Two separate questions the brief merges

**Authorisation** — may this person configure GameTable? — and **community
status** — should this person have the @Regular role? These have different
right answers, and merging them is what makes role synchronisation look
attractive.

### 15.2 Authorisation: never from Discord

Authority to configure a venue comes from the venue's **Sneat Space roles**,
never from Discord roles. Discord's `default_member_permissions` requiring
`Manage Guild` on `/gametable` is a convenience that hides the command from
members; it is not the check. The check is: this Discord user links to a Sneat
identity that holds an operator role on the Space bound to this guild.

The reason is concrete. Discord guild ownership transfers, is delegated
casually, and is regularly held by whoever set the server up years ago — a
committee member who graduated, in Persona E's case. Venue authority is a
business fact and must live with the business record.

### 15.3 Community status: publish metadata, never synchronise roles

The brief asks about both directions. Both are rejected as designs, and one is
replaced ([Decision 0004](../decisions/0004-no-discord-role-synchronisation.md)).

**Discord role → GameTable state: rejected.** It would make a venue's data
model a function of whatever their Discord admins do at midnight. Roles get
renamed, merged, and handed out as jokes.

**GameTable state → Discord role assignment: rejected.** It requires *Manage
Roles*, which is a high-trust permission; it must be reconciled continuously
against a system we do not control; and every reconciliation bug is visible to
the whole community as someone losing a badge they earned.

**The replacement: Discord Linked Roles.** GameTable registers an application
role-connection metadata schema — **maximum five entries**, each with a key,
name, description and type — and after a member links their account, calls
`PUT /users/@me/applications/{app_id}/role-connection` to set that member's
values
([Discord docs](https://discord.com/developers/docs/resources/application-role-connection-metadata),
[tutorial](https://docs.discord.com/developers/tutorials/configuring-app-metadata-for-linked-roles)).
The **venue's own admins** then create whatever Discord role they like, gated
on the metadata. We never touch a role.

Proposed five keys — and five is a hard cap, so this list is a real design
decision:

| Key | Type | Reads as |
|---|---|---|
| `sessions_attended` | integer ≥ | "Attended at least N sessions at this venue" |
| `member_since` | datetime ≤ | "Has been a member since before D" |
| `is_venue_staff` | boolean | "Is staff at this venue" |
| `competitions_entered` | integer ≥ | "Has played at least N competitions here" |
| `verified_member` | boolean | "Has a linked, confirmed account" |

This gives Persona A the "regulars get the @Regular role automatically" outcome
they want, with zero permission synchronisation, zero *Manage Roles*, and the
venue keeping full control. It is strictly post-MVP (§24) because it needs a
meaningful attendance history to be worth anything.

**One caution to record:** these metadata values are per-user-per-application,
not per-guild. A player who plays at two GameTable venues gets one
`sessions_attended` number across both unless we scope it — an open question
in §27.

---

## 16. Channels and automated posting

### 16.1 Default to one channel

The brief asks whether each purpose needs its own channel. It does not, and
assuming it does is how integrations get abandoned during setup. Community
guidance is consistent that *three active channels beat ten dead ones*
(§3.1), and a venue that has to create five channels before seeing value will
not finish.

**Configuration model:** four *purposes*, each falling back to a single
**venue channel** when unset.

| Purpose | Carries | Typical split when a venue grows |
|---|---|---|
| `schedule` | Weekly digest, night-of reminder, Scheduled Events | `#announcements` |
| `sessions` | LFG posts and their state changes | `#looking-for-group` |
| `competitions` | Round pairings, results, standings links | `#tournaments` |
| `announcements` | Operator-authored one-offs pushed from the console | `#announcements` |

Setup is one channel select. Splitting is four channel selects, available
whenever they want it, never required. Channel selects are restricted to
channels the bot can actually post in, which prevents the most common
misconfiguration silently.

### 16.2 The automated posting schedule

| Post | Default cadence | Default state | Rationale |
|---|---|---|---|
| **Weekly digest** — "What's on this week" | Sunday 19:00 venue-local | **On** | Highest value per unit of effort in this document (§11.3). |
| **Night-of reminder** | 3 hours before start, only for nights with capacity or sign-ups | **On** | Directly attacks no-shows. |
| **Discord Scheduled Events sync** | Rolling 8-week horizon, refreshed weekly | **On** | Uses Discord's own notification machinery instead of ours. |
| **Round pairings** | On round start | **On** when a competition is running | The wow (§13). |
| **Session state changes** | Edit-in-place only | **On** | Zero new messages. |
| **"A seat opened"** | Once per drop-out | **On** | One message, mentions nobody. |
| **Anything else** | — | **Off / does not exist** | Every additional automated post is a step toward being muted. |

Nothing is posted more than once per event, and the digest and the reminder
are the only two scheduled posts that exist. A venue can turn either off from
`/gametable broadcasts`.

### 16.3 Failure behaviour

A configured channel that has been deleted, or where the bot's permission was
revoked, must **fall back to the venue channel and raise a named condition on
the operator console** — never silently drop, never retry forever. Discord's
rate limits (global 50 requests/second, per-route buckets, 10,000 invalid
requests in 10 minutes triggering a Cloudflare IP ban —
[docs](https://docs.discord.com/developers/topics/rate-limits)) make blind
retry loops genuinely dangerous at fleet scale, not merely untidy.

---

## 17. Notification strategy

### 17.1 The policy

The brief records the DM question as undecided. Recommended policy, in one
rule:

> **DM only about a commitment the recipient personally made, and only to
> linked users. Everything else is a channel post or nothing.**

This maps cleanly onto the identity tiers in §14: DMs are a *Linked*-tier
capability, which makes "we can tell you when your table's ready" a concrete
reason to link, rather than a nag.

| Event | Channel | Why |
|---|---|---|
| Session you joined is now full — here's the table | **DM** | You committed; you need the table number. |
| Session you joined dropped below minimum | **DM** | Your plan changed. |
| You were promoted off the waitlist | **DM** | Actionable and time-sensitive. |
| Your booking is confirmed | **DM** | Your commitment. |
| Your booking is tomorrow | **DM**, 1 per booking, ~18h before | The single highest-value reminder a venue can send. |
| Your booking was changed or cancelled by the venue | **DM** | Non-negotiable; a channel post is not good enough. |
| Your competition round is starting — Table 7 | **DM** | The wow, and the moment it matters most. |
| A seat opened on a session | **Channel**, once, mentioning nobody | Broadcast by nature. |
| A new session was created | **Channel** post only — that post *is* the notification | No DM. Ever. |
| Weekly digest | **Channel** | Broadcast. |
| Night-of reminder | **Channel** | Broadcast. |
| Someone joined your session | **Nothing** (the post edits; the thread notifies naturally) | The most tempting and most harmful DM in the list. |

**Never** DM: marketing, "we miss you", event announcements the recipient did
not sign up for, or anything a venue could think of as a mailing list. Discord
users treat unsolicited bot DMs as hostile, and a venue whose bot spams gets
the bot removed — which costs us the venue, not just the message.

**Preferences.** `/me` exposes three toggles: session notifications, booking
reminders, competition notifications. Default all on, because all three are
consequences of the user's own actions. A user who blocks the bot must be
recorded as unreachable and never retried; Discord returns a specific error for
DM-disabled users and it must be treated as a durable state, not a transient
failure.

### 17.2 Threads instead of DMs, where possible

A filled session's thread is a better notification channel than a DM for
anything the *group* needs: Discord notifies thread participants natively, the
context is there, and it costs us nothing. Rule: **group-relevant → thread;
person-relevant → DM.**

---

## 18. Shared Web / Telegram / Discord capabilities

The brief's most important review question: for every Discord feature, is it
actually a Discord feature? Applied honestly, most of them are not.

| Capability | Verdict | Owner | Also needed on |
|---|---|---|---|
| **LFG sessions** | **GameTable domain capability** (with ToGethered intent) | GameTable + ToGethered | Web (create/join from the venue page), Telegram. Discord is the best surface, not the only one. |
| **Waitlists** | **GameTable domain capability** | GameTable | Every surface. A waitlist that only exists on Discord is a bug. |
| **Table holds with expiry** | **GameTable + Bookius** | Bookius (capacity), GameTable (semantics) | Web, Telegram, operator console. |
| **Notification preferences** | **GameTable domain capability, per person per channel** | GameTable | One preference model; each platform reads the channel it delivers on. |
| **Favourites** | Already GameTable (`ToggleFavouriteTable`) | GameTable | Should generalise from favourite *tables* to favourite *games* and *nights*. |
| **Game-interest lists** | **GameTable domain capability** | GameTable | Web + Telegram + Discord equally. |
| **Recurring groups** | **GameTable + ToGethered** (deferred) | TBD (§27) | All surfaces. |
| **RSVP / attendance** | **ToGethered's, already** | ToGethered | Already channel-neutral by design. |
| **Availability queries** | Already GameTable | GameTable | Best on the venue page and a table QR code, per Persona B. |
| **Identity linking** | **Platform capability** | `sneat-bots` / bots-fw | Every product that ever installs into a guild. |
| **Guild ↔ tenant binding** | **Platform capability** (probably) | See §27 open question | Every Sneat product. |
| **Ephemeral vs public response choice** | Genuinely Discord-only | Discord adapter | — |
| **Slash-command surface, modals, threads** | Genuinely Discord-only | Discord adapter | — |

**Only three rows in that table are genuinely Discord features.** Everything
else is a GameTable, ToGethered or platform capability that Discord happens to
be a good surface for — which is precisely the conclusion the brief hoped this
review would reach, and the reason §21's backend work is larger than the
adapter work.

---

## 19. Recommended improvements to the existing Telegram design

Nine concrete recommendations, in priority order. Each is independently
valuable even if Discord is never built.

1. **Collapse the command surface the same way.** `/today`, `/tomorrow`,
   `/week`, `/calendar` and `/events` become one `/tonight` with a day
   keyboard. Telegram's `setMyCommands` list is a menu users read top to
   bottom; five near-synonyms is worse there too, and this halves the
   maintenance surface for both platforms.
2. **Fix the callback-data overflow now.** No length guard exists anywhere
   (§2.1). Introduce the short-ID scheme from §22 (`v1|<action>|<sid>` with a
   server-side short-ID table) and add the length assertion Telegram needs at
   64 bytes and Discord needs at 100 characters. This is a latent production
   bug, not a refactor.
3. **Test the callback router.** There is no test of callback parsing or
   dispatch (§2.1). A second platform will share this logic.
4. **Add a waitlist.** It is the cheapest high-value addition in this entire
   document and it is missing from every surface.
5. **Add LFG to Telegram too.** Once §9's PlaySession exists, `/lfg` on
   Telegram is a rendering job. Communities that are Telegram-native get the
   same hero capability.
6. **Drop `TableBookingRecord.RSVPs`.** It is a second RSVP implementation
   inside GameTable (§10.3). Re-point booking invitations at ToGethered
   intents when the interface freeze lifts.
7. **Retire the per-venue bot-token model as the only model.** Self-service
   Telegram tokens are good for venues that want their own branded bot, but
   they are also a support burden and they do not generalise to Discord.
   Offer a shared platform bot as the default and the private token as an
   upgrade.
8. **Close the `botkb` leak.** Command code constructs
   `tgbotapi.InlineKeyboardMarkup` directly; a second platform cannot consume
   commands that build Telegram objects.
9. **Implement `GetBooking` and `GetBookingByInviteToken`.** They return
   `nil, nil` today, which means the RSVP deep-link path (`/start
   rsvp_<token>`) cannot be working.

**And one thing Discord teaches that Telegram should copy at the product
level:** *ephemeral by default.* Telegram has no ephemeral messages, but it
has private chats — and the venue bot could answer group-chat queries by DM
with a "shown to you only" convention, instead of filling a community group
with one person's table lookup.

---

## 20. Generic bots-go-framework architecture

### 20.1 The layering

```
  ┌─────────────────────────────────────────────────────────────┐
  │  GameTable domain            gametable/backend               │
  │  facade4gametable · dal4gametable · Bookius · Assetus ·      │
  │  Calendarius · ToGethered intents · Competios references     │
  └───────────────────────────┬─────────────────────────────────┘
                              │  botapp.VenueBotService  (+ §21 additions)
  ┌───────────────────────────▼─────────────────────────────────┐
  │  Reusable bot workflows      gametable/backend/botapp        │
  │  session lifecycle · booking hold · digest composition ·     │
  │  notification routing — PLATFORM-FREE, no rendering          │
  └───────────────────────────┬─────────────────────────────────┘
                              │  presentation models (view structs)
  ┌───────────────────────────▼─────────────────────────────────┐
  │  Delivery layers            sneat-bots/extensions/gametable  │
  │  ┌──────────────────────┐        ┌────────────────────────┐ │
  │  │ cmds4gametable (TG)  │        │ cmds4gtdiscord         │ │
  │  │ inline keyboards     │        │ slash cmds, buttons,   │ │
  │  │                      │        │ selects, modals,       │ │
  │  │                      │        │ ephemeral, threads     │ │
  │  └──────────┬───────────┘        └───────────┬────────────┘ │
  └─────────────┼────────────────────────────────┼──────────────┘
  ┌─────────────▼────────────────────────────────▼──────────────┐
  │  Platform adapters               bots-go-framework           │
  │  bots-fw-telegram v0.9.5   │   bots-fw-discord  ← NEW        │
  │                            │   Ed25519 · interactions ·      │
  │                            │   command sync · REST client    │
  └───────────────────────────┬─────────────────────────────────┘
                              │
  ┌───────────────────────────▼─────────────────────────────────┐
  │  bots-fw v0.9.14 core   WebhookHandler · Router · botmsg ·   │
  │                         botkb · platform users · store       │
  └─────────────────────────────────────────────────────────────┘
```

The **third layer is the one that does not exist yet and matters most**.
Today, `cmds4gametable` mixes workflow and rendering: `book_command.go` is 305
lines of wizard logic *and* Telegram keyboards. Writing a Discord delivery
layer against `VenueBotService` directly would duplicate that workflow logic
in a second place, and the two would drift within a month. Extracting
platform-free workflow objects into `botapp` before writing any Discord code
is the single most important sequencing decision in §28.

### 20.2 Where Discord genuinely differs, and where forcing neutrality is wrong

The brief says not to force artificial platform neutrality. Honestly applied:

| Concern | Shared | Discord-only |
|---|---|---|
| "What's on Friday?" | The query, the result model | Ephemeral rendering, autocomplete |
| Session lifecycle | All of it | Threads, edit-the-interaction-response |
| Booking hold | All of it | The select-then-confirm shape |
| Notification routing | Which events notify whom | DM vs thread vs ephemeral |
| Identity | Person model, linking semantics | OAuth2 round-trip, Linked Roles |
| Command surface | The *questions* | The command names, options, autocomplete |
| Message editing | `IsEdit` flag | Interaction-response editing, 15-minute token |

**Two things must not be forced neutral.** First, ephemerality has no Telegram
analogue and should be a Discord-adapter concept, not a `botmsg` field that
Telegram silently ignores — silently-ignored fields are how platform bugs
hide. Second, the three-second acknowledgement deadline is a Discord
constraint that must be visible to the workflow layer (so a slow query can
choose to defer), but must not leak into Telegram command code.

### 20.3 The adapter: HTTP interactions, no gateway

**Recommendation ([Decision 0001](../decisions/0001-discord-http-interactions-adapter.md)):
`bots-fw-discord` runs entirely on HTTP interactions with no gateway
connection.**

Discord explicitly supports this: configure an Interactions Endpoint URL and
verify each request's Ed25519 signature — *"the webhook method... does not
require a connected client"*
([docs](https://docs.discord.com/developers/interactions/receiving-and-responding)).

What we gain: no persistent websocket, so the adapter runs in a request-scoped
Cloud Run process exactly like every other Sneat webhook; no sharding; no
reconnection logic; no session resumption; no fleet-wide connection budget;
and — critically — **no privileged intents**, so no `MESSAGE_CONTENT` and a
much simpler verification story at 75+ guilds.

What we lose ([gateway docs](https://docs.discord.com/developers/events/gateway)):
real-time guild state events (channel/role/member create-update-delete),
presence, message content, typing indicators, automatic member-list sync.

**Every one of those losses is acceptable for the designed feature set, and
each has a workaround:**

| Lost | Consequence | Mitigation |
|---|---|---|
| `GUILD_DELETE` (bot kicked) | We do not learn immediately | Detect on the next failed post (50001/50013/10004) and mark the binding `detached`. |
| Channel deleted | Same | Same detection path; fall back to venue channel. |
| Member left the guild | Stale participant in a session | Revalidate on interaction; the roster is advisory until check-in anyway. |
| Reaction events | No reaction-based UX | We use buttons, which are interactions. This is a better UX regardless. |
| Message content | No inline `[[triggers]]` | Deliberately rejected in §8.4. |

**The one thing that would force a gateway** is a live "who is in the LFG
channel right now" or presence-driven feature. None is proposed. If one is
ever wanted, Decision 0001 is the artifact to revisit.

### 20.4 What the framework needs

Required in `bots-go-framework` (details and rationale in §21.2):

- `botsfwconst.PlatformDiscord` — the enum is closed today.
- An **interaction-shaped webhook input** carrying an ack deadline and a
  deferral capability. `WebhookInput` today models a message arriving; a
  Discord interaction is a request expecting a response inside three seconds.
- **Ephemeral visibility** on outbound messages.
- A **modal/dialog primitive**, respecting that a modal must be the first
  response to an interaction.
- A **command-registration contract** — Telegram's `setMyCommands` and
  Discord's application-command sync are the same idea with wildly different
  richness (typed options, autocomplete, localisation, default permissions).
- `botkb` **Discord constraints**: 5 buttons per row, 40 components per
  message, 25 select options, `custom_id` ≤ 100 characters — enforced at
  construction, with a documented degradation ladder as WhatsApp has.
- **Ed25519 verification** in `GetBotContextAndInputs`, matching where the
  other adapters verify.

### 20.5 Strategy reconciliation: splitting row 13

`build-reuse-integrate.md` row 13 currently reads:

> `| 13 | **WhatsApp / Discord Dispatch** | **Expose / Reframe** | togethered / sneat-bots | Generate mobile-optimized share cards and links formatted for chat channels. Effort: S. |`

That is accurate for share cards and dangerously wrong as a description of a
Discord application. **Proposed amendment** (an edit to an Adopted strategy
document, so it is raised for the founder in §27 rather than made here):

| # | Venue Capability | Decision | Engine | Rationale & Effort |
|---|---|---|---|---|
| 13a | **Chat share cards and OpenGraph dispatch** | **Expose / Reframe** | `togethered` / GameTable web | Mobile-optimised share cards and links for WhatsApp/Discord/Facebook. Effort: S. **Shipped.** |
| 13b | **Outbound channel posting** (Discord webhooks, WhatsApp templates) | **Small Adaptation** | `sneat-bots` | Push venue schedule and results into a channel; no inbound interaction. Effort: S. |
| 13c | **Conversational Discord application** | **Build Missing** | `bots-fw-discord` (new) + `sneat-bots` | Slash commands, session interactions, identity linking, guild↔venue tenancy. No adapter exists. Effort: **M**. |

The `glue-and-dispatch.md` Discord row already says *"Discord Bot webhook
announcements for new events and tournament pairings"* and the preamble says
*"Over time, conversational bots (`sneat-bots`) and webhook feeds provide
native interactivity"* — so the strategy anticipated 13b and 13c. Only the
effort classification is wrong, and only in the one document a planner would
read to size the work.

---

## 21. Required backend and domain changes

### 21.1 GameTable

**`botapp.VenueBotService` is frozen for the pilot fortnight** and nothing here
may be applied before the freeze lifts. These are recommendations, sequenced
after pilot task-13.

**Correction first:** the pilot plan describes the interface as
"16-method"; the source has **15**. Worth fixing in the plan text so a frozen
contract is described accurately.

| # | Change | Why | Size |
|---|---|---|---|
| 1 | **`PlayTimeMinutes` (or `MinPlayTime`/`MaxPlayTime`) on `GameAssetSpec`** | "Four people, ninety minutes" is unanswerable today (§12.2). BGG XML API2 supplies it free; row 6 of the strategy matrix already calls BGG enrichment a Small Adaptation. | XS |
| 2 | **`ListOccurrences(ctx, spaceID, from, to)`** returning expanded happening occurrences | `GamingHappeningSpec` describes recurrence but does not expand it, so every consumer re-implements weekday maths. The Discord Scheduled Events minter needs a calendar, not a rule. | S |
| 3 | **PlaySession aggregate + ports** — create, join, leave, waitlist, cancel, list-by-venue, list-by-user | §9. GameTable's new owned capability. Holds a typed opaque reference to a ToGethered intent aggregate. | **M** |
| 4 | **Table hold with expiry**, distinct from a confirmed booking | §9.2/§10.1. Bookius is the capacity authority; GameTable owns hold semantics and expiry. | S–M (depends on Bookius after pilot task-7) |
| 5 | **A platform-identity port** — resolve a `(platform, platformUserID)` to a Sneat user, or record it as unlinked | `VenueBotService` takes `userID string` with no notion of a platform user; the three-tier model in §14 needs this seam. | S |
| 6 | **Notification preferences and a delivery port** | §17. Preferences are per person per channel, not per bot. | S |
| 7 | **Venue↔guild binding read/write** | §2.5. New tenancy concept with no Telegram analogue. | S |
| 8 | **Implement `GetBooking` / `GetBookingByInviteToken`** | They return `nil, nil` today. | XS |
| 9 | **Generalise favourites** from tables to games and nights | §18; feeds interest notifications. | S |

Two things that should *shrink*: `TableBookingRecord.RSVPs` should be retired
in favour of ToGethered intents (§10.3), and — noted for coordination, not
proposed here — pilot task-14 already deletes `dal4gametable.InMemoryRepository`
and task-8 already deletes the local booking engine, so the PlaySession
aggregate must be authored on dalgo from the start and must never acquire an
in-memory implementation in a production package.

### 21.2 bots-go-framework

Every item is upstream in `bots-go-framework`, per the standing rule that a
gap in our own tools is fixed upstream rather than worked around in the
consumer.

| # | Change | Repo | Size |
|---|---|---|---|
| 1 | `PlatformDiscord` in the closed platform enum | `bots-fw` | XS |
| 2 | Interaction-shaped webhook input: ack deadline, deferral, interaction token with its 15-minute lifetime | `bots-fw` | M |
| 3 | Ephemeral visibility on outbound messages | `bots-fw`/`botmsg` | S |
| 4 | Modal/dialog primitive, honouring "modal must be the first response" | `bots-fw` | S |
| 5 | Command-registration contract generalising `setMyCommands` to typed options, autocomplete, localisation, default permissions | `bots-fw` | M |
| 6 | `botkb` Discord constraint set + degradation ladder (5/row, 40/message, 25 options, `custom_id` ≤ 100) | `bots-go-core` | S |
| 7 | Ed25519 verification in `GetBotContextAndInputs` | `bots-fw-discord` | S |
| 8 | The adapter itself: REST client, interaction parsing, responder, command sync, Scheduled Events, OAuth2 helpers | `bots-fw-discord` (new) | **L** |
| 9 | *Recommended cleanup, not required:* deprecate `EditMessageIntID` and `TypeSendRichMessage` in `botmsg` | `bots-fw` | S |

**Version discipline:** `bots-fw` is v0.x, so no `!` suffix and no
`BREAKING CHANGE:` footers — removals are described in prose.

**Cost estimate.** `bots-fw-whatsapp` v0.9.1 is 2,989 implementation lines and
3,613 test lines for a platform with *fewer* surfaces than Discord. Discord
adds command registration, interaction timing, ephemerality, modals, threads,
Scheduled Events and OAuth2 — but removes the 24-hour session window and
template planning (~640 lines of WhatsApp-only work). **A realistic Discord
adapter is 3,000–4,000 implementation lines with a comparable test ratio** —
consistent with decision 0003's "M", and firmly *not* the "S" that strategy
row 13 implies.

---

## 22. Security and reliability

**Interaction verification.** Ed25519 over the raw request body, using
`X-Signature-Ed25519` and `X-Signature-Timestamp`, verified *before any
parsing* and before any tenant resolution. Reject with 401. The raw body must
be captured before JSON decoding — a subtle but classic bug, and the reason
this belongs in the adapter's `GetBotContextAndInputs` rather than in a
middleware that has already consumed the stream. Discord also sends an
unsigned-looking PING immediately when the endpoint URL is saved; it must be
answered with PONG *and* still be signature-verified.

**Secrets.** One application: a bot token, a client secret, and a public key.
These belong in Secret Manager and follow the same pattern as other Sneat
platform secrets — explicitly **not** the per-venue self-service token model
the Telegram venue bot uses, because there is one Discord application, not one
per venue.

**Multi-tenant isolation.** The venue is resolved from `guild_id` on the
interaction and **never** from a user-supplied option. Filtering happens in
the domain layer. DM and user-install interactions carry no `guild_id`, so
they resolve against the invoking user's linked venues and must force an
explicit choice when there is more than one. This is the highest-severity
failure mode in the whole integration and deserves a dedicated test.

**Idempotency.** Interaction `id` is the natural idempotency key; every write
path (join, leave, hold, confirm, cancel) carries it. Discord will re-deliver
on timeout, and a double-delivered *Join* on a 3/4 session must not produce a
4/4 session with a duplicate participant.

**Rate limits and outages.** Global 50 requests/second, per-route buckets,
and — the dangerous one — 10,000 invalid requests (401/403/429) in 10 minutes
triggering a temporary Cloudflare IP ban
([docs](https://docs.discord.com/developers/topics/rate-limits)). Since one
Cloud Run instance may serve many venues, one venue's misconfiguration can ban
the fleet's egress IP. Therefore: honour `X-RateLimit-*` headers and
`retry_after`; bound retries; and treat 403/50001/50013 as **durable
configuration failures** that disable that channel and raise an operator
condition, never as transient errors to retry.

Discord outages: broadcasts are queued and idempotent, so a digest missed at
19:00 posts at 19:20 or is skipped if the window has passed (a Sunday digest
posted on Monday is noise). Interactions cannot be queued — if Discord is
down, nobody is interacting.

**Stale interactive messages.** Discord never expires message components
([discord-api-docs#7446](https://github.com/discord/discord-api-docs/discussions/7446)),
so a Join button from three months ago still fires. Every handler revalidates
state server-side; a dead session answers ephemerally and disables its own
components on that click. Interaction tokens live 15 minutes, so any follow-up
edit after that must use the bot token against the channel message, not the
webhook token.

**The `custom_id` scheme.** Discord allows 1–100 characters. Rather than
inheriting the Telegram bot's unbounded `_`-delimited concatenation (§2.1),
use a versioned, bounded encoding:

```
v1|<action>|<sid>
```

where `<action>` is a short registered verb and `<sid>` is a server-side short
ID (8–12 chars) resolving to a stored parameter set. This fits both platforms'
caps by construction, is version-tolerant when the parameter shape changes,
survives deployments, and lets an old button be recognised as old rather than
mis-parsed. **A construction-time length assertion is required in both
adapters**, because today neither has one.

**Deleted channels, revoked permissions, bot removal, reinstallation** — all
specified in the
[discord-venue-integration](../features/discord-venue-integration/README.md)
Feature's `REQ: reversible-lifecycle` and `REQ: least-privilege-install`.

**Auditability.** Every write initiated from Discord records the actor's Sneat
user ID, their Discord user ID, the guild, the interaction ID and the
timestamp. "Who cancelled this booking?" must be answerable, and "a bot did
it" is not an answer.

**Privacy and platform policy.** Discord's Developer Policy prohibits selling,
licensing or commercialising Discord API data or disclosing it to data brokers
— it does not prohibit a paid SaaS that integrates with Discord. Concretely:
GameTable may store a Discord user ID as a credential on a person record, and
must not build a marketable dataset of guild members. A public privacy policy
is required for verification at 75+ guilds, which is also when Discord's
review (~5 business days) becomes mandatory. At the pilot's scale this is
distant, but the privacy policy should exist before the first venue installs,
not before the seventy-fifth.

---

## 23. MVP scope

### 23.1 Three workflows, not fifteen commands

Optimising for the brief's five criteria — real usefulness to a venue,
demonstrability in founder-led outreach, reuse of existing capability,
reasonable effort, and differentiation from generic bots — the MVP is three
workflows.

**MVP-1 · The venue's week posts itself.**
Discord Scheduled Events minted from Calendarius happenings on a rolling
8-week horizon, plus a weekly digest and a night-of reminder in one configured
channel.
*Needs:* the guild binding, channel config, the Discord REST client, a
scheduler. **No identity, no interactions, no member ever has to do anything.**
*Value:* the organiser stops re-posting by hand; their community sees a
correct, on-time weekly post. Demonstrable in 30 seconds against a real venue
schedule.

**MVP-2 · Ask the venue anything.**
`/tonight`, `/games`, `/table` — ephemeral by default, with *Share to channel*.
Real tables, real capacity, real library, real opening hours.
*Needs:* interactions, Ed25519, command sync, autocomplete, `VenueBotService`
reads, plus the `PlayTimeMinutes` field.
*Value:* this is the proof that GameTable is not another scheduling bot. No
bot found anywhere in §4 can answer any of these three questions.

**MVP-3 · Looking For Players, ending in a held table.**
`/lfg` → feasibility-checked draft → public post → join/leave editing the post
in place → filled → thread + table hold → confirmation.
*Needs:* the PlaySession aggregate, the ToGethered intent binding, the hold
path, identity linking at commitment, and DMs.
*Value:* the hero. The moment a Discord message turns into a physical
reservation is the entire product thesis in one animation.

### 23.2 Classification

| Capability | Class |
|---|---|
| Guild↔venue binding, one-channel config, least-privilege install | **MVP** |
| Discord Scheduled Events sync (8-week horizon) | **MVP** |
| Weekly digest + night-of reminder | **MVP** |
| `/tonight`, `/games`, `/table` (read), `/me` | **MVP** |
| `/lfg` full lifecycle incl. waitlist and drop-out notice | **MVP** |
| Table **hold** from a filled session | **MVP** |
| Identity linking at commitment; DM policy | **MVP** |
| `/table` → hold → confirm (simple case, no fee) | **Soon after MVP** |
| Competition round pairings with table numbers | **Soon after MVP** ← *strongest wow for TCG prospects; gated on pilot task-10/11* |
| Per-player "your round starts, Table 7" DM | **Soon after MVP** |
| Game-interest notifications ("tell me when someone starts an Ark Nova table") | **Soon after MVP** |
| Discord Linked Roles metadata (5 keys) | **Later** — needs attendance history to mean anything |
| Recurring groups / regular tables | **Later** — a membership, not a session (§9.3) |
| Physical copy reservation | **Later** — drifts without a counter check-out loop (§12.3) |
| Forum-channel session mode | **Later** — configurable, not default |
| Cross-venue LFG discovery (SpellBot-style queue browsing) | **Later / experimental** — different product, different privacy story |
| Bidirectional Discord role synchronisation | **Reject** ([Decision 0004](../decisions/0004-no-discord-role-synchronisation.md)) |
| Score entry by players in Discord | **Reject** (§13.3) |
| Inline `[[game name]]` message triggers | **Reject** — needs `MESSAGE_CONTENT` (§8.4) |
| Voice-channel features | **Reject** — a physical venue's community plays in the room (§3.4) |
| A GameTable-owned RSVP in Discord | **Reject** — ToGethered owns it |
| Gateway connection | **Reject for now** ([Decision 0001](../decisions/0001-discord-http-interactions-adapter.md)) |
| `/start`, `/help` | **Reject** — the command picker is the help |

### 23.3 A defensible smaller MVP

If capacity is tighter than the plan in §28 assumes, **MVP-1 alone is a
shippable, sellable product** — it needs no identity, no interactions, no
Ed25519 and no PlaySession, and it delivers the organiser's most repetitive
weekly chore. It is roughly a fifth of the work and is the natural first
milestone regardless. Cut order: MVP-3 → MVP-2 → never MVP-1.

---

## 24. Post-MVP roadmap

**Wave 1 — competition surface (immediately after MVP; gated on pilot
task-10/11).** Round pairings with physical table numbers, the per-player
round-start DM, a standings link, and a check-in reminder. This is the highest
commercial leverage of anything post-MVP because it is the pitch for
Persona A and C prospects who run organised play, and because §4 shows the
official tools have deliberately left the gap open.

**Wave 2 — the retention loop.** Game-interest notifications, generalised
favourites (games and nights, not just tables), waitlist analytics for the
operator, and "your regulars this month" on the console. This is where the
value loop in `positioning-and-messaging.md` §5 actually closes: every session
deposits relationship-graph edges the venue keeps.

**Wave 3 — recognition and membership.** Discord Linked Roles metadata (the
five keys in §15.3), recurring groups / regular tables, and members-only
nights. Deliberately last: all three need a history of real attendance before
they mean anything, and shipping them empty makes them look broken.

**Wave 4 — experimental, each behind an explicit decision.** Cross-venue LFG
discovery; a Discord Activity or embedded app for in-venue check-in; physical
copy check-out tied to a counter workflow; and revisiting the gateway if — and
only if — a presence-driven feature is genuinely wanted.

**Not on the roadmap at any point:** a GameTable RSVP, bidirectional role
sync, player-entered scores, message-content reading, or anything that asks a
community to move off Discord.

---

## 25. Commercial and differentiation analysis

### 25.1 What makes an owner say yes

The owner's decision is not about features. It is about three things, in this
order: *does it make me look organised in front of my community*, *does it
save me a repetitive chore*, and *does it fill tables*. The bot answers all
three, but the order matters for the pitch — lead with the weekly post that
goes out without them, not with the architecture.

The install ask is unusually cheap, and that is a genuine commercial asset:
adding a bot to a Discord server is a 30-second act that a venue owner can do
during the conversation, requires no data migration, no staff training, and no
change to how their community behaves. Compare it with asking them to adopt a
booking system.

### 25.2 The classification the brief asks for

| Class | Capabilities |
|---|---|
| **Useful, undifferentiated** | Weekly digest, night-of reminder, Discord Scheduled Events sync. Sesh and Apollo do versions of this. Necessary, not a reason to buy. |
| **Genuinely differentiating** | `/table` availability against real tables with terrain constraints; `/games` against the real shelf; the LFG-to-held-table conversion; round pairings with physical table numbers. **Nothing found in §4 can do any of these.** |
| **Increases attendance / utilisation / revenue** | Night-of reminders (no-shows), waitlists (empty seats refilled), drop-out replacement, LFG creating sessions that would not otherwise have happened, table holds converting intent into occupancy. |
| **Primarily player value** | `/games`, `/tonight`, `/me`, session threads, round-start DMs. These do not sell the product but they are why members keep the bot in the server, which is what keeps the venue subscribed. |
| **Retention and community** | Attendance history feeding Linked Roles, game-interest notifications, the relationship graph surviving committee turnover (Persona E) and ownership change. |

### 25.3 The one-line differentiation

> Every other bot in your server can tell people *when*. This one can tell
> them *which table*.

### 25.4 The honest risks

**Demand is inferred, not stated.** The organiser-GTM research says plainly
that *"no segment has product-market fit today"*, and its Discord conclusion
is structural — Trading Post, UL Games Society and The Gathering are all
Discord-native, therefore *"be the RSVP layer that deep-links in and out"*. No
prospect has asked for a bot. This work rests on founder decision 0003, not on
demand evidence, and §27 names what would falsify it.

**Claim discipline applies.** Per decision 0003, pilot conversations may say
Discord support is *"in development"* **without dates**. Per
`positioning-and-messaging.md`'s Claim Honesty table, nothing in §23 may be
described in present tense on the landing page until it ships — and pilot
task-3 is currently *removing* a fabricated Discord invite from
`/v/the-gathering`, which makes this a live sensitivity, not a hypothetical.

**The bot is a permanent brand surface, for better and worse.** A GameTable
bot in The Trading Post's 1,000-member server is seen daily by exactly the
audience we want and costs nothing per impression — a real negative-CAC
surface. The same property means one noisy week gets it muted or removed, and
a removal is far more visible than a churned subscription. §16 and §17 exist
because of this asymmetry.

**Discord is not universal for this market.** Facebook is the Irish local
discovery layer, and Persona B (café) skews away from Discord. Discord is
first among the chat channels for TCG, wargaming and student segments — not a
replacement for the paste-a-link posture that works everywhere.

---

## 26. The five strongest demo scenarios

Each is demonstrable on a phone, in under 90 seconds, against The Gathering's
real published schedule.

**Demo 1 · "Your Sunday night post writes itself."**
Show the venue's six real weekly nights (Board Games Mon, Kill Team Wed,
Yu-Gi-Oh Thu, MTG Thu+Sun, 40k/AoS Sat, Pokémon Sat) appearing as native
Discord Scheduled Events in their own server's calendar, and the weekly digest
that posted on Sunday without anyone touching it.
*Why it lands:* it is the chore they do by hand every week, and it happens in
their own server with their own branding.
*Beats:* Sesh and Apollo, on effort — they still require someone to create
each event.

**Demo 2 · "We're four, we've got ninety minutes."**
`/games players:4 minutes:90` in their Discord returns *their* shelf, with what
is on it right now, and a **Start a session** button on every result.
*Why it lands:* this is a question their staff answer out loud several times a
day, and no software they have ever seen can answer it.
*Beats:* everything. No bot found in §4 knows a venue owns anything.

**Demo 3 · "The moment it stops being a chat message." (the hero)**
`/lfg game:Ark Nova when:Friday 19:00 players:4` → the feasibility card (open
until 23:00 · copy available · Table 4 free) → post → three taps → the message
edits itself to *"4/4 — Table 4 confirmed, 19:00–22:00"*, a thread opens, and
four phones buzz with the table number.
*Why it lands:* the room watches a Discord post become a reservation. It is
the product thesis as a single animation.
*Beats:* SpellBot fills into a virtual table; Apollo caps a roster. Neither
holds a physical seat.

**Demo 4 · "Round 2 is up. Find your table."**
Round pairings posted into `#tournaments`, each line carrying a physical table
number, with a per-player DM.
*Why it lands:* this is the single sharpest pitch for The Trading Post and
Gamers World. Wizards' own EventLink puts pairings in the Companion app, not
in the community's Discord; Best Coast Pairings has no Discord integration at
all. The gap is deliberate on their side and open for us.
*Note:* Soon-after-MVP, gated on pilot task-10/11 landing.

**Demo 5 · "Interested: 18. Confirmed: 11."**
The operator console showing Discord's Interested count beside GameTable's
confirmed count for the same night.
*Why it lands:* it names, in two numbers, the exact gap that makes Discord's
native events untrustworthy for a venue — the gap Philly Game Shop closes by
messaging staff by hand. It is a diagnosis of a problem the owner already has
and has never been able to measure.

---

## 27. Open questions

**For the founder (product / architecture / commercial):**

1. **Ratify Decisions 0001–0004?** All four are `Draft` and each is
   consequential: HTTP-interactions-only, one GameTable-branded application,
   the LFG ownership split with ToGethered, and no role synchronisation.
2. **Amend `build-reuse-integrate.md` row 13** into 13a/13b/13c (§20.5)? It is
   an Adopted strategy document; a Discord *application* sized "Expose /
   Reframe, Effort S" will be planned as a week of work and is not.
3. **Whose bot appears in the venue's server long-term?** Decision 0002
   proposes one GameTable-branded application through which ToGethered and
   Competios capabilities surface — consistent with pilot founder decision 1
   ("GameTable stays the branded front door"). The alternative — a
   Sneat-platform application, or one per product — changes brand surface,
   verification scope at 75+ guilds, and where the guild binding lives.
4. **Does the guild↔tenant binding belong to GameTable or to `sneat-bots`?**
   It is proposed as GameTable-owned because GameTable ships first, but it is
   platform-shaped and every future Sneat product installing into a guild will
   want it. Deciding later means a migration.
5. **`sessions_attended` scope.** Linked Roles metadata is per-user
   per-application, so a player at two GameTable venues gets one number across
   both unless we scope it. Scoping costs metadata keys and we only get five.
6. **Is a Discord-only pilot venue worth pursuing?** The Trading Post
   (1,000+ Discord members, TCG, tournament-heavy) is the best fit for Demos
   3 and 4 and a materially better Discord prospect than The Gathering.
   Pursuing it changes the second-venue sequencing.

**For the ToGethered owner:**

7. **Can an intent aggregate exist for a one-off session that is not a
   spot-day** — or should GameTable mint a spot-day per session? §9.1 depends
   on this and it is ToGethered's model to change.
8. **Does ToGethered want the recurring-group concept**, or should GameTable
   own "regular tables"? §9.3 defers it precisely because the boundary is
   unclear.

**Technical, to resolve during implementation:**

9. Re-verify Discord's 2026 **LFG Channels** feature (§3.3, *unverified* — the
   support article returned 403). If it generalises beyond video games, `/lfg`
   should follow its conventions rather than fight them.
10. Confirm the interaction endpoint can meet Discord's 3-second ACK from
    Cloud Run cold start, or make deferral unconditional for every command.
11. Decide the AutoMod-safe mention threshold for round pairings (§13.1) —
    proposed sixteen players, unvalidated.

---

## 28. Implementation plan

Sequencing, dependencies and scope floors are specified as SpecScore Plan
tasks in [spec/plans/discord-integration.md](../plans/discord-integration.md).
The shape:

- **Phase 0 — prerequisites.** Starts only after the pilot's exit gate
  (task-13). Ratify the decisions; extract platform-free workflow objects out
  of `cmds4gametable` into `botapp` (§20.1) — the single most important
  sequencing decision, because writing Discord code first guarantees duplicated
  workflow logic; fix the callback-data overflow and add the router tests
  (§19.2–3).
- **Phase 1 — framework.** `PlatformDiscord`, the interaction-shaped input,
  ephemerality, modals, command registration, `botkb` constraints, then
  `bots-fw-discord` itself.
- **Phase 2 — MVP-1.** Guild binding, channel config, Scheduled Events sync,
  weekly digest, night-of reminder. **Shippable and sellable on its own.**
- **Phase 3 — MVP-2.** `/tonight`, `/games`, `/table` (read), `/me`; the
  `PlayTimeMinutes` field; `ListOccurrences`.
- **Phase 4 — MVP-3.** PlaySession aggregate, ToGethered intent binding,
  identity linking, holds, DMs, `/lfg`.
- **Phase 5 — competition surface.** Round pairings with table numbers; gated
  on pilot task-10/11.

Founder-owned steps that no agent can do, and which gate Phase 1: creating the
Discord application, its bot token, client secret and public key; publishing a
privacy policy before the first venue installs; and setting the interactions
endpoint URL.

---

*This document is research. It records facts, assumptions and recommendations
separately; it does not change any Feature's status and does not substitute
for an owner decision.*
