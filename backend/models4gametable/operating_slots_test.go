package models4gametable

import "testing"

// The published grid is what every venue falls back to, so it must satisfy the
// invariants the capacity model depends on.
func TestValidateOperatingSlots_AcceptsThePublishedGrid(t *testing.T) {
	if err := ValidateOperatingSlots(DefaultOperatingSlots); err != nil {
		t.Fatalf("the published grid is invalid: %v", err)
	}
}

func TestValidateOperatingSlots_Rejects(t *testing.T) {
	cases := map[string][]OperatingSlot{
		"empty grid":           {},
		"nil grid":             nil,
		"unparseable start":    {{Start: "noon", End: "15:00"}},
		"unparseable end":      {{Start: "12:00", End: ""}},
		"zero length":          {{Start: "12:00", End: "12:00"}},
		"runs backwards":       {{Start: "15:00", End: "12:00"}},
		"crosses midnight":     {{Start: "22:00", End: "01:00"}},
		"identical slots":      {{Start: "12:00", End: "15:00"}, {Start: "12:00", End: "15:00"}},
		"partial overlap":      {{Start: "12:00", End: "15:00"}, {Start: "14:00", End: "17:00"}},
		"contained overlap":    {{Start: "12:00", End: "18:00"}, {Start: "14:00", End: "15:00"}},
		"overlap out of order": {{Start: "14:00", End: "17:00"}, {Start: "12:00", End: "15:00"}},
	}
	for name, slots := range cases {
		t.Run(name, func(t *testing.T) {
			if err := ValidateOperatingSlots(slots); err == nil {
				t.Errorf("accepted an invalid grid: %+v", slots)
			}
		})
	}
}

// Touching slots are the normal case — one ends exactly where the next begins —
// and must not be mistaken for an overlap.
func TestValidateOperatingSlots_AcceptsTouchingSlots(t *testing.T) {
	if err := ValidateOperatingSlots([]OperatingSlot{
		{Start: "12:00", End: "15:00"},
		{Start: "15:00", End: "18:00"},
	}); err != nil {
		t.Fatalf("touching slots were rejected as overlapping: %v", err)
	}
}

func TestOperatingSlot_DurationMinutes(t *testing.T) {
	cases := []struct {
		slot OperatingSlot
		want int
	}{
		{OperatingSlot{"12:00", "15:00"}, 180},
		{OperatingSlot{"21:00", "23:30"}, 150}, // the irregular closing slot
		{OperatingSlot{"09:00", "09:01"}, 1},
		{OperatingSlot{"22:00", "01:00"}, 0}, // crosses midnight
		{OperatingSlot{"12:00", "12:00"}, 0}, // zero length
		{OperatingSlot{"noon", "15:00"}, 0},  // unparseable
		{OperatingSlot{"12:00", "half past"}, 0},
	}
	for _, c := range cases {
		if got := c.slot.DurationMinutes(); got != c.want {
			t.Errorf("OperatingSlot{%q,%q}.DurationMinutes() = %d, want %d", c.slot.Start, c.slot.End, got, c.want)
		}
	}
}

// A venue that declares no grid of its own is bookable against the published
// default rather than against nothing at all.
func TestVenueSpaceSpec_BookableSlots(t *testing.T) {
	var venue VenueSpaceSpec
	if got := venue.BookableSlots(); len(got) != len(DefaultOperatingSlots) {
		t.Errorf("a venue with no grid got %d slots, want the published default", len(got))
	}
	own := []OperatingSlot{{Start: "09:00", End: "11:00"}}
	venue.OperatingSlots = own
	if got := venue.BookableSlots(); len(got) != 1 || got[0] != own[0] {
		t.Errorf("a venue's own grid was ignored, got %+v", got)
	}
}
