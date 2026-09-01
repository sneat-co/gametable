package facade4gametable

import (
	"time"
)

// This file holds the wall-clock helpers that read a venue's operating-slot
// grid. They were extracted from the retired local booking engine — the engine
// went, the grid did not, because Bookius' capacity model depends on it.
//
// # The slot-grid capacity invariant
//
// Bookius keys a slot's capacity on (bookingTypeID, EXACT start, EXACT end).
// Two windows that overlap but are not identical therefore do NOT contend on
// that key alone: a hold on 18:00-21:00 and a hold on 19:00-22:00 hash to two
// different capacity targets. GameTable closes that on two fronts:
//
//  1. Every hold must align EXACTLY to one of the venue's operating slots, and
//     those slots provably never overlap each other (enforced at adapter
//     construction by models4gametable.ValidateOperatingSlots, not merely
//     asserted in a test). "Overlapping" and "identical" therefore mean the
//     same thing, which is the only condition under which exact-window keying
//     is safe.
//  2. The table's Bookius booking type opts into EnforceNoOverlap, so even a
//     hold created outside this adapter — a direct facade call, a future
//     import — is refused if it overlaps a live one. Belt and braces, because
//     the grid rule lives in this repository and the capacity authority does
//     not.
//
// # The ListBookingsForSlotRange start-only trap
//
// The day-range availability read filters on the booking's START instant only:
// a booking is in [from, to) if its start is, regardless of where it ends. A
// slot that ran past midnight would therefore be invisible on the day it
// spills into — an operator looking at Tuesday would not see the hold that
// runs 23:00 Monday to 01:00 Tuesday. ValidateOperatingSlots refuses a grid
// containing such a slot, so the trap cannot fire. Any future late-night slot
// must widen the read's window, not just the grid.

// isOperatingSlot reports whether a wall-clock window is exactly one of THIS
// venue's operating slots.
func (s *BookiusTableBookings) isOperatingSlot(startTime, endTime string) bool {
	for _, slot := range s.venue.BookableSlots() {
		if slot.Start == startTime && slot.End == endTime {
			return true
		}
	}
	return false
}

// nominalSessionMinutes is the longest slot in the venue's grid.
//
// It is metadata for the Bookius booking page, never an enforcement rule: the
// grid is deliberately irregular (the venue's closing slot is 150 minutes, not
// 180), so no single duration describes every window. Enforcement comes from
// the grid check above plus the booking type's EnforceNoOverlap. Deriving the
// value from the venue's real grid rather than hardcoding it keeps it honest
// when a venue publishes different hours.
func (s *BookiusTableBookings) nominalSessionMinutes() int {
	longest := 0
	for _, slot := range s.venue.BookableSlots() {
		if d := slot.DurationMinutes(); d > longest {
			longest = d
		}
	}
	return longest
}

// getWeekdayCode maps a weekday onto the two-letter code recurring happenings
// are published with.
func getWeekdayCode(w time.Weekday) string {
	switch w {
	case time.Monday:
		return "mo"
	case time.Tuesday:
		return "tu"
	case time.Wednesday:
		return "we"
	case time.Thursday:
		return "th"
	case time.Friday:
		return "fr"
	case time.Saturday:
		return "sa"
	case time.Sunday:
		return "su"
	default:
		return ""
	}
}

// timesOverlap reports whether two HH:MM windows on the same day intersect.
// Touching windows (one ends exactly where the next begins) do not overlap.
func timesOverlap(start1, end1, start2, end2 string) bool {
	return start1 < end2 && start2 < end1
}
