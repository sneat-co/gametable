package facade4gametable

import (
	"testing"
	"time"

	"github.com/sneat-co/gametable/backend/models4gametable"
)

// Every operating slot the venue publishes must itself be on the grid,
// otherwise the adapter would refuse the venue's own advertised windows.
func TestIsOperatingSlot_AcceptsEveryPublishedSlot(t *testing.T) {
	for _, s := range models4gametable.DefaultOperatingSlots {
		if !isOperatingSlot(s.Start, s.End) {
			t.Errorf("published operating slot %s-%s is not recognised", s.Start, s.End)
		}
	}
}

func TestIsOperatingSlot_RejectsAnythingElse(t *testing.T) {
	for _, tc := range [][2]string{
		{"19:00", "22:00"},
		{"18:00", "20:00"},
		{"12:00", "23:30"},
		{"", ""},
		{"18:00", "18:00"},
		{"21:00", "18:00"},
	} {
		if isOperatingSlot(tc[0], tc[1]) {
			t.Errorf("%s-%s is not an operating slot but was accepted", tc[0], tc[1])
		}
	}
}

// No published slot may overlap another. This is what makes exact-window
// capacity keying in Bookius safe: if two grid slots overlapped, two holds on
// different grid slots could still seat two parties at one table.
func TestDefaultOperatingSlots_DoNotOverlapEachOther(t *testing.T) {
	slots := models4gametable.DefaultOperatingSlots
	for i := range slots {
		for j := i + 1; j < len(slots); j++ {
			if timesOverlap(slots[i].Start, slots[i].End, slots[j].Start, slots[j].End) {
				t.Errorf("operating slots %s-%s and %s-%s overlap; exact-window capacity keying is unsafe",
					slots[i].Start, slots[i].End, slots[j].Start, slots[j].End)
			}
		}
	}
}

// A slot that ended after midnight would be invisible to the day-range read
// (see the ListBookingsForSlotRange trap recorded in slot_grid.go), so the grid
// must stay inside one calendar day.
func TestDefaultOperatingSlots_DoNotCrossMidnight(t *testing.T) {
	for _, s := range models4gametable.DefaultOperatingSlots {
		if s.Start >= s.End {
			t.Errorf("operating slot %s-%s crosses midnight; the day-range availability read would not see it",
				s.Start, s.End)
		}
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
