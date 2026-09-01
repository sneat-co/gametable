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
	summer, err := venueSlot("Europe/Dublin", "2026-09-07", "19:00", "22:00")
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
	winter, err := venueSlot("Europe/Dublin", "2026-12-07", "19:00", "22:00")
	if err != nil {
		t.Fatalf("venueSlot (winter): %v", err)
	}
	if got, want := winter.Start.UTC(), time.Date(2026, 12, 7, 19, 0, 0, 0, time.UTC); !got.Equal(want) {
		t.Errorf("winter start = %v, want %v", got, want)
	}
}

// A booking that runs past midnight must not end before it starts.
func TestVenueSlot_EndPastMidnightRollsToTheNextDay(t *testing.T) {
	s, err := venueSlot("Europe/Dublin", "2026-09-07", "22:00", "01:00")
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
	cases := []struct {
		name               string
		tz, date, from, to string
	}{
		{"unknown timezone", "Mars/Olympus", "2026-09-07", "19:00", "22:00"},
		{"bad date", "Europe/Dublin", "07-09-2026", "19:00", "22:00"},
		{"bad start time", "Europe/Dublin", "2026-09-07", "7pm", "22:00"},
		{"bad end time", "Europe/Dublin", "2026-09-07", "19:00", ""},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if _, err := venueSlot(c.tz, c.date, c.from, c.to); err == nil {
				t.Errorf("venueSlot(%q,%q,%q,%q) accepted invalid input", c.tz, c.date, c.from, c.to)
			}
		})
	}
}

// An empty timezone falls back to UTC rather than failing: a venue registered
// before the field existed should still be bookable, just without local-time
// correctness.
func TestVenueSlot_EmptyTimezoneFallsBackToUTC(t *testing.T) {
	s, err := venueSlot("", "2026-09-07", "19:00", "22:00")
	if err != nil {
		t.Fatalf("venueSlot: %v", err)
	}
	if got, want := s.Start.UTC(), time.Date(2026, 9, 7, 19, 0, 0, 0, time.UTC); !got.Equal(want) {
		t.Errorf("start = %v, want %v", got, want)
	}
}
