package facade4gametable

import (
	"testing"
	"time"

	"github.com/sneat-co/gametable/backend/models4gametable"
)

// Every operating slot the venue publishes must itself be on the grid,
// otherwise the adapter would refuse the venue's own advertised windows.
func TestIsOperatingSlot_AcceptsEveryPublishedSlot(t *testing.T) {
	svc := newBookiusTables(t)
	for _, s := range models4gametable.DefaultOperatingSlots {
		if !svc.isOperatingSlot(s.Start, s.End) {
			t.Errorf("published operating slot %s-%s is not recognised", s.Start, s.End)
		}
	}
}

func TestIsOperatingSlot_RejectsAnythingElse(t *testing.T) {
	svc := newBookiusTables(t)
	for _, tc := range [][2]string{
		{"19:00", "22:00"},
		{"18:00", "20:00"},
		{"12:00", "23:30"},
		{"", ""},
		{"18:00", "18:00"},
		{"21:00", "18:00"},
	} {
		if svc.isOperatingSlot(tc[0], tc[1]) {
			t.Errorf("%s-%s is not an operating slot but was accepted", tc[0], tc[1])
		}
	}
}

// No published slot may overlap another. This is what makes exact-window
// capacity keying in Bookius safe: if two grid slots overlapped, two holds on
// different grid slots could still seat two parties at one table.
func TestDefaultOperatingSlots_SatisfyTheCapacityInvariants(t *testing.T) {
	// The same validator the adapter constructor runs, so the published grid is
	// held to exactly the rule a runtime-registered venue is held to.
	if err := models4gametable.ValidateOperatingSlots(models4gametable.DefaultOperatingSlots); err != nil {
		t.Errorf("the published grid violates the capacity invariants: %v", err)
	}
}

// The grid is deliberately irregular — the closing slot is 150 minutes because
// the venue shuts at 23:30 — so nothing may assume a uniform session length.
func TestDefaultOperatingSlots_AreIrregularByDesign(t *testing.T) {
	lengths := map[int]bool{}
	for _, s := range models4gametable.DefaultOperatingSlots {
		d := s.DurationMinutes()
		if d <= 0 {
			t.Fatalf("slot %s-%s has no duration", s.Start, s.End)
		}
		lengths[d] = true
	}
	if len(lengths) < 2 {
		t.Error("the grid is uniform; a fixed-duration rule would now be expressible and this test is stale")
	}
}

func TestTimesOverlap(t *testing.T) {
	cases := []struct {
		name           string
		s1, e1, s2, e2 string
		want           bool
	}{
		{"identical", "18:00", "21:00", "18:00", "21:00", true},
		{"partial", "18:00", "21:00", "20:00", "22:00", true},
		{"contained", "18:00", "21:00", "19:00", "20:00", true},
		{"adjacent after", "18:00", "21:00", "21:00", "23:30", false},
		{"adjacent before", "18:00", "21:00", "15:00", "18:00", false},
		{"disjoint", "12:00", "15:00", "18:00", "21:00", false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := timesOverlap(tc.s1, tc.e1, tc.s2, tc.e2); got != tc.want {
				t.Errorf("timesOverlap(%s,%s,%s,%s) = %v, want %v", tc.s1, tc.e1, tc.s2, tc.e2, got, tc.want)
			}
		})
	}
}

func TestGetWeekdayCode(t *testing.T) {
	want := map[time.Weekday]string{
		time.Monday: "mo", time.Tuesday: "tu", time.Wednesday: "we", time.Thursday: "th",
		time.Friday: "fr", time.Saturday: "sa", time.Sunday: "su",
	}
	for day, code := range want {
		if got := getWeekdayCode(day); got != code {
			t.Errorf("getWeekdayCode(%v) = %q, want %q", day, got, code)
		}
	}
}
