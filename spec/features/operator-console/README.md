---
format: https://specscore.org/feature-specification
status: Draft
---

# Feature: Operator Console

> [SpecsCore.**Studio**](https://specscore.studio): | [Explore](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/operator-console?op=explore) | [Edit](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/operator-console?op=edit) | [Ask question](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/operator-console?op=ask) | [Request change](https://specscore.studio/app/github.com/sneat-co/gametable/spec/features/operator-console?op=request-change) |
**Status:** Draft
**Source Ideas:** gametable
**Supersedes:** —

## Summary

The daily operational cockpit for gaming venue staff: "Today" activity dashboard, live table floorplan timeline, quick check-in actions, game checkout, and instant chat channel link dispatch.

## Problem

Store staff and club managers work in fast-paced retail/event environments. They cannot navigate nested configuration screens or decipher multi-tenant database views while greeting players at the door and managing a tournament desk.

## Behavior

### REQ: today-cockpit-view

The operator console MUST feature a primary "Today" view displaying:
- Current table occupancy and timeline;
- Upcoming reservations and expected arrivals;
- Tonight's scheduled game nights and active attendee counts;
- Active tournament rounds in progress with pending match results.

### REQ: quick-actions

Staff MUST be able to perform high-frequency tasks in 1–2 taps:
- Check-in a reservation;
- Assign a walk-in group to an open table;
- Check out a game library box to a table;
- Enter a tournament match result;
- Copy a shareable event link formatted for WhatsApp or Discord.

### REQ: responsive-staff-surface

The operator console MUST be fully responsive and touch-optimized for tablets (e.g. iPad at the counter) and mobile phones (e.g. arbiter walking the tournament floor).

## Acceptance Criteria

### AC: today-view-shows-live-occupancy

Scenario: Staff opens the operator console at 6:30 PM
Given 4 tables in play and 2 upcoming reservations
When the Today dashboard loads
Then the occupancy rate (e.g. "4/10 Tables Active") and upcoming arrivals are immediately visible.

### AC: copy-share-link-generates-formatted-text

Scenario: Staff copies an event share link
Given an event on the console
When staff clicks "Copy WhatsApp Link"
Then formatted text with title, time, location, and short URL is copied to the clipboard.

## Storage layout

Firebase Auth owns the browser session and its persistence. The GameTable web
app derives a display profile in each tab's memory from the current Firebase
user and clears it when Firebase reports sign-out. The profile contains account
display fields such as UID, email, and name. The registration draft stays in
its existing session storage.

At startup the web app removes the retired `localStorage` key
`sneat_gametable_auth_user` when present. This cleanup adds zero server reads
or writes.

**Owner approval, 2026-12-14** — “Yes, remove the duplicate browser profile”.

## Open Questions

None at this time.

---
*This document follows the https://specscore.org/feature-specification*
