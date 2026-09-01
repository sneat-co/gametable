package models4gametable

import (
	"fmt"
	"strings"
	"time"

	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/strongo/validation"
)

// BookingStatus represents the state of a table reservation.
//
// Only Confirmed and Cancelled are reachable: the status is projected straight
// from the Bookius booking state, and Bookius has exactly those two. Completed
// and NoShow describe a venue's after-the-fact judgement of a night, which
// nothing records today — they are kept as the vocabulary a future check-in
// flow would use, and a reader must not take their presence as evidence that
// some code path produces them.
type BookingStatus string

const (
	BookingStatusConfirmed BookingStatus = "confirmed"
	BookingStatusCancelled BookingStatus = "cancelled"
	// Not produced by any current code path — see BookingStatus.
	BookingStatusCompleted BookingStatus = "completed"
	BookingStatusNoShow    BookingStatus = "no_show"
)

// TableBookingRecord is GameTable's view of a table hold that Bookius owns.
//
// It carries no attendance. Who is coming to a game night is an Eventius RSVP
// against the happening, not a property of a furniture reservation — so the
// RSVP map and invitation token this record used to carry were deleted rather
// than moved when bookings went to Bookius (decision 0005). A booking answers
// "is this table gone, when, and for how many", and nothing else.
type TableBookingRecord struct {
	ID              string            `json:"id"`
	SpaceID         coretypes.SpaceID `json:"spaceId"`
	TableID         string            `json:"tableId"`
	Date            string            `json:"date"`      // YYYY-MM-DD
	StartTime       string            `json:"startTime"` // HH:MM (e.g. "18:00")
	EndTime         string            `json:"endTime"`   // HH:MM (e.g. "21:00")
	PartySize       int               `json:"partySize"`
	OrganizerUserID string            `json:"organizerUserId"`
	OrganizerName   string            `json:"organizerName"`
	Notes           string            `json:"notes,omitempty"`
	Status          BookingStatus     `json:"status"`
	CreatedAt       time.Time         `json:"createdAt"`
	UpdatedAt       time.Time         `json:"updatedAt"`
}

// TableBookingRecord has no Validate method on purpose. It is a projection of
// a booking Bookius already accepted and validated, never an inbound request —
// validating it here would assert authority over a record this package does not
// own. CreateBookingRequest.Validate is the inbound check.

// SlotStatus indicates the booking availability of a time slot.
type SlotStatus string

const (
	SlotAvailable      SlotStatus = "available"
	SlotBooked         SlotStatus = "booked"
	SlotEventAllocated SlotStatus = "event_allocated"
	SlotBlocked        SlotStatus = "blocked"
)

// OperatingSlot is one bookable window in a venue's published day, as local
// wall-clock times.
//
// It is a named type rather than an anonymous struct because the slot grid is
// load-bearing, not decorative: Bookius keys table capacity on the exact
// window, so the grid is what makes "overlapping" and "contending" the same
// thing. Anything that needs to reason about a venue's bookable windows —
// the adapter, the floor view, a future operator-editable schedule — needs to
// name this type.
type OperatingSlot struct {
	Start string `json:"start"` // HH:MM
	End   string `json:"end"`   // HH:MM
}

// DefaultOperatingSlots is the published grid a venue gets when it declares
// none of its own (e.g. 12:00 - 23:30).
//
// Note the closing slot is 150 minutes, not 180: the grid is deliberately
// irregular because the venue shuts at 23:30. Anything enforcing it must cope
// with per-slot lengths rather than assuming a uniform session duration.
var DefaultOperatingSlots = []OperatingSlot{
	{"12:00", "15:00"},
	{"15:00", "18:00"},
	{"18:00", "21:00"},
	{"21:00", "23:30"},
}

// DurationMinutes is the slot's length in whole minutes, or 0 if either end is
// unparseable or the window does not run forward.
func (s OperatingSlot) DurationMinutes() int {
	start, err := parseWallClock(s.Start)
	if err != nil {
		return 0
	}
	end, err := parseWallClock(s.End)
	if err != nil {
		return 0
	}
	if end <= start {
		return 0
	}
	return end - start
}

// parseWallClock converts "HH:MM" to minutes past local midnight.
func parseWallClock(hhmm string) (int, error) {
	t, err := time.Parse("15:04", hhmm)
	if err != nil {
		return 0, fmt.Errorf("wall-clock time %q: %w", hhmm, err)
	}
	return t.Hour()*60 + t.Minute(), nil
}

// ValidateOperatingSlots checks the invariants the capacity model depends on:
// every slot must be a well-formed forward window inside one calendar day, and
// no two slots may overlap.
//
// A grid that broke either rule would silently reintroduce double booking. Two
// overlapping slots are two different exact-window capacity keys, so two
// parties could hold the same table at the same time; a slot crossing midnight
// would be invisible to the day-range availability read (see the
// ListBookingsForSlotRange trap in facade4gametable/slot_grid.go) and the
// operator would not see the hold at all.
func ValidateOperatingSlots(slots []OperatingSlot) error {
	if len(slots) == 0 {
		return validation.NewErrRecordIsMissingRequiredField("operatingSlots")
	}
	type window struct{ start, end int }
	parsed := make([]window, 0, len(slots))
	for _, s := range slots {
		start, err := parseWallClock(s.Start)
		if err != nil {
			return validation.NewErrBadRecordFieldValue("operatingSlots", err.Error())
		}
		end, err := parseWallClock(s.End)
		if err != nil {
			return validation.NewErrBadRecordFieldValue("operatingSlots", err.Error())
		}
		if end <= start {
			return validation.NewErrBadRecordFieldValue("operatingSlots",
				fmt.Sprintf("slot %s-%s does not run forward within one day; a slot crossing midnight would be invisible to the day-range availability read", s.Start, s.End))
		}
		parsed = append(parsed, window{start, end})
	}
	for i := range parsed {
		for j := i + 1; j < len(parsed); j++ {
			if parsed[i].start < parsed[j].end && parsed[j].start < parsed[i].end {
				return validation.NewErrBadRecordFieldValue("operatingSlots",
					fmt.Sprintf("slots %s-%s and %s-%s overlap; exact-window capacity keying would let two parties hold one table",
						slots[i].Start, slots[i].End, slots[j].Start, slots[j].End))
			}
		}
	}
	return nil
}

// TableAvailabilitySlot represents a discrete time slot for a table.
type TableAvailabilitySlot struct {
	StartTime   string     `json:"startTime"` // HH:MM
	EndTime     string     `json:"endTime"`   // HH:MM
	Status      SlotStatus `json:"status"`
	Reason      string     `json:"reason,omitempty"`
	BookingID   string     `json:"bookingId,omitempty"`
	HappeningID string     `json:"happeningId,omitempty"`
}

// TableAvailabilityView contains availability slots for a specific table on a date.
type TableAvailabilityView struct {
	TableID   string                  `json:"tableId"`
	TableName string                  `json:"tableName"`
	Capacity  int                     `json:"capacity"`
	Date      string                  `json:"date"`
	Slots     []TableAvailabilitySlot `json:"slots"`
}

// CreateBookingRequest represents a customer's request to book a table.
type CreateBookingRequest struct {
	TableID         string `json:"tableId"`
	Date            string `json:"date"`      // YYYY-MM-DD
	StartTime       string `json:"startTime"` // HH:MM
	EndTime         string `json:"endTime"`   // HH:MM
	PartySize       int    `json:"partySize"`
	OrganizerUserID string `json:"organizerUserId"`
	OrganizerName   string `json:"organizerName"`
	Notes           string `json:"notes,omitempty"`
}

func (r *CreateBookingRequest) Validate() error {
	if strings.TrimSpace(r.TableID) == "" {
		return validation.NewErrRequestIsMissingRequiredField("tableId")
	}
	if strings.TrimSpace(r.Date) == "" {
		return validation.NewErrRequestIsMissingRequiredField("date")
	}
	if strings.TrimSpace(r.StartTime) == "" {
		return validation.NewErrRequestIsMissingRequiredField("startTime")
	}
	if strings.TrimSpace(r.EndTime) == "" {
		return validation.NewErrRequestIsMissingRequiredField("endTime")
	}
	if r.PartySize <= 0 {
		return validation.NewErrBadRequestFieldValue("partySize", "must be greater than 0")
	}
	if strings.TrimSpace(r.OrganizerUserID) == "" {
		return validation.NewErrRequestIsMissingRequiredField("organizerUserId")
	}
	return nil
}

// CustomerPreferenceRecord stores user preferences (e.g. favourite tables) per Space.
type CustomerPreferenceRecord struct {
	UserID            string            `json:"userId"`
	SpaceID           coretypes.SpaceID `json:"spaceId"`
	FavouriteTableIDs []string          `json:"favouriteTableIds"`
	UpdatedAt         time.Time         `json:"updatedAt"`
}

// TableBookingTypeRef links a venue's physical table to the Bookius
// BookingType that holds its capacity. The BookingTypeID is opaque to
// GameTable — it is stored and replayed, never parsed or derived.
type TableBookingTypeRef struct {
	SpaceID       coretypes.SpaceID `json:"spaceId"`
	TableID       string            `json:"tableId"`
	BookingTypeID string            `json:"bookingTypeId"`
}
