package facade4gametable

import (
	"testing"
	"time"
)

// GameTable stores a venue's opening times as a local date and wall-clock
// "HH:MM"; Bookius holds absolute instants. The venue's timezone is what
// bridges them, and getting it wrong books tables an hour out for half the
// year.
func TestVenueSlot_MapsWallClockToTheVenuesInstant(t *testing.T) {
	// Ireland is on IST (UTC+1) in September...
	summer, err := venueSlot(mustLoadDublin(t), "2026-09-07", "19:00", "22:00")
	if err != nil {
		t.Fatalf("venueSlot (summer): %v", err)
	}
	if got, want := summer.Start.UTC(), time.Date(2026, 9, 7, 18, 0, 0, 0, time.UTC); !got.Equal(want) {
		t.Errorf("summer start = %v, want %v", got, want)
	}
	if got, want := summer.End.UTC(), time.Date(2026, 9, 7, 21, 0, 0, 0, time.UTC); !got.Equal(want) {
		t.Errorf("summer end = %v, want %v", got, want)
	}

	// ...and on GMT (UTC+0) in December. A naive UTC implementation passes the
	// first case and fails this one.
	winter, err := venueSlot(mustLoadDublin(t), "2026-12-07", "19:00", "22:00")
	if err != nil {
		t.Fatalf("venueSlot (winter): %v", err)
	}
	if got, want := winter.Start.UTC(), time.Date(2026, 12, 7, 19, 0, 0, 0, time.UTC); !got.Equal(want) {
		t.Errorf("winter start = %v, want %v", got, want)
	}
}

// A booking that runs past midnight must not end before it starts.
func TestVenueSlot_EndPastMidnightRollsToTheNextDay(t *testing.T) {
	s, err := venueSlot(mustLoadDublin(t), "2026-09-07", "22:00", "01:00")
	if err != nil {
		t.Fatalf("venueSlot: %v", err)
	}
	if !s.End.After(s.Start) {
		t.Errorf("end %v is not after start %v", s.End, s.Start)
	}
	if got := s.End.Sub(s.Start); got != 3*time.Hour {
		t.Errorf("duration = %v, want 3h", got)
	}
}

func TestVenueSlot_RejectsBadInput(t *testing.T) {
	loc := mustLoadDublin(t)
	cases := []struct {
		name           string
		date, from, to string
	}{
		{"bad date", "07-09-2026", "19:00", "22:00"},
		{"bad start time", "2026-09-07", "7pm", "22:00"},
		{"bad end time", "2026-09-07", "19:00", ""},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if _, err := venueSlot(loc, c.date, c.from, c.to); err == nil {
				t.Errorf("venueSlot(%q,%q,%q) accepted invalid input", c.date, c.from, c.to)
			}
		})
	}
	// An unresolved location is a programming error, not a reason to guess UTC.
	if _, err := venueSlot(nil, "2026-09-07", "19:00", "22:00"); err == nil {
		t.Error("venueSlot accepted a nil location")
	}
}

func mustLoadDublin(t *testing.T) *time.Location {
	t.Helper()
	loc, err := loadVenueLocation("Europe/Dublin")
	if err != nil {
		t.Fatalf("loadVenueLocation: %v", err)
	}
	return loc
}

// A venue with no timezone must fail loudly. The old code fell back to UTC,
// which booked every table an hour out for the half of the year Ireland spends
// on IST — a bug that looks like anything except a missing config field.
func TestLoadVenueLocation_RefusesAMissingOrUnknownTimezone(t *testing.T) {
	if _, err := loadVenueLocation(""); err == nil {
		t.Error("an empty timezone was accepted")
	}
	if _, err := loadVenueLocation("Mars/Olympus_Mons"); err == nil {
		t.Error("an unknown timezone was accepted")
	}
}
