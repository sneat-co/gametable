# Glue and Dispatch Strategy: GameTable.space

**Decision status:** Adopted
**Strategic Role:** Define how GameTable integrates with external chat channels, calendar platforms, and publisher-sanctioned tournament systems without attempting impossible monopoly replacement.

---

## 1. The Core Principle: "Paste, Don't Port"

The fastest way to fail with gaming communities is demanding that players download a new app or migrate out of their existing group chat.

**The "Paste-Not-Port" Rule:**
> Every event, tournament bracket, game library menu, or table booking in GameTable.space produces a **fast, mobile-first public URL** (e.g. `gametable.space/v/the-gathering/events/monday-boardgames`) that organizers paste directly into WhatsApp, Discord, or Facebook.

- Players open the link directly on their smartphones without creating an account or installing an app.
- GameTable rides existing community attention without asking permission or requiring API approvals upfront.
- Over time, conversational bots (`sneat-bots`) and webhook feeds provide native interactivity inside those channels.

---

## 2. Integration Posture by System

| System | Channel Role | Posture | Integration Method | Pilot Path Status |
|---|---|---|---|---|
| **WhatsApp** | Ireland's dominant messenger (~3.1M WAU); standard for casual groups and store announcements. | **First-Class Dispatch** | Paste mobile link now; WhatsApp Bot notifications via `bots-go-framework` as parallel track. | **Link-Ready (Day 1)** |
| **Discord** | Primary home for TCG, wargaming, and university gaming societies. | **First-Class Dispatch** | Rich OpenGraph embeds for pasted links; Discord Bot webhook announcements for new events and tournament pairings. | **Link-Ready (Day 1)** |
| **Facebook Events & Groups** | Universal Irish local discovery layer (especially outside Dublin). | **Announce & Link** | Post event link + table QR code in Facebook Event description. | **Link-Ready (Day 1)** |
| **Google Calendar / .ics** | Universal personal schedule manager. | **Export & Subscribe** | Provide one-tap "Add to Google Calendar" / `.ics` subscription feed for venue event calendars. | **Built into Pilot** |
| **Wizards EventLink (MTG)** | Mandatory official system for Magic: The Gathering sanctioning and WPN allocations. | **Hard Glue (Coexist)** | Display the 6-character EventLink code on the GameTable event page; direct players to open Companion for pairings while GameTable manages physical table allocation. | **Glue-Only** |
| **Swiss-Manager / ICU / FIDE** | Mandatory federation rating engine for competitive chess. | **Hard Glue (Export)** | Export completed tournament results as standard TRF (Tournament Report File) for arbiter submission. | **TRF-Ready** |
| **Best Coast Pairings (BCP)** | Dominant tournament app for Warhammer 40k and ITC circuits. | **Hard Glue (Coexist)** | Link to BCP event roster for army lists while GameTable manages venue 6x4 table layouts and ticketed club nights. | **Glue-Only** |
| **TopDeck.gg** | Niche favorite for competitive Commander (cEDH) and Lorcana tournaments. | **Coexist / Deep Link** | Allow organizers to link TopDeck decklists directly on GameTable match pages. | **Glue-Only** |
| **Meetup.com** | Legacy event platform facing severe organizer fee backlash ($45/mo or $300/yr). | **Displacement Target** | Replace completely for gaming groups in Dublin and Limerick (e.g. Board Games Ireland) by offering free/low-cost superior gaming tools. | **Displace** |

---

## 3. When Integration Beats Implementation

We apply three strict criteria before building an external integration:

1. **Does an incumbent own the sanctioned record?**
   - *Example*: Wizards EventLink (WPN metrics), FIDE/ICU (chess ratings), BCP (ITC points).
   - *Verdict*: **Never compete.** Hard-glue via links, codes, and standard exports.
2. **Does an incumbent own community attention?**
   - *Example*: WhatsApp groups, Discord servers.
   - *Verdict*: **Never demand migration.** Dispatch links into the channel and bring bots to where players already talk.
3. **Is the incumbent an unloved, generic tool with zero gaming context?**
   - *Example*: Google Sheets, Meetup.com, Eventbrite.
   - *Verdict*: **Replace.** Deliver a tailored, superior gaming-space experience.

---

## 4. Share Card and OpenGraph Architecture

Every public GameTable URL generates high-impact, visual OpenGraph previews when pasted into WhatsApp, Discord, Telegram, or Facebook:

```
┌─────────────────────────────────────────────────────────────┐
│  🎲 Monday Board Games Night · The Gathering Limerick       │
│  📅 Tonight at 6:00 PM · 📍 13 Thomas St, Limerick          │
│  👥 14/24 Players Registered · 8 Tables Available           │
│  [ Tap to RSVP · Free Admission ]                           │
└─────────────────────────────────────────────────────────────┘
```

This ensures that the pasted link immediately communicates key facts (time, place, capacity, host) without requiring the recipient to leave their chat app.
