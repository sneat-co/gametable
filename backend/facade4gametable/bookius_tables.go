package facade4gametable

import (
	"context"
	"fmt"

	"github.com/sneat-co/bookius/backend/facade4bookius"
	"github.com/sneat-co/bookius/backend/models4bookius"
	"github.com/sneat-co/gametable/backend/dal4gametable"
	"github.com/sneat-co/gametable/backend/models4gametable"
	"github.com/sneat-co/sneat-go-core/coretypes"
	"github.com/strongo/validation"
)

// defaultTableSessionMinutes is the nominal length of a table booking, used as
// BookingType metadata only.
const defaultTableSessionMinutes = 180

// BookiusTableBookings holds a venue's tables in Bookius, which is the capacity
// authority for them.
//
// Per decision 0005 each physical table is one Bookius BookingType with
// capacity 1, so a double booking is refused inside a Bookius transaction
// rather than by the browser or by a GameTable-local map. A table booking
// carries no attendance: who is coming to a game night is an Eventius RSVP
// against the happening, not a property of a furniture reservation.
type BookiusTableBookings struct {
	bookius *facade4bookius.Facade
	types   *dal4gametable.TableBookingTypeStore
	venue   models4gametable.VenueSpaceSpec
	tables  []models4gametable.TableAssetSpec
}

// NewBookiusTableBookings constructs the adapter.
func NewBookiusTableBookings(
	bookius *facade4bookius.Facade,
	types *dal4gametable.TableBookingTypeStore,
	venue models4gametable.VenueSpaceSpec,
	tables []models4gametable.TableAssetSpec,
) *BookiusTableBookings {
	return &BookiusTableBookings{bookius: bookius, types: types, venue: venue, tables: tables}
}

// EnsureTableBookingTypes provisions one Bookius BookingType per physical
// table and records the returned ids.
//
// Repeatable by design: an operator adding a table, or a redeploy, must not
// fail on tables that are already provisioned.
func (s *BookiusTableBookings) EnsureTableBookingTypes(ctx context.Context, spaceID coretypes.SpaceID) error {
	for _, table := range s.tables {
		existing, err := s.types.GetBookingTypeID(ctx, spaceID, table.ID)
		if err != nil {
			return fmt.Errorf("lookup booking type for table %s: %w", table.ID, err)
		}
		if existing != "" {
			continue
		}
		bt, err := s.bookius.CreateBookingType(ctx, facade4bookius.CreateBookingTypeRequest{
			SpaceID:    string(spaceID),
			Title:      table.Name,
			Slug:       "table-" + table.ID,
			TargetKind: models4bookius.BookingTargetKind("table"),
			// Nominal session length for the booking page. It does not
			// constrain a hold: CreateBooking reserves the exact slot the
			// operator asks for, and a table night runs about three hours.
			DurationMinutes: defaultTableSessionMinutes,
			// One table holds one party at a time; concurrency is what
			// ErrBookingSlotFull protects.
			Capacity: 1,
		})
		if err != nil {
			return fmt.Errorf("create booking type for table %s: %w", table.ID, err)
		}
		if err = s.types.SaveBookingTypeID(ctx, spaceID, table.ID, bt.ID); err != nil {
			return fmt.Errorf("record booking type for table %s: %w", table.ID, err)
		}
	}
	return nil
}

// CreateReservation holds a table in Bookius for the requested window.
//
// Bookius refuses a clashing hold with ErrBookingSlotFull, which the caller
// surfaces as a 409 — the refusal comes from the capacity authority, not from
// client-side coordination.
func (s *BookiusTableBookings) CreateReservation(
	ctx context.Context, spaceID coretypes.SpaceID, req models4gametable.CreateBookingRequest,
) (*models4gametable.TableBookingRecord, error) {
	bookingTypeID, err := s.types.GetBookingTypeID(ctx, spaceID, req.TableID)
	if err != nil {
		return nil, fmt.Errorf("lookup booking type for table %s: %w", req.TableID, err)
	}
	if bookingTypeID == "" {
		return nil, validation.NewErrBadRequestFieldValue("tableId",
			"table is not provisioned for booking: "+req.TableID)
	}
	slot, err := venueSlot(s.venue.Timezone, req.Date, req.StartTime, req.EndTime)
	if err != nil {
		return nil, err
	}

	booking, err := s.bookius.CreateBooking(ctx, facade4bookius.CreateBookingRequest{
		SpaceID:       string(spaceID),
		BookingTypeID: bookingTypeID,
		RequestedSlot: slot,
		UserID:        req.OrganizerUserID,
		// No visitor email: the organiser is a signed-in Sneat user, and
		// Bookius identifies them by UserID.
		VisitorName: req.OrganizerName,
		Subject:     fmt.Sprintf("Table for %d", req.PartySize),
		Message:     req.Notes,
	})
	if err != nil {
		return nil, err
	}
	return s.toTableBooking(booking, spaceID, req.TableID), nil
}

// CancelReservation releases the table back to Bookius' capacity authority.
func (s *BookiusTableBookings) CancelReservation(
	ctx context.Context, spaceID coretypes.SpaceID, bookingID string, _ string,
) error {
	return s.bookius.CancelBooking(ctx, bookingID)
}

// GetCustomerReservations returns a player's live table bookings at this venue.
func (s *BookiusTableBookings) GetCustomerReservations(
	ctx context.Context, spaceID coretypes.SpaceID, userID string,
) ([]models4gametable.TableBookingRecord, error) {
	bookings, err := s.bookius.ListBookingsByUser(ctx, userID)
	if err != nil {
		return nil, err
	}
	byBookingType, err := s.tableIDsByBookingType(ctx, spaceID)
	if err != nil {
		return nil, err
	}
	var out []models4gametable.TableBookingRecord
	for _, b := range bookings {
		tableID, ours := byBookingType[b.BookingTypeID]
		if !ours {
			continue // a booking at some other venue or product
		}
		out = append(out, *s.toTableBooking(b, spaceID, tableID))
	}
	return out, nil
}

// GetTableBookingsForWindow returns the live holds on one table between two
// instants — the availability read behind the operator's floor view.
func (s *BookiusTableBookings) GetTableBookingsForWindow(
	ctx context.Context, spaceID coretypes.SpaceID, tableID, date string,
) ([]models4gametable.TableBookingRecord, error) {
	bookingTypeID, err := s.types.GetBookingTypeID(ctx, spaceID, tableID)
	if err != nil {
		return nil, err
	}
	if bookingTypeID == "" {
		return nil, nil
	}
	dayStart, err := venueSlot(s.venue.Timezone, date, "00:00", "23:59")
	if err != nil {
		return nil, err
	}
	bookings, err := s.bookius.ListBookingsForSlotRange(ctx, bookingTypeID, dayStart.Start, dayStart.End)
	if err != nil {
		return nil, err
	}
	out := make([]models4gametable.TableBookingRecord, 0, len(bookings))
	for _, b := range bookings {
		out = append(out, *s.toTableBooking(b, spaceID, tableID))
	}
	return out, nil
}

func (s *BookiusTableBookings) tableIDsByBookingType(ctx context.Context, spaceID coretypes.SpaceID) (map[string]string, error) {
	byTable, err := s.types.ListForSpace(ctx, spaceID)
	if err != nil {
		return nil, err
	}
	out := make(map[string]string, len(byTable))
	for tableID, bookingTypeID := range byTable {
		out[bookingTypeID] = tableID
	}
	return out, nil
}

// toTableBooking projects a Bookius booking back into GameTable's view of it.
// The venue's wall-clock times are rendered from the venue timezone, so the
// operator sees the times they published.
func (s *BookiusTableBookings) toTableBooking(
	b facade4bookius.Booking, spaceID coretypes.SpaceID, tableID string,
) *models4gametable.TableBookingRecord {
	loc := s.venueLocation()
	start := b.RequestedSlot.Start.In(loc)
	end := b.RequestedSlot.End.In(loc)
	return &models4gametable.TableBookingRecord{
		ID:              b.ID,
		SpaceID:         spaceID,
		TableID:         tableID,
		Date:            start.Format("2006-01-02"),
		StartTime:       start.Format("15:04"),
		EndTime:         end.Format("15:04"),
		OrganizerUserID: b.UserID,
		OrganizerName:   b.VisitorName,
		Notes:           b.Message,
		Status:          models4gametable.BookingStatus(b.State),
		CreatedAt:       b.CreatedAt,
		UpdatedAt:       b.UpdatedAt,
	}
}
