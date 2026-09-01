package facade4gametable

import (
	"fmt"
	"time"

	// The booking surface hard-depends on real IANA zone data: every hold is a
	// wall-clock window in the venue's timezone, and Europe/Dublin's DST swing
	// is the difference between a table held at 19:00 and one held at 18:00.
	// Distroless and scratch images ship no zoneinfo, and time.LoadLocation
	// there fails at runtime rather than at build time — embedding the database
	// makes correctness independent of what the base image happens to carry.
	_ "time/tzdata"

	"github.com/sneat-co/bookius/backend/models4bookius"
)

// loadVenueLocation resolves a venue's IANA timezone.
//
// An empty or unparseable timezone is an error, never a quiet fall back to
// UTC. The old fallback meant a venue registered without a timezone booked
// every table an hour out for the half of the year Ireland spends on IST, and
// the symptom — bookings drifting by exactly one hour, but only in summer —
// looks like anything except a missing config field. Failing at construction
// turns that into one loud message at start-up.
func loadVenueLocation(timezone string) (*time.Location, error) {
	if timezone == "" {
		return nil, fmt.Errorf("venue has no timezone: a table hold is a wall-clock window and cannot be placed without one")
	}
	loc, err := time.LoadLocation(timezone)
	if err != nil {
		return nil, fmt.Errorf("venue timezone %q: %w", timezone, err)
	}
	return loc, nil
}

// venueSlot converts a venue's local date and wall-clock times into the
// absolute instants Bookius reserves against.
//
// The venue's location is what bridges the two representations. Using UTC
// instead would book tables an hour out for the half of the year Ireland spends
// on IST, and the error would look like a mysterious off-by-one rather than a
// timezone bug.
//
// KNOWN EDGE, not handled: on the two DST transition days a wall-clock time is
// ambiguous or non-existent, and ParseInLocation resolves it silently rather
// than reporting it. On the autumn fall-back a 01:30 slot happens twice and
// this picks one; on the spring forward it never happens and this returns the
// shifted instant. Ireland's transitions land at 01:00/02:00 local, outside
// every published operating slot (earliest 12:00), so no bookable window is
// affected today. A venue that later publishes an overnight grid must resolve
// the ambiguity explicitly — and note that grid would also need the
// midnight-crossing rule relaxed, which ValidateOperatingSlots currently
// forbids for the availability-read reason recorded in slot_grid.go.
func venueSlot(loc *time.Location, date, startTime, endTime string) (models4bookius.BookingSlot, error) {
	if loc == nil {
		return models4bookius.BookingSlot{}, fmt.Errorf("venue location is not resolved")
	}
	start, err := time.ParseInLocation("2006-01-02 15:04", date+" "+startTime, loc)
	if err != nil {
		return models4bookius.BookingSlot{}, fmt.Errorf("slot start %q %q: %w", date, startTime, err)
	}
	end, err := time.ParseInLocation("2006-01-02 15:04", date+" "+endTime, loc)
	if err != nil {
		return models4bookius.BookingSlot{}, fmt.Errorf("slot end %q %q: %w", date, endTime, err)
	}
	// A session running past midnight ends on the following day.
	if !end.After(start) {
		end = end.AddDate(0, 0, 1)
	}

	return models4bookius.BookingSlot{Start: start, End: end, Timezone: loc.String()}, nil
}
