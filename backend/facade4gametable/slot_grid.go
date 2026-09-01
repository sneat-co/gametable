package facade4gametable

import (
	"time"

	"github.com/sneat-co/gametable/backend/models4gametable"
)

// This file holds the venue's operating-slot grid and the wall-clock helpers
// that read it. They were extracted from the retired local booking engine —
// the engine went, the grid did not, because Bookius' capacity model depends
// on it.
//
// # The slot-grid capacity invariant
//
// Bookius keys a slot's capacity on (bookingTypeID, EXACT start, EXACT end).
// Two windows that overlap but are not identical therefore do NOT contend:
// a hold on 18:00-21:00 and a hold on 19:00-22:00 hash to two different
// capacity targets, both succeed, and the venue seats two parties at one
// table. Bookius is not wrong to do this — it is a generic booking store and
// cannot know that a table is a physical object.
//
// GameTable closes that gap on its own side: every hold it creates must align
// EXACTLY to one of the venue's published operating slots (see
// models4gametable.DefaultOperatingSlots). Because those slots never overlap
// each other (proved by TestDefaultOperatingSlots_DoNotOverlapEachOther), two
// holds on a table either target the same slot — where Bookius refuses the
// second with ErrBookingSlotFull — or target disjoint windows that genuinely
// can both be honoured. "Overlapping" and "identical" become the same thing,
// which is the only condition under which exact-window keying is safe.
//
// # The ListBookingsForSlotRange start-only trap
//
// The day-range availability read (facade4bookius.ListBookingsForSlotRange)
// filters on the booking's START instant only: a booking is in [from, to) if
// its start is, regardless of where it ends. A slot that ran past midnight
// would therefore be invisible on the day it spills into — an operator looking
// at Tuesday would not see the hold that runs 23:00 Monday to 01:00 Tuesday.
// The grid keeps every slot inside one calendar day, so the trap cannot fire
// today (TestDefaultOperatingSlots_DoNotCrossMidnight guards that). Any future
// late-night slot must widen the read's window, not just the grid.

// isOperatingSlot reports whether a wall-clock window is exactly one of the
// venue's published operating slots.
func isOperatingSlot(startTime, endTime string) bool {
	for _, s := range models4gametable.DefaultOperatingSlots {
		if s.Start == startTime && s.End == endTime {
			return true
		}
	}
	return false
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
