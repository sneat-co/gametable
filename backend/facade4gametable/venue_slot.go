package facade4gametable

import (
	"fmt"
	"time"

	"github.com/sneat-co/bookius/backend/models4bookius"
)

// venueSlot converts a venue's local date and wall-clock times into the
// absolute instants Bookius reserves against.
//
// The venue's IANA timezone is what bridges the two representations. Using UTC
// instead would book tables an hour out for the half of the year Ireland spends
// on IST, and the error would look like a mysterious off-by-one rather than a
// timezone bug.
//
// An empty timezone falls back to UTC so a venue registered before the field
// existed stays bookable, just without local-time correctness.
func venueSlot(timezone, date, startTime, endTime string) (models4bookius.BookingSlot, error) {
	loc := time.UTC
	if timezone != "" {
		var err error
		if loc, err = time.LoadLocation(timezone); err != nil {
			return models4bookius.BookingSlot{}, fmt.Errorf("venue timezone %q: %w", timezone, err)
		}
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

	return models4bookius.BookingSlot{Start: start, End: end, Timezone: timezone}, nil
}

// venueLocation resolves the venue's timezone, falling back to UTC.
func (s *BookiusTableBookings) venueLocation() *time.Location {
	if s.venue.Timezone == "" {
		return time.UTC
	}
	loc, err := time.LoadLocation(s.venue.Timezone)
	if err != nil {
		return time.UTC
	}
	return loc
}
