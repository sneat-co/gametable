package models4gametable

import (
	"strings"
	"time"

	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/strongo/validation"
)

// BookingStatus represents the state of a table reservation.
type BookingStatus string

const (
	BookingStatusConfirmed BookingStatus = "confirmed"
	BookingStatusCancelled BookingStatus = "cancelled"
	BookingStatusCompleted BookingStatus = "completed"
	BookingStatusNoShow    BookingStatus = "no_show"
)

// RSVPStatus represents a guest's response to a reservation invitation.
type RSVPStatus string

const (
	RSVPGoing    RSVPStatus = "going"
	RSVPMaybe    RSVPStatus = "maybe"
	RSVPDeclined RSVPStatus = "declined"
	RSVPInvited  RSVPStatus = "invited"
)

// RSVPEntry captures a single participant's RSVP response.
type RSVPEntry struct {
	UserID      string     `json:"userId"`
	DisplayName string     `json:"displayName"`
	Status      RSVPStatus `json:"status"`
	RespondedAt time.Time  `json:"respondedAt"`
}

// TableBookingRecord represents a table reservation in a GameTable Space.
type TableBookingRecord struct {
	ID              string               `json:"id"`
	SpaceID         coretypes.SpaceID    `json:"spaceId"`
	TableID         string               `json:"tableId"`
	Date            string               `json:"date"`      // YYYY-MM-DD
	StartTime       string               `json:"startTime"` // HH:MM (e.g. "18:00")
	EndTime         string               `json:"endTime"`   // HH:MM (e.g. "21:00")
	PartySize       int                  `json:"partySize"`
	OrganizerUserID string               `json:"organizerUserId"`
	OrganizerName   string               `json:"organizerName"`
	Notes           string               `json:"notes,omitempty"`
	Status          BookingStatus        `json:"status"`
	RSVPs           map[string]RSVPEntry `json:"rsvps,omitempty"`
	InvitationToken string               `json:"invitationToken"`
	CreatedAt       time.Time            `json:"createdAt"`
	UpdatedAt       time.Time            `json:"updatedAt"`
}

func (b *TableBookingRecord) Validate() error {
	if strings.TrimSpace(b.ID) == "" {
		return validation.NewErrRequestIsMissingRequiredField("id")
	}
	if strings.TrimSpace(string(b.SpaceID)) == "" {
		return validation.NewErrRequestIsMissingRequiredField("spaceId")
	}
	if strings.TrimSpace(b.TableID) == "" {
		return validation.NewErrRequestIsMissingRequiredField("tableId")
	}
	if strings.TrimSpace(b.Date) == "" {
		return validation.NewErrRequestIsMissingRequiredField("date")
	}
	if strings.TrimSpace(b.StartTime) == "" {
		return validation.NewErrRequestIsMissingRequiredField("startTime")
	}
	if strings.TrimSpace(b.EndTime) == "" {
		return validation.NewErrRequestIsMissingRequiredField("endTime")
	}
	if b.PartySize <= 0 {
		return validation.NewErrBadRequestFieldValue("partySize", "must be greater than 0")
	}
	if strings.TrimSpace(b.OrganizerUserID) == "" {
		return validation.NewErrRequestIsMissingRequiredField("organizerUserId")
	}
	return nil
}

// SlotStatus indicates the booking availability of a time slot.
type SlotStatus string

const (
	SlotAvailable      SlotStatus = "available"
	SlotBooked         SlotStatus = "booked"
	SlotEventAllocated SlotStatus = "event_allocated"
	SlotBlocked        SlotStatus = "blocked"
)

// DefaultOperatingSlots defines standard operating time slots for venues (e.g. 12:00 - 23:30).
var DefaultOperatingSlots = []struct {
	Start string `json:"start"`
	End   string `json:"end"`
}{
	{"12:00", "15:00"},
	{"15:00", "18:00"},
	{"18:00", "21:00"},
	{"21:00", "23:30"},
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
